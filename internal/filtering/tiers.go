package filtering

import (
	"fmt"
	"slices"

	"github.com/AdguardTeam/AdGuardHome/internal/filtering/rulelist"
	"github.com/AdguardTeam/golibs/errors"
	"github.com/AdguardTeam/urlfilter/rules"
)

// Tier is a named subset of the globally enabled blocking filter lists.  It
// can be assigned to a client so that the client only sees the tier's lists
// instead of every globally enabled list.
type Tier struct {
	// Name uniquely identifies the tier.  It must not be empty.
	Name string `yaml:"name" json:"name"`

	// FilterIDs are the IDs of the enabled blocking filter lists included in
	// this tier.  The client's custom/user rules (rulelist.IDCustom) are
	// always included regardless of this list; there is no way to exclude
	// them from a tier.
	FilterIDs []rules.ListID `yaml:"filter_ids" json:"filter_ids"`
}

// cloneTiers returns a deep clone of tiers.
func cloneTiers(tiers []Tier) (clone []Tier) {
	if tiers == nil {
		return nil
	}

	clone = make([]Tier, len(tiers))
	for i, t := range tiers {
		clone[i] = Tier{
			Name:      t.Name,
			FilterIDs: slices.Clone(t.FilterIDs),
		}
	}

	return clone
}

// ValidateTiers returns an error if tiers contains an empty or duplicate
// name.
func ValidateTiers(tiers []Tier) (err error) {
	seen := make(map[string]struct{}, len(tiers))
	for _, t := range tiers {
		if t.Name == "" {
			return errors.Error("tier name must not be empty")
		}

		if _, ok := seen[t.Name]; ok {
			return fmt.Errorf("duplicate tier name %q", t.Name)
		}

		seen[t.Name] = struct{}{}
	}

	return nil
}

// tierBlockFilters returns the subset of blockFilters whose ID is in tier's
// FilterIDs, plus the client's custom/user rules pseudo-list
// (rulelist.IDCustom), if present in blockFilters.  The custom rules are
// always included: they're explicit local admin intent and must never be
// tier-gated.
func tierBlockFilters(blockFilters []Filter, tier Tier) (subset []Filter) {
	idSet := make(map[rules.ListID]struct{}, len(tier.FilterIDs))
	for _, id := range tier.FilterIDs {
		idSet[id] = struct{}{}
	}

	for _, f := range blockFilters {
		if f.ID == rulelist.IDCustom {
			subset = append(subset, f)

			continue
		}

		if _, ok := idSet[f.ID]; ok {
			subset = append(subset, f)
		}
	}

	return subset
}

// tierFilterIDCoverage reports how many of tier's distinct FilterIDs
// (requested) resolve to a filter list present in blockFilters (matched).  It
// does not consider the always-included custom/user rules pseudo-list.  If
// tier declares no FilterIDs, both matched and requested are 0.
func tierFilterIDCoverage(blockFilters []Filter, tier Tier) (matched, requested int) {
	if len(tier.FilterIDs) == 0 {
		return 0, 0
	}

	have := make(map[rules.ListID]struct{}, len(blockFilters))
	for _, f := range blockFilters {
		have[f.ID] = struct{}{}
	}

	want := make(map[rules.ListID]struct{}, len(tier.FilterIDs))
	for _, id := range tier.FilterIDs {
		want[id] = struct{}{}
	}

	requested = len(want)
	for id := range want {
		if _, ok := have[id]; ok {
			matched++
		}
	}

	return matched, requested
}
