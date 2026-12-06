package home

import (
	"context"
	"crypto/rand"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/AdguardTeam/AdGuardHome/internal/aghuser"
	"github.com/AdguardTeam/golibs/errors"
	"github.com/AdguardTeam/golibs/logutil/slogutil"
	"github.com/AdguardTeam/golibs/netutil"
	"github.com/AdguardTeam/golibs/netutil/httputil"
	"github.com/AdguardTeam/golibs/timeutil"
	"golang.org/x/crypto/bcrypt"
)

// Sentinel errors for password-change and recovery-code operations.
const (
	errUserNotFound      errors.Error = "user not found"
	errWrongPassword     errors.Error = "wrong current password"
	errNoRecoveryCode    errors.Error = "no recovery code set for this user"
	errWrongRecoveryCode errors.Error = "wrong recovery code"
)

// recoveryCodeAlphabet is Crockford's base32 alphabet: unambiguous when
// handwritten or read aloud (no 0/O or 1/I/L confusion).
const recoveryCodeAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

// newRecoveryCode returns a new random recovery code formatted as four
// groups of four characters, e.g. "ABCD-EFGH-JKMN-PQRS" (~77 bits of
// entropy).  It panics if the system's cryptographic randomness source
// fails, which should never happen.
func newRecoveryCode() (code string) {
	const groups, groupLen = 4, 4

	raw := make([]byte, groups*groupLen)
	_, err := rand.Read(raw)
	if err != nil {
		panic(fmt.Errorf("reading random bytes: %w", err))
	}

	parts := make([]string, groups)
	for i := range groups {
		group := make([]byte, groupLen)
		for j := range groupLen {
			group[j] = recoveryCodeAlphabet[int(raw[i*groupLen+j])%len(recoveryCodeAlphabet)]
		}
		parts[i] = string(group)
	}

	return strings.Join(parts, "-")
}

// sessionsDBName is the name of the file where session data is stored.
const sessionsDBName = "sessions.db"

// webUser represents a user of the Web UI.
//
// TODO(s.chzhen):  Improve naming.
type webUser struct {
	// Name represents the login name of the web user.
	Name string `yaml:"name"`

	// PasswordHash is the hashed representation of the web user password.
	PasswordHash string `yaml:"password"`

	// RecoveryCodeHash is the bcrypt hash of the current self-service
	// password-reset recovery code.  Empty if none has been generated yet.
	RecoveryCodeHash string `yaml:"recovery_code,omitempty"`

	// UserID is the unique identifier of the web user.
	UserID aghuser.UserID `yaml:"-"`
}

// toUser returns the new properly initialized *aghuser.User using stored
// properties.  It panics if there is an error generating the user ID.
func (wu *webUser) toUser() (u *aghuser.User) {
	uid := wu.UserID
	if uid == (aghuser.UserID{}) {
		uid = aghuser.MustNewUserID()
	}

	return &aghuser.User{
		Password:         aghuser.NewDefaultPassword(wu.PasswordHash),
		Login:            aghuser.Login(wu.Name),
		RecoveryCodeHash: wu.RecoveryCodeHash,
		ID:               uid,
	}
}

// authConfig is the configuration structure for [auth].
type authConfig struct {
	// baseLogger is used for creating other loggers.  It must not be nil.
	baseLogger *slog.Logger

	// mux is the server's multiplexer.  It must not be nil.
	mux *http.ServeMux

	// gliNetTokenRoot is the root where GLiNet tokens are stored.  It must not
	// be nil if isGLiNet is true.
	gliNetTokenRoot *os.Root

	// rateLimiter manages the rate limiting for login attempts.  It must not be
	// nil.
	rateLimiter loginRateLimiter

	// trustedProxies is a set of subnets considered as trusted.
	trustedProxies netutil.SubnetSet

	// dbFilename is the name of the file where session data is stored.  It must
	// not be empty.
	dbFilename string

	// doHRoutes is a list of DoH routes for public access.
	doHRoutes []string

	// users contains web user information from the configuration file.
	users []webUser

	// apiTokens contains the scoped API tokens from the configuration file.
	apiTokens []apiTokenYAML

	// sessionTTL is the TTL (Time To Live) for web user sessions.
	sessionTTL time.Duration

	// isGLiNet indicates whether GLiNet mode is enabled.
	isGLiNet bool
}

// auth stores web user information and handles authentication.
type auth struct {
	// logger is used to log the operation of the auth module.
	logger *slog.Logger

	// mux is the server's multiplexer.
	mux *http.ServeMux

	// gliNetTokenRoot is the root where GLiNet tokens are stored.  It must not
	// be nil if isGLiNet is true.
	gliNetTokenRoot *os.Root

	// rateLimiter manages rate limiting for login attempts.
	rateLimiter loginRateLimiter

	// trustedProxies is a set of subnets considered trusted.
	trustedProxies netutil.SubnetSet

	// sessions stores web users' sessions.
	sessions aghuser.SessionStorage

	// users stores user credentials.
	users aghuser.DB

	// apiTokens stores scoped API tokens, checked ahead of ordinary user
	// auth for requests using the reserved [apiTokenLogin] Basic Auth
	// username.
	apiTokens *apiTokenStore

	// doHRoutes is a list of DoH routes for public access.
	doHRoutes []string

	// isGLiNet indicates whether GLiNet mode is enabled.
	isGLiNet bool

	// isUserless indicates that there are no users defined in the configuration
	// file.
	isUserless bool
}

// newAuth returns the new properly initialized *auth.
func newAuth(ctx context.Context, conf *authConfig) (a *auth, err error) {
	userDB := aghuser.NewDefaultDB()
	for i, u := range conf.users {
		err = userDB.Create(ctx, u.toUser())
		if err != nil {
			return nil, fmt.Errorf("users: at index %d: %w", i, err)
		}
	}

	s, err := aghuser.NewDefaultSessionStorage(ctx, &aghuser.DefaultSessionStorageConfig{
		Logger:     conf.baseLogger.With(slogutil.KeyPrefix, "session_storage"),
		Clock:      timeutil.SystemClock{},
		UserDB:     userDB,
		DBPath:     conf.dbFilename,
		SessionTTL: conf.sessionTTL,
	})
	if err != nil {
		return nil, fmt.Errorf("creating session storage: %w", err)
	}

	return &auth{
		logger:          conf.baseLogger.With(slogutil.KeyPrefix, "auth"),
		mux:             conf.mux,
		rateLimiter:     conf.rateLimiter,
		trustedProxies:  conf.trustedProxies,
		gliNetTokenRoot: conf.gliNetTokenRoot,
		sessions:        s,
		users:           userDB,
		apiTokens:       newAPITokenStore(conf.apiTokens),
		doHRoutes:       conf.doHRoutes,
		isGLiNet:        conf.isGLiNet,
		isUserless:      len(conf.users) == 0,
	}, nil
}

// middleware returns authentication middleware.
func (a *auth) middleware() (mw httputil.Middleware) {
	if a.isGLiNet {
		return newAuthMiddlewareGLiNet(&authMiddlewareGLiNetConfig{
			logger:        a.logger,
			mux:           a.mux,
			clock:         timeutil.SystemClock{},
			doHRoutes:     a.doHRoutes,
			tokenFileRoot: a.gliNetTokenRoot,
			ttl:           glTokenTimeout,
			maxTokenSize:  MaxFileSize,
		})
	}

	return newAuthMiddlewareDefault(&authMiddlewareDefaultConfig{
		logger:         a.logger,
		mux:            a.mux,
		rateLimiter:    a.rateLimiter,
		trustedProxies: a.trustedProxies,
		sessions:       a.sessions,
		users:          a.users,
		apiTokens:      a.apiTokens,
		doHRoutes:      a.doHRoutes,
	})
}

// usersList returns a copy of a users list.
func (a *auth) usersList(ctx context.Context) (webUsers []webUser) {
	users, err := a.users.All(ctx)
	if err != nil {
		// Should not happen.
		panic(err)
	}

	webUsers = make([]webUser, 0, len(users))
	for _, u := range users {
		webUsers = append(webUsers, webUser{
			Name:             string(u.Login),
			PasswordHash:     string(u.Password.Hash()),
			RecoveryCodeHash: u.RecoveryCodeHash,
			UserID:           u.ID,
		})
	}

	return webUsers
}

// addUser adds a new user with the given password.  u must not be nil.
func (a *auth) addUser(ctx context.Context, u *webUser, password string) (err error) {
	if len(password) == 0 {
		return errors.Error("empty password")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("generating hash: %w", err)
	}

	u.PasswordHash = string(hash)

	err = a.users.Create(ctx, u.toUser())
	if err != nil {
		// Should not happen.
		panic(err)
	}

	a.isUserless = false

	a.logger.DebugContext(ctx, "added user", "login", u.Name)

	return nil
}

// changePassword verifies oldPassword for the user with the given login, sets
// newPassword, and rotates the user's recovery code.  The returned code is in
// plain text and is shown to the caller exactly once; only its bcrypt hash is
// persisted.
func (a *auth) changePassword(
	ctx context.Context,
	login aghuser.Login,
	oldPassword string,
	newPassword string,
) (recoveryCode string, err error) {
	u, err := a.users.ByLogin(ctx, login)
	if err != nil {
		// Should not happen.
		panic(err)
	}

	if u == nil {
		return "", errUserNotFound
	}

	if !u.Password.Authenticate(ctx, oldPassword) {
		return "", errWrongPassword
	}

	return a.setPassword(ctx, login, newPassword)
}

// generateRecoveryCode rotates the recovery code for the already-authenticated
// user with the given login, without touching their password, and returns the
// new code in plain text.
func (a *auth) generateRecoveryCode(ctx context.Context, login aghuser.Login) (recoveryCode string, err error) {
	u, err := a.users.ByLogin(ctx, login)
	if err != nil {
		// Should not happen.
		panic(err)
	}

	if u == nil {
		return "", errUserNotFound
	}

	return a.setRecoveryCode(ctx, login, u.Password)
}

// resetPassword verifies recoveryCode for the user with the given login, sets
// newPassword, and rotates the recovery code again (codes are single-use).
func (a *auth) resetPassword(
	ctx context.Context,
	login aghuser.Login,
	recoveryCode string,
	newPassword string,
) (newRecoveryCode string, err error) {
	u, err := a.users.ByLogin(ctx, login)
	if err != nil {
		// Should not happen.
		panic(err)
	}

	if u == nil {
		return "", errUserNotFound
	}

	if u.RecoveryCodeHash == "" {
		return "", errNoRecoveryCode
	}

	if bcrypt.CompareHashAndPassword([]byte(u.RecoveryCodeHash), []byte(recoveryCode)) != nil {
		return "", errWrongRecoveryCode
	}

	return a.setPassword(ctx, login, newPassword)
}

// setPassword hashes newPassword, rotates the recovery code, persists both to
// the user DB, and returns the new recovery code in plain text.
func (a *auth) setPassword(
	ctx context.Context,
	login aghuser.Login,
	newPassword string,
) (recoveryCode string, err error) {
	if len(newPassword) == 0 {
		return "", errors.Error("empty password")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return "", fmt.Errorf("generating hash: %w", err)
	}

	return a.setRecoveryCode(ctx, login, aghuser.NewDefaultPassword(string(hash)))
}

// setRecoveryCode rotates the recovery code for login, persisting password
// (passed through unchanged by callers that aren't changing it) alongside the
// new recovery code's hash, and returns the new code in plain text.
func (a *auth) setRecoveryCode(
	ctx context.Context,
	login aghuser.Login,
	password aghuser.Password,
) (recoveryCode string, err error) {
	recoveryCode = newRecoveryCode()

	codeHash, err := bcrypt.GenerateFromPassword([]byte(recoveryCode), bcrypt.DefaultCost)
	if err != nil {
		return "", fmt.Errorf("generating recovery code hash: %w", err)
	}

	err = a.users.UpdateCredentials(ctx, login, password, string(codeHash))
	if err != nil {
		return "", fmt.Errorf("updating credentials: %w", err)
	}

	a.logger.InfoContext(ctx, "recovery code rotated", "login", login)

	return recoveryCode, nil
}

// close closes the authentication database.
func (a *auth) close(ctx context.Context) {
	err := a.sessions.Close()
	if err != nil {
		a.logger.ErrorContext(ctx, "closing session storage", slogutil.KeyError, err)
	}
}
