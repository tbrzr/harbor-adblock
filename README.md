# Harbor Adblock: no query log, per-client tiers, password recovery

Harbor Adblock is an unofficial fork of [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome). Not affiliated with or endorsed by AdGuard. "AdGuard" is a trademark of its owner; it is used here only to name the upstream project.
Licensed GPL-3.0 like upstream (see `LICENSE.txt`). Upstream base: see `.upstream-base-version`.

This repository contains only the technical changes. Build and deploy tooling is not included.

## What differs from upstream

1. **The query log is removed from the code, not just switched off.**
   `internal/querylog` is deleted, along with its HTTP routes (`/control/querylog*`), the `querylog:` config section, the per-client
   `ignore_querylog` option, and the Query Log page in the web UI. There is no setting that can turn domain logging back on.
2. **Per-client blocklist tiers.** A tier is a named subset of the enabled filter lists. A client can be assigned a tier and then only
   uses that tier's lists (`internal/filtering/tiers*.go`, Filters > Tiers in the UI).
3. **Password change and recovery code.** `POST /control/change_password`, a one-time recovery code, and forgot/reset password flows.
4. **Scoped API tokens** accepted through Basic Auth (`internal/home/apitoken.go`).
5. **Monthly per-client statistics** that persist beyond the hourly retention window (`internal/stats/clientmonthly.go`).
6. **Branding:** the product name, logo, favicon, footer and setup-screen notices were changed to Harbor Adblock. The license text and source-file headers are unchanged. Internal identifiers (Go module path, binary name, log messages) still use the upstream names so that merging upstream stays practical.

## Known limitation

Statistics and DNS processing still run as upstream. The `dnsproxy` dependency can write a failed upstream exchange, including the
question name, to the process log at error level. This fork does not store it; where it goes depends on how you run the process
(stdout, journald). Check the dependency version in `go.mod` if this matters to you.

## Verify

* `git log -p` shows every change on top of the upstream base. Search the tree for `querylog` to confirm it is gone.
* Build it yourself and compare checksums with any binary you are asked to trust. Binaries are not a substitute for building from source.

## Build

```sh
npm ci --prefix client_v2
npm --prefix client_v2 run build-prod
SIGN=0 make go-build
```

The frontend is embedded in the binary, so run the frontend build first. Requires the Go version in `go.mod`.
