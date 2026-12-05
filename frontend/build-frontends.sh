#!/bin/sh
# Builds the React apps and puts them in /out, where Caddy serves them.
#   build-frontends              all three
#   build-frontends site         only the marketing site (the nightly rebuild)
# Each app is swapped in only once its build has succeeded, so visitors never
# see a half-built app, and a failed build leaves the previous one online.
set -eu
cd /app

for app in ${*:-order portal site}; do
  echo "== building $app"
  case $app in
    order | portal) pnpm --filter "./apps/$app" build && built="apps/$app/dist" ;;
    site) pnpm --filter ./apps/site build && built="apps/site/build/client" ;;
    *) echo "unknown app: $app" && exit 1 ;;
  esac
  rm -rf "/out/$app.new" "/out/$app.old"
  cp -r "$built" "/out/$app.new"
  if [ -d "/out/$app" ]; then mv "/out/$app" "/out/$app.old"; fi
  mv "/out/$app.new" "/out/$app"
  rm -rf "/out/$app.old"
  echo "== $app is online"
done
