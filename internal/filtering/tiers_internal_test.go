package filtering

import (
	"testing"

	"github.com/AdguardTeam/urlfilter/rules"
	"github.com/miekg/dns"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDNSFilter_FilterTiers(t *testing.T) {
	filters := []Filter{{
		ID:   rules.ListID(1),
		Data: []byte("||ads.example^\n"),
	}, {
		ID:   rules.ListID(2),
		Data: []byte("||adult.example^\n"),
	}}

	d, setts := newForTest(t, &Config{
		FilterTiers: []Tier{{
			Name:      "family",
			FilterIDs: []rules.ListID{1},
		}},
	}, filters)
	t.Cleanup(d.Close)

	t.Run("no_tier_sees_everything", func(t *testing.T) {
		d.checkMatch(t, "ads.example", setts)
		d.checkMatch(t, "adult.example", setts)
	})

	t.Run("family_tier_sees_only_its_list", func(t *testing.T) {
		tiered := *setts
		tiered.FilterTier = "family"

		d.checkMatch(t, "ads.example", &tiered)

		res, err := d.CheckHost("adult.example", dns.TypeA, &tiered)
		require.NoError(t, err)
		assert.False(t, res.IsFiltered)
	})

	t.Run("unknown_tier_fails_open_to_global", func(t *testing.T) {
		tiered := *setts
		tiered.FilterTier = "does-not-exist"

		d.checkMatch(t, "ads.example", &tiered)
		d.checkMatch(t, "adult.example", &tiered)
	})
}
