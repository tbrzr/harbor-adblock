package stats

import (
	"bytes"
	"encoding/gob"
	"fmt"
	"strings"
	"time"

	"go.etcd.io/bbolt"
)

// clientMonthlyBucket is the name of the bbolt bucket holding per-client
// monthly statistics.  Unlike the hourly unit buckets, entries here persist
// independently of the hourly retention window.
var clientMonthlyBucket = []byte("client_monthly")

// clientMonthlyRetention is the number of months a client's monthly stats are
// kept before being pruned.
const clientMonthlyRetention = 12

// monthKeySep separates the client ID from the month in a client-monthly key.
// It's chosen to be unlikely to appear in a client ID or name.
const monthKeySep = "\x00"

// MonthlyCount is the DNS-query count for a single client in a single
// calendar month.
type MonthlyCount struct {
	// Month is the calendar month in "2006-01" format.
	Month string `json:"month"`

	// Total is the total number of requests from the client in Month.
	Total uint64 `json:"total"`

	// Blocked is the number of requests blocked for the client in Month.
	Blocked uint64 `json:"blocked"`
}

// monthString formats t as a "2006-01" calendar month.
func monthString(t time.Time) (month string) {
	return t.Format("2006-01")
}

// unitIDToMonth converts an hourly unit ID into the calendar month it falls
// in.
func unitIDToMonth(id uint32) (month string) {
	const secsInHour = int64(time.Hour / time.Second)

	return monthString(time.Unix(int64(id)*secsInHour, 0).UTC())
}

// clientMonthKey builds the bbolt key for client's stats in month.
func clientMonthKey(client, month string) (key []byte) {
	return []byte(client + monthKeySep + month)
}

// parseClientMonthKey splits a bbolt key back into its client and month
// parts.  ok is false if key is not a valid client-monthly key.
func parseClientMonthKey(key []byte) (client, month string, ok bool) {
	client, month, ok = strings.Cut(string(key), monthKeySep)

	return client, month, ok
}

// clientMonthlyValue is the gob-encoded value stored for each client-monthly
// key.
type clientMonthlyValue struct {
	Total   uint64
	Blocked uint64
}

// accumulateClientMonthly adds the per-client counts in udb to the
// client_monthly bucket and prunes entries older than
// [clientMonthlyRetention] months.  tx must be a writable transaction.
func (s *StatsCtx) accumulateClientMonthly(tx *bbolt.Tx, udb *unitDB, id uint32) (err error) {
	if len(udb.ClientTotal) == 0 {
		return nil
	}

	bkt, err := tx.CreateBucketIfNotExists(clientMonthlyBucket)
	if err != nil {
		return fmt.Errorf("creating bucket: %w", err)
	}

	month := unitIDToMonth(id)
	blocked := convertSliceToMap(udb.ClientBlocked)

	for _, cp := range udb.ClientTotal {
		err = addClientMonth(bkt, cp.Name, month, cp.Count, blocked[cp.Name])
		if err != nil {
			return fmt.Errorf("client %q: %w", cp.Name, err)
		}
	}

	return pruneClientMonthly(bkt, month)
}

// addClientMonth adds total and blockedN to the existing counters for client
// in month, creating the entry if it doesn't exist yet.
func addClientMonth(bkt *bbolt.Bucket, client, month string, total, blockedN uint64) (err error) {
	key := clientMonthKey(client, month)

	v := clientMonthlyValue{}
	if data := bkt.Get(key); data != nil {
		err = gob.NewDecoder(bytes.NewReader(data)).Decode(&v)
		if err != nil {
			return fmt.Errorf("decoding: %w", err)
		}
	}

	v.Total += total
	v.Blocked += blockedN

	buf := &bytes.Buffer{}
	err = gob.NewEncoder(buf).Encode(v)
	if err != nil {
		return fmt.Errorf("encoding: %w", err)
	}

	return bkt.Put(key, buf.Bytes())
}

// staleClientMonthlyKeys returns copies of the keys of client-monthly entries
// that are older than cutoff.
func staleClientMonthlyKeys(bkt *bbolt.Bucket, cutoff time.Time) (keys [][]byte, err error) {
	err = bkt.ForEach(func(k, _ []byte) error {
		_, month, ok := parseClientMonthKey(k)
		if !ok {
			return nil
		}

		t, pErr := time.Parse("2006-01", month)
		if pErr != nil {
			return nil
		}

		if t.Before(cutoff) {
			keys = append(keys, append([]byte(nil), k...))
		}

		return nil
	})

	return keys, err
}

// pruneClientMonthly deletes client-monthly entries older than
// [clientMonthlyRetention] months, relative to curMonth.
func pruneClientMonthly(bkt *bbolt.Bucket, curMonth string) (err error) {
	cur, err := time.Parse("2006-01", curMonth)
	if err != nil {
		return fmt.Errorf("parsing current month: %w", err)
	}

	cutoff := cur.AddDate(0, -clientMonthlyRetention, 0)

	toDelete, err := staleClientMonthlyKeys(bkt, cutoff)
	if err != nil {
		return fmt.Errorf("iterating: %w", err)
	}

	for _, k := range toDelete {
		err = bkt.Delete(k)
		if err != nil {
			return fmt.Errorf("deleting %q: %w", k, err)
		}
	}

	return nil
}

// readClientMonth returns the stored counts for client in month.  A nil bkt,
// a missing entry, or an undecodable one yields zero counts.
func readClientMonth(bkt *bbolt.Bucket, client, month string) (mc MonthlyCount) {
	mc = MonthlyCount{Month: month}
	if bkt == nil {
		return mc
	}

	data := bkt.Get(clientMonthKey(client, month))
	if data == nil {
		return mc
	}

	v := clientMonthlyValue{}
	// #nosec G709 -- The value comes from the local stats database, which only
	// this package writes, and it decodes into a fixed struct.
	if gob.NewDecoder(bytes.NewReader(data)).Decode(&v) == nil {
		mc.Total = v.Total
		mc.Blocked = v.Blocked
	}

	return mc
}

// GetClientMonthly returns the monthly counts for client over the last
// months calendar months, oldest first.  Months with no recorded data are
// returned with zero counts.
func (s *StatsCtx) GetClientMonthly(client string, months int) (counts []MonthlyCount) {
	db := s.db.Load()
	if db == nil {
		return nil
	}

	tx, err := db.Begin(false)
	if err != nil {
		s.logger.Error("opening transaction", "err", err)

		return nil
	}
	defer func() { _ = tx.Rollback() }()

	bkt := tx.Bucket(clientMonthlyBucket)

	now := time.Now().UTC()
	counts = make([]MonthlyCount, months)
	for i := range months {
		t := now.AddDate(0, -(months - 1 - i), 0)
		month := monthString(t)
		counts[i] = readClientMonth(bkt, client, month)
	}

	s.addLiveClientMonth(client, counts)

	return counts
}

// addLiveClientMonth folds the current hour's not-yet-flushed counts for
// client into counts. accumulateClientMonthly only runs when an hourly unit
// is flushed to disk (stats.go flushDB, triggered once per hour boundary),
// so without this a client's monthly total would lag up to an hour behind
// what it's actually querying -- unlike the global /control/stats totals,
// which already include the live unit via loadUnits appending cur.serialize().
func (s *StatsCtx) addLiveClientMonth(client string, counts []MonthlyCount) {
	s.currMu.RLock()
	cur := s.curr
	var total, blocked uint64
	var liveMonth string
	if cur != nil {
		total = cur.clientTotal[client]
		blocked = cur.clientBlocked[client]
		liveMonth = unitIDToMonth(cur.id)
	}
	s.currMu.RUnlock()

	if cur == nil || total == 0 {
		return
	}

	for i := range counts {
		if counts[i].Month == liveMonth {
			counts[i].Total += total
			counts[i].Blocked += blocked

			return
		}
	}
}
