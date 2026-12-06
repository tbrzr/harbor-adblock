package home

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const testAPITokenRaw = "test-raw-token-value"

// testAPITokenHash is the SHA-256 hex digest of [testAPITokenRaw], computed
// independently of the code under test (via `sha256sum`) to avoid the test
// validating itself against its own hashing logic.
const testAPITokenHash = "2eb2fd3a47226bd7ca3bf51b9232a45ec79b79215a03ea31ce7601ac2e16c122"

func newTestAPITokenStore() (s *apiTokenStore) {
	return newAPITokenStore([]apiTokenYAML{{
		Name:  "test-token",
		Hash:  testAPITokenHash,
		Scope: "clients",
	}})
}

func TestApiTokenStore_lookup(t *testing.T) {
	s := newTestAPITokenStore()

	tok, ok := s.lookup(testAPITokenRaw)
	require.True(t, ok)
	assert.Equal(t, "test-token", tok.Name)
	assert.Equal(t, "clients", tok.Scope)

	_, ok = s.lookup("wrong-token")
	assert.False(t, ok)

	_, ok = s.lookup("")
	assert.False(t, ok)

	var nilStore *apiTokenStore
	_, ok = nilStore.lookup(testAPITokenRaw)
	assert.False(t, ok)
}

func TestApiToken_allows(t *testing.T) {
	tok := &apiToken{Name: "test-token", Scope: "clients"}

	testCases := []struct {
		name   string
		method string
		path   string
		want   bool
	}{{
		name:   "list_allowed",
		method: http.MethodGet,
		path:   "/control/clients",
		want:   true,
	}, {
		name:   "add_allowed",
		method: http.MethodPost,
		path:   "/control/clients/add",
		want:   true,
	}, {
		name:   "update_allowed",
		method: http.MethodPost,
		path:   "/control/clients/update",
		want:   true,
	}, {
		name:   "delete_denied",
		method: http.MethodPost,
		path:   "/control/clients/delete",
		want:   false,
	}, {
		name:   "wrong_method_denied",
		method: http.MethodDelete,
		path:   "/control/clients",
		want:   false,
	}, {
		name:   "unrelated_path_denied",
		method: http.MethodGet,
		path:   "/control/status",
		want:   false,
	}, {
		name:   "querylog_denied",
		method: http.MethodGet,
		path:   "/control/querylog",
		want:   false,
	}}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, tok.allows(tc.method, tc.path))
		})
	}

	unknownScope := &apiToken{Name: "bad-scope-token", Scope: "does-not-exist"}
	assert.False(t, unknownScope.allows(http.MethodGet, "/control/clients"))
}

func TestAuthMiddlewareDefault_handleAPIToken(t *testing.T) {
	mw := &authMiddlewareDefault{
		logger:      testLogger,
		rateLimiter: emptyRateLimiter{},
		apiTokens:   newTestAPITokenStore(),
	}

	served := false
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		served = true
		w.WriteHeader(http.StatusOK)
	})

	newReq := func(user, pass, method, path string) (r *http.Request) {
		r = httptest.NewRequest(method, path, nil)
		if user != "" {
			r.SetBasicAuth(user, pass)
		}
		r.RemoteAddr = "192.0.2.1:12345"

		return r
	}

	t.Run("no_credentials_falls_through", func(t *testing.T) {
		served = false
		w := httptest.NewRecorder()
		r := newReq("", "", http.MethodGet, "/control/clients")

		handled := mw.handleAPIToken(w, r, next)

		assert.False(t, handled)
		assert.False(t, served)
	})

	t.Run("non_token_login_falls_through", func(t *testing.T) {
		served = false
		w := httptest.NewRecorder()
		r := newReq("admin", testAPITokenRaw, http.MethodGet, "/control/clients")

		handled := mw.handleAPIToken(w, r, next)

		assert.False(t, handled)
		assert.False(t, served)
	})

	t.Run("valid_token_in_scope_served", func(t *testing.T) {
		served = false
		w := httptest.NewRecorder()
		r := newReq(apiTokenLogin, testAPITokenRaw, http.MethodGet, "/control/clients")

		handled := mw.handleAPIToken(w, r, next)

		assert.True(t, handled)
		assert.True(t, served)
		assert.Equal(t, http.StatusOK, w.Code)
	})

	t.Run("valid_token_out_of_scope_forbidden", func(t *testing.T) {
		served = false
		w := httptest.NewRecorder()
		r := newReq(apiTokenLogin, testAPITokenRaw, http.MethodGet, "/control/querylog")

		handled := mw.handleAPIToken(w, r, next)

		assert.True(t, handled)
		assert.False(t, served)
		assert.Equal(t, http.StatusForbidden, w.Code)
	})

	t.Run("invalid_token_unauthorized", func(t *testing.T) {
		served = false
		w := httptest.NewRecorder()
		r := newReq(apiTokenLogin, "wrong-token", http.MethodGet, "/control/clients")

		handled := mw.handleAPIToken(w, r, next)

		assert.True(t, handled)
		assert.False(t, served)
		assert.Equal(t, http.StatusUnauthorized, w.Code)
	})

	t.Run("nil_store_falls_through", func(t *testing.T) {
		nilMw := &authMiddlewareDefault{logger: testLogger, rateLimiter: emptyRateLimiter{}}
		served = false
		w := httptest.NewRecorder()
		r := newReq(apiTokenLogin, testAPITokenRaw, http.MethodGet, "/control/clients")

		handled := nilMw.handleAPIToken(w, r, next)

		assert.False(t, handled)
		assert.False(t, served)
	})
}
