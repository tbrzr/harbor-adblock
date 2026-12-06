package filtering

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/AdguardTeam/urlfilter/rules"
	"github.com/stretchr/testify/require"
)

// writeFilterFile writes content to the on-disk location that a FilterYAML
// with the given id would be loaded from, creating the filters directory as
// needed.  This mimics what an actual filter-list download does, since
// enableFiltersLocked builds Filter values that reference the file on disk
// by path rather than carrying their content in memory.
func writeFilterFile(tb testing.TB, dataDir string, id rules.ListID, content string) {
	tb.Helper()

	require.NoError(tb, os.MkdirAll(filepath.Join(dataDir, filterDir), 0o755))

	f := &FilterYAML{Filter: Filter{ID: id}}
	require.NoError(tb, os.WriteFile(f.Path(dataDir), []byte(content), 0o644))
}

// TestDNSFilter_EnableFilters_Tiers exercises the actual production
// tier-build path.  Unlike TestDNSFilter_FilterTiers in
// tiers_internal_test.go -- which builds a *DNSFilter via newForTest, so it
// calls initFiltering directly with an explicit blockFilters argument --
// production always calls filtering.New(config.Filtering, nil) with nil
// blockFilters (see internal/home/dns.go) and only builds the real tier
// engines later, via EnableFilters -> enableFiltersLocked -> setFilters ->
// initFiltering.  That's the path that prepends the custom/user-rules
// pseudo-list (rulelist.IDCustom) and skips disabled filter lists, so it's
// the only path that can catch findings #1 (a tier whose FilterIDs all
// resolve to disabled/deleted lists must fail open, not silently unfilter)
// and #5 (a tier must never exclude the client's own custom rules).
func TestDNSFilter_EnableFilters_Tiers(t *testing.T) {
	dataDir := t.TempDir()

	writeFilterFile(t, dataDir, 1, "||tier-list.example^\n")
	writeFilterFile(t, dataDir, 2, "||other-list.example^\n")

	d, err := New(&Config{
		Logger:  testLogger,
		DataDir: dataDir,
	}, nil)
	require.NoError(t, err)
	t.Cleanup(d.Close)

	d.conf.Filters = []FilterYAML{
		{Enabled: true, Filter: Filter{ID: rules.ListID(1)}},
		{Enabled: true, Filter: Filter{ID: rules.ListID(2)}},
	}
	d.conf.UserRules = []string{"||custom-rule.example^"}
	d.conf.FilterTiers = []Tier{{
		// tier-one references only the first of the two enabled lists.
		Name:      "tier-one",
		FilterIDs: []rules.ListID{1},
	}, {
		// empty-tier references only a list ID that isn't among the
		// enabled filters, so it must resolve to zero enabled lists.
		Name:      "empty-tier",
		FilterIDs: []rules.ListID{99},
	}}

	// Use the synchronous path to avoid the async-channel race; production
	// uses async=true, but the compiled result is the same code path
	// (initFiltering).
	d.EnableFilters(false)

	setts := &Settings{ProtectionEnabled: true, FilteringEnabled: true}

	t.Run("global_sees_everything", func(t *testing.T) {
		d.checkMatch(t, "tier-list.example", setts)
		d.checkMatch(t, "other-list.example", setts)
		d.checkMatch(t, "custom-rule.example", setts)
	})

	t.Run("tier_isolated_to_its_own_list", func(t *testing.T) {
		tiered := *setts
		tiered.FilterTier = "tier-one"

		d.checkMatch(t, "tier-list.example", &tiered)
		d.checkMatchEmpty(t, "other-list.example", &tiered)
	})

	t.Run("tier_with_no_enabled_lists_fails_open", func(t *testing.T) {
		tiered := *setts
		tiered.FilterTier = "empty-tier"

		// Regression test for finding #1: a tier whose FilterIDs all
		// resolve to disabled/nonexistent lists must not silently compile
		// to a valid-but-empty engine -- it must fail open to the global
		// engine, exactly like an unknown tier name does.
		d.checkMatch(t, "tier-list.example", &tiered)
		d.checkMatch(t, "other-list.example", &tiered)
	})

	t.Run("custom_user_rules_always_apply_to_tiered_client", func(t *testing.T) {
		tiered := *setts
		tiered.FilterTier = "tier-one"

		// Regression test for finding #5: a tier's FilterIDs gate
		// subscription lists only, never the client's own hand-written
		// custom rules.
		d.checkMatch(t, "custom-rule.example", &tiered)
	})
}
