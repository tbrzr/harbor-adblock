package home

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"path"
)

// apiTokenLogin is the reserved Basic Auth username that signals the password
// field carries a scoped API token rather than a web user's password.  It is
// checked before ordinary user lookup, so it must never collide with a
// legitimate login name.
const apiTokenLogin = "__api_token__"

// apiTokenYAML is the on-disk representation of a scoped API token.
type apiTokenYAML struct {
	// Name identifies the token for logging and revocation.  Not secret.
	Name string `yaml:"name"`

	// Hash is the lowercase hex-encoded SHA-256 digest of the raw token.  The
	// raw token itself is never stored.
	Hash string `yaml:"hash"`

	// Scope names the permission set this token is limited to.  See
	// [apiTokenScopes] for the allowed values.
	Scope string `yaml:"scope"`
}

// apiToken is the runtime form of [apiTokenYAML].
type apiToken struct {
	Name  string
	Hash  string
	Scope string
}

// allows reports whether the token's scope permits method and urlPath.
func (t *apiToken) allows(method, urlPath string) (ok bool) {
	rules, ok := apiTokenScopes[t.Scope]
	if !ok {
		return false
	}

	for _, ru := range rules {
		if ru.method != method {
			continue
		}

		matched, err := path.Match(ru.pattern, urlPath)
		if err == nil && matched {
			return true
		}
	}

	return false
}

// apiTokenRule is a single method+path-pattern permission within a scope.
type apiTokenRule struct {
	method  string
	pattern string
}

// apiTokenScopes maps scope names to the requests they permit.  Kept
// intentionally small and explicit: add scopes or rules only as real callers
// need them, not speculatively.
var apiTokenScopes = map[string][]apiTokenRule{
	// clients is scoped to exactly what the Omada->AGH name-sync job needs:
	// list, add, and update persistent clients.  Nothing else — no settings,
	// no query log, no filtering rules.
	"clients": {
		{method: http.MethodGet, pattern: "/control/clients"},
		{method: http.MethodPost, pattern: "/control/clients/add"},
		{method: http.MethodPost, pattern: "/control/clients/update"},
	},

	// stats is read-only access to the dashboard query/blocked counters.
	// Nothing that can change config or see per-query domains.
	"stats": {
		{method: http.MethodGet, pattern: "/control/stats"},
	},
}

// apiTokenStore holds the configured API tokens, keyed by the SHA-256 hash of
// the raw token value.
type apiTokenStore struct {
	byHash map[string]*apiToken
}

// newAPITokenStore builds a store from the YAML-loaded configuration.
func newAPITokenStore(conf []apiTokenYAML) (s *apiTokenStore) {
	byHash := make(map[string]*apiToken, len(conf))
	for _, c := range conf {
		byHash[c.Hash] = &apiToken{Name: c.Name, Hash: c.Hash, Scope: c.Scope}
	}

	return &apiTokenStore{byHash: byHash}
}

// lookup finds the token matching raw, if any.  raw is hashed before lookup;
// the plaintext token is never compared or logged directly.
func (s *apiTokenStore) lookup(raw string) (tok *apiToken, ok bool) {
	if s == nil || raw == "" {
		return nil, false
	}

	sum := sha256.Sum256([]byte(raw))
	tok, ok = s.byHash[hex.EncodeToString(sum[:])]

	return tok, ok
}
