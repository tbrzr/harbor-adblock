package filtering

import (
	"encoding/json"
	"net/http"
	"slices"

	"github.com/AdguardTeam/AdGuardHome/internal/aghhttp"
)

// handleFilterTiersList returns the currently configured blocklist tiers.
func (d *DNSFilter) handleFilterTiersList(w http.ResponseWriter, r *http.Request) {
	d.conf.filtersMu.RLock()
	tiers := cloneTiers(d.conf.FilterTiers)
	d.conf.filtersMu.RUnlock()

	if tiers == nil {
		tiers = []Tier{}
	}

	aghhttp.WriteJSONResponseOK(r.Context(), d.logger, w, r, tiers)
}

// handleFilterTiersSet replaces the configured blocklist tiers and triggers
// an asynchronous engine rebuild.
func (d *DNSFilter) handleFilterTiersSet(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := d.logger

	req := []Tier{}
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "json decode: %s", err)

		return
	}

	err = ValidateTiers(req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "%s", err)

		return
	}

	func() {
		d.conf.filtersMu.Lock()
		defer d.conf.filtersMu.Unlock()

		d.conf.FilterTiers = slices.Clone(req)
	}()

	d.conf.ConfModifier.Apply(ctx)
	d.EnableFilters(true)
}
