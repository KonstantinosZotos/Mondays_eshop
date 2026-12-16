# Windows app downloads

Served at `https://portal.mondayscafe.gr/downloads/`. On the server this folder
holds the files built by `pnpm --filter @mondays/desktop dist` (not in git):

- `MondaysStore-Setup.exe`: the installer the portal's ☰ menu links to
- `MondaysStore-Setup.exe.blockmap`: lets the installed apps download only what changed
- `latest.yml`: the version number the installed apps check every few hours

See `frontend/apps/desktop/README.md` for how to publish a new version.
