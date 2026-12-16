# 0024. The store portal as a Windows app

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Stores run the portal (ADR 0011) in Chrome on Windows 10
and 11 PCs. The new-order alarm often stayed silent. Browsers only allow sound
after a tap and forget it at every reload, and they slow down the timers of
pages that are minimised or covered, which is what the alarm rings on. The
portal already copes as well as a page can (it re-enables sound at any tap and
shows "Enable sound"), and printing without a dialog needed Chrome started with
special flags on each PC.

## Decision

**A Windows app that opens the live portal**, built with Electron, in
`frontend/apps/desktop`. Electron includes its own Chromium, so the app can set
what a website can't:

- sound without a tap (`autoplay-policy=no-user-gesture-required`) and no
  background slowdown (`backgroundThrottling: false` plus Chromium switches);
- printing straight to the default printer: the page calls
  `window.mondaysDesktop.print()` (a small preload bridge) instead of
  `window.print()`, and the app prints silently;
- the screen kept awake, start with Windows, one window only, a question before
  closing, an offline page that retries by itself.

**The portal stays a website.** The app loads `portal.mondayscafe.gr`; only
the portal's own pages and links to elsewhere open in the default browser. So
portal changes reach the stores at once, without a new app version. In a
browser everything works as before.

**Distribution from our server.** The portal's ☰ menu links to
`/downloads/MondaysStore-Setup.exe` (hidden inside the app). Caddy serves
`deploy/downloads/` on the portal address; the files are built on the Mac
(`electron-builder`, NSIS, no Windows needed) and copied there, not kept in
git. The installed apps update themselves with `electron-updater` from
`latest.yml` in the same folder (every 6 hours; installed at the next start, so
never during service). One-click install for the current Windows user, no admin
password.

## Consequences

- The installer (~120 MB) is not code-signed, so Windows shows "Windows
  protected your PC" once; the steps are in the app's README (in Greek for the
  staff). A certificate (e.g. Microsoft Trusted Signing, ~€10/month) can be
  added later in `electron-builder.yml`.
- A new app version is needed only for changes in `apps/desktop/src`; it is
  published by raising the version, building, and copying three files to the
  server (README).
- The server's frontend build doesn't install Electron (the builder only
  installs the websites' packages).
- Silent printing uses the PC's default printer: the receipt printer must be the
  default.
