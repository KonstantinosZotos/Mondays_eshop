# Monday's Κατάστημα (Windows app)

The store portal (`portal.mondayscafe.gr`) in its own Windows window, built with
Electron. It exists because the browser kept the new-order alarm silent: browsers
only play sound after a tap and slow down pages that are minimised or covered.
See `docs/adr/0024-windows-store-app.md`.

What the app adds around the live portal (`src/main.ts`):

- sound without a tap, and full-speed timers when the window is hidden
- tickets straight to the default printer, with no print window (`window.mondaysDesktop.print()`, see `src/preload.ts`)
- the screen stays awake; the app starts with Windows; a second start brings the window forward
- closing asks first ("new orders won't ring")
- no internet: a "trying again" page, and the portal comes back by itself
- F5 / Ctrl+R reload, Ctrl + / - / 0 text size
- updates itself from `portal.mondayscafe.gr/downloads/latest.yml` (checks every 6 hours, installs at the next start)

The portal is the live website, so **portal changes reach the stores without a new
app version**. A new version is only needed when `src/` here changes.

## Develop

```sh
pnpm --filter @mondays/portal dev          # the portal on http://localhost:5174
pnpm --filter @mondays/desktop dev         # the app, showing the local portal
```

`MONDAYS_PORTAL_URL` chooses the portal it opens (default: the live one).

## Publish a new version

1. Raise `version` in `package.json` (e.g. 1.0.0 → 1.0.1). The installed apps update
   only to a higher number.
2. Build the installer (works on the Mac; no Windows needed):

   ```sh
   pnpm --filter @mondays/desktop dist
   ```

   Output in `release/`: `MondaysStore-Setup.exe`, `MondaysStore-Setup.exe.blockmap`, `latest.yml`.

3. Copy them to the server, **latest.yml last** (an app that saw the new version
   before the installer arrived would fail to download it):

   ```sh
   cd frontend/apps/desktop/release
   scp MondaysStore-Setup.exe MondaysStore-Setup.exe.blockmap mondays@37.27.190.202:mondays_eshop/deploy/downloads/
   scp latest.yml mondays@37.27.190.202:mondays_eshop/deploy/downloads/
   ```

The installer isn't signed, so Windows warns the first time (see below). A code
signing certificate (e.g. Microsoft's Trusted Signing) would remove the warning;
it would be set up in `electron-builder.yml`.

## Installing in a store (for the staff, in Greek)

1. Στο portal, πατήστε **☰** (πάνω δεξιά) → **Λήψη εφαρμογής για Windows**.
2. Ανοίξτε το αρχείο **MondaysStore-Setup.exe** που κατέβηκε.
3. Αν εμφανιστεί «Τα Windows προστάτευσαν τον υπολογιστή σας» (Windows protected
   your PC): πατήστε **Περισσότερες πληροφορίες** (More info) → **Εκτέλεση ούτως ή
   άλλως** (Run anyway). Χρειάζεται μόνο την πρώτη φορά.
4. Η εφαρμογή εγκαθίσταται μόνη της και ανοίγει. Συνδεθείτε με τον λογαριασμό
   του καταστήματος, όπως στο portal.
5. Βεβαιωθείτε ότι ο εκτυπωτής αποδείξεων είναι ο **προεπιλεγμένος εκτυπωτής**
   των Windows (Ρυθμίσεις → Bluetooth και συσκευές → Εκτυπωτές).
6. Πατήστε **Δοκιμή ήχου** για να ελέγξετε την ένταση των ηχείων.

Από εδώ και πέρα η εφαρμογή ανοίγει μόνη της με τα Windows, υπάρχει εικονίδιο
**Monday's Κατάστημα** στην επιφάνεια εργασίας, και ενημερώνεται μόνη της. Το
παλιό παράθυρο του Chrome με το portal μπορεί να κλείσει.
