package filtering

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/AdguardTeam/AdGuardHome/internal/aghhttp"
	"github.com/AdguardTeam/AdGuardHome/internal/aghtest"
	"github.com/AdguardTeam/urlfilter/rules"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDNSFilter_handleFilterTiers(t *testing.T) {
	confModifier := &aghtest.ConfigModifier{}
	confModifier.OnApply = func(_ context.Context) {}

	d, err := New(&Config{
		Logger:          testLogger,
		ConfModifier:    confModifier,
		HTTPReg:         aghhttp.EmptyRegistrar{},
		RewritesEnabled: true,
	}, nil)
	require.NoError(t, err)
	t.Cleanup(d.Close)

	d.Start()

	t.Run("empty_list_initially", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodGet, "http://example.org", nil)
		w := httptest.NewRecorder()

		d.handleFilterTiersList(w, r)

		// Assert the raw response body is an empty JSON array, not null.
		// This catches regressions if the nil-to-empty-slice normalization is removed.
		assert.Equal(t, "[]\n", w.Body.String())

		// Also verify it decodes to an empty slice.
		var got []Tier
		require.NoError(t, json.NewDecoder(w.Body).Decode(&got))
		assert.Empty(t, got)
	})

	t.Run("set_and_list", func(t *testing.T) {
		want := []Tier{{Name: "family", FilterIDs: []rules.ListID{1, 3}}}
		body, mErr := json.Marshal(want)
		require.NoError(t, mErr)

		setReq := httptest.NewRequest(http.MethodPost, "http://example.org", bytes.NewReader(body))
		setW := httptest.NewRecorder()
		d.handleFilterTiersSet(setW, setReq)
		require.Equal(t, http.StatusOK, setW.Code)

		listReq := httptest.NewRequest(http.MethodGet, "http://example.org", nil)
		listW := httptest.NewRecorder()
		d.handleFilterTiersList(listW, listReq)

		var got []Tier
		require.NoError(t, json.NewDecoder(listW.Body).Decode(&got))
		assert.Equal(t, want, got)
	})

	t.Run("rejects_duplicate_names", func(t *testing.T) {
		dup := []Tier{
			{Name: "family", FilterIDs: []rules.ListID{1}},
			{Name: "family", FilterIDs: []rules.ListID{2}},
		}
		body, mErr := json.Marshal(dup)
		require.NoError(t, mErr)

		r := httptest.NewRequest(http.MethodPost, "http://example.org", bytes.NewReader(body))
		w := httptest.NewRecorder()
		d.handleFilterTiersSet(w, r)

		assert.Equal(t, http.StatusBadRequest, w.Code)
	})
}
