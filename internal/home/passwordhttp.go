package home

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"unicode/utf8"

	"github.com/AdguardTeam/AdGuardHome/internal/aghhttp"
	"github.com/AdguardTeam/AdGuardHome/internal/aghuser"
	"github.com/AdguardTeam/golibs/httphdr"
	"github.com/AdguardTeam/golibs/logutil/slogutil"
	"github.com/AdguardTeam/golibs/netutil"
)

// changePasswordReqJSON is the request body for POST /control/change_password.
type changePasswordReqJSON struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

// recoveryCodeRespJSON is the response body for endpoints that (re-)issue a
// recovery code.  The code is shown to the caller exactly once.
type recoveryCodeRespJSON struct {
	RecoveryCode string `json:"recovery_code"`
}

// handleChangePassword is the handler for POST /control/change_password.  It
// requires an authenticated session and the caller's current password, and
// returns a freshly rotated recovery code.
func (web *webAPI) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	u, ok := webUserFromContext(ctx)
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)

		return
	}

	req := changePasswordReqJSON{}
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "json decode: %s", err)

		return
	}

	if utf8.RuneCountInString(req.NewPassword) < PasswordMinRunes {
		aghhttp.ErrorAndLog(
			ctx,
			l,
			r,
			w,
			http.StatusUnprocessableEntity,
			"password must be at least %d symbols long",
			PasswordMinRunes,
		)

		return
	}

	// Note: status must not be 403 here, or the client's global fetch wrapper
	// will treat a mistyped current password as a dead session and redirect
	// to /login.html instead of showing the form its actual error.
	code, err := web.auth.changePassword(ctx, u.Login, req.CurrentPassword, req.NewPassword)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusUnprocessableEntity, "%s", err)

		return
	}

	web.confModifier.Apply(ctx)

	l.InfoContext(ctx, "password changed", "user", u.Login)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, recoveryCodeRespJSON{RecoveryCode: code})
}

// handleGenerateRecoveryCode is the handler for
// POST /control/recovery_code/generate.  It requires an authenticated session
// but not the caller's password, and rotates + returns a new recovery code
// without changing the password.
func (web *webAPI) handleGenerateRecoveryCode(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	u, ok := webUserFromContext(ctx)
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)

		return
	}

	code, err := web.auth.generateRecoveryCode(ctx, u.Login)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusInternalServerError, "%s", err)

		return
	}

	web.confModifier.Apply(ctx)

	l.InfoContext(ctx, "recovery code generated", "user", u.Login)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, recoveryCodeRespJSON{RecoveryCode: code})
}

// forgotPasswordResetReqJSON is the request body for
// POST /control/forgot_password/reset.
type forgotPasswordResetReqJSON struct {
	Name         string `json:"name"`
	RecoveryCode string `json:"recovery_code"`
	NewPassword  string `json:"new_password"`
}

// handleForgotPasswordReset is the handler for
// POST /control/forgot_password/reset.  It is a public, unauthenticated
// endpoint gated by the same rate limiter as /control/login, since the
// recovery code is the only secret standing between an anonymous caller and a
// full account takeover.
func (web *webAPI) handleForgotPasswordReset(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	remoteIPStr, err := netutil.SplitHost(r.RemoteAddr)
	if err != nil {
		web.writeErrorWithIP(
			ctx,
			err,
			r,
			w,
			http.StatusBadRequest,
			r.RemoteAddr,
		)

		return
	}

	if rateLimiter := web.auth.rateLimiter; rateLimiter != nil {
		if left := rateLimiter.check(remoteIPStr); left > 0 {
			w.Header().Set(httphdr.RetryAfter, strconv.Itoa(int(left.Seconds())))
			web.writeErrorWithIP(
				ctx,
				fmt.Errorf("forgot password: blocked for %s", left),
				r,
				w,
				http.StatusTooManyRequests,
				remoteIPStr,
			)

			return
		}
	}

	req := forgotPasswordResetReqJSON{}
	err = json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "json decode: %s", err)

		return
	}

	if utf8.RuneCountInString(req.NewPassword) < PasswordMinRunes {
		aghhttp.ErrorAndLog(
			ctx,
			l,
			r,
			w,
			http.StatusUnprocessableEntity,
			"password must be at least %d symbols long",
			PasswordMinRunes,
		)

		return
	}

	// Note: status must not be 403 here (public/login-adjacent page), or the
	// client's global fetch wrapper redirects to /login.html instead of
	// showing the form its actual error.
	code, err := web.auth.resetPassword(ctx, aghuser.Login(req.Name), req.RecoveryCode, req.NewPassword)
	if err != nil {
		if rl := web.auth.rateLimiter; rl != nil {
			rl.inc(remoteIPStr)
		}

		l.WarnContext(
			ctx,
			"failed password reset attempt",
			"user", req.Name,
			"ip", remoteIPStr,
			slogutil.KeyError, err,
		)

		aghhttp.ErrorAndLog(
			ctx,
			l,
			r,
			w,
			http.StatusUnprocessableEntity,
			"invalid username or recovery code",
		)

		return
	}

	if rl := web.auth.rateLimiter; rl != nil {
		rl.remove(remoteIPStr)
	}

	web.confModifier.Apply(ctx)

	l.InfoContext(ctx, "password reset via recovery code", "user", req.Name, "ip", remoteIPStr)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, recoveryCodeRespJSON{RecoveryCode: code})
}
