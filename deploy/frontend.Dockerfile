# Builds the three React apps (ordering app, store portal, marketing site)
# into /out, the "www" volume Caddy serves. Used by the "builder" service.
FROM node:26-slim

# pnpm, the version the project uses (package.json "packageManager")
RUN npm install --global pnpm@12.26.0

WORKDIR /app
# Dependencies first, in their own layer, so code changes don't reinstall them
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/order/package.json apps/order/
COPY apps/portal/package.json apps/portal/
COPY apps/site/package.json apps/site/
COPY packages/api/package.json packages/api/
COPY packages/web/package.json packages/web/
RUN pnpm install --frozen-lockfile

COPY . .
COPY --chmod=755 build-frontends.sh /usr/local/bin/build-frontends
ENTRYPOINT ["build-frontends"]
