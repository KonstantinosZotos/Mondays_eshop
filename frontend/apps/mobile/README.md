# Monday's app (Android and iOS)

Expo / React Native. Why and how it's built: [ADR 0023](../../../docs/adr/0023-mobile-app.md).

## Run it on your phone

1. Start the backend (`docker compose up` in the project root). Your Mac's
   Wi-Fi address must be in the root `.env` as `DEV_LAN_ADDRESS`.
2. `cp .env.example .env.local` and put the same address in
   `EXPO_PUBLIC_API_URL`.
3. `pnpm start` (in this folder). Install **Expo Go** on the phone (same Wi-Fi), then
   scan the QR code, or "Enter URL manually": `exp://<your Mac's address>:8081`.

Changes appear on the phone as soon as you save. Emails (signup codes) go to
Mailpit: http://localhost:8025.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm exec expo install --check   # library versions that match Expo's SDK
```

Add libraries with `pnpm exec expo install <name>`, not `pnpm add`: it picks
the version that matches the Expo SDK.

## Where things are

- `src/app/`: the screens (Expo Router: one file per screen, `(tabs)/` the bottom tabs)
- `src/features/`: account (login state), stores and menu
- `src/components/ui.tsx`: text, buttons, form fields
- `src/lib/`: the API connection and what's kept on the phone
- `src/i18n/`: Greek and English texts
- `src/__tests__/`: tests (fake API in `src/test/`)
