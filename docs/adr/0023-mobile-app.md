# 0023. The customer app for Android and iOS

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Customers order on order.mondayscafe.gr. HQ wants the same in an app on
Google Play (developer account approved) and the App Store (approval
pending). An app adds what a website can't do well: notifications when an
order is accepted or on its way, staying logged in, and a place on the home
screen. The plan from the start (ADR 0002) was Expo, and the backend has had
an app login since step 3 (ADR 0003: allauth's "app" API with an
`X-Session-Token` header, `apps.accounts.authentication`).

## Decision

**A real app, not the website in a frame.** Expo SDK 58 / React Native, in
`frontend/apps/mobile`, one code base for Android and iOS. Apple rejects apps
that only show a website, and native screens feel right on a phone.

**Shared with the websites.** The typed API client (`@mondays/api`, which can
now send the session token) and the login code (`@mondays/web`: the same
`outcome()` rules, with `createAppAuth` next to `createBrowserAuth`). Texts
are the ordering website's Greek and English wording, copied into the app's
own files plus a few app-only ones, so each can change without breaking the
other.

**Navigation.** Expo Router, files in `src/app` are screens: four tabs drawn
by the phone itself (`NativeTabs`: Menu, Orders, Rewards, Account) and
screens that slide up over them (login, signup, email code, password reset,
choosing a store).

**Login.** The token allauth returns is kept in the phone's encrypted store
(`expo-secure-store`: Android Keystore / iOS Keychain) and sent with every
request; it's forgotten at logout or when allauth answers 410 (expired).
**Ordering in the app needs an account with a verified email** (HQ's
choice): the website's invisible bot check (Cloudflare Turnstile, ADR 0020)
doesn't work reliably inside apps, and accounts bring points, order history
and notifications. Browsing the menu needs no account.

**Where the API is.** `EXPO_PUBLIC_API_URL`: in development the Mac's
address on the Wi-Fi (`.env.local`, not committed); store builds use
https://order.mondayscafe.gr, which already serves `/api` and `/_allauth`.

**Identity.** Name "Monday's"; app ID `gr.mondayscafe.order` on both
platforms (permanent once uploaded).

**Ordering (phase 2).**
- *Delivery or pickup* first, as on the website; delivery needs the account.
  New addresses are searched through **our server** (`apps.places`, Google
  Places API (New) with `GOOGLE_PLACES_SERVER_KEY`, restricted to the server's
  IP): a key inside the app could be copied out of it. Logged-in only, and
  limited per customer (`places` throttle, 300/hour), since searches cost
  money. Same Google "session" billing as the website.
- *Product options* and *order again* use the website's own rules, moved to
  `@mondays/web` (`selection.ts`, `reorder.ts`), so both follow one copy.
- *Cart → checkout → the placed order* happen in **one sheet** (a small stack
  inside the cart's sheet, HQ's request): back goes from checkout to the cart;
  after placing, the order's status replaces checkout and "Close" closes it.
- *No Turnstile for the app:* `OrderCreateView` skips it only when the
  request is logged in with the app's session token (a verified account). The
  hourly limit and the other protections still apply; website logins still
  need Turnstile.
- *State the screens show* (login, order setup, cart) lives in React state at
  the top of the app: screens under a sheet are paused ("frozen") and can
  miss a subscription's change, which a real phone showed. The cart is saved
  with AsyncStorage (the encrypted store has a small size limit).

**Account and rewards (phase 3).** The Rewards tab shows the member card
(QR code of the member code, for the stores later), points with history and
stamp cards; the Account tab edits details and saved addresses (new ones
through the address search), links the website's legal pages, and **deletes
the account** inside the app, which Google Play and the App Store require.
Every sheet has ✕ to close it, besides swiping it down.

**Notifications (phase 4).** The app gets a push token from Expo's push
service and registers it with the customer's login
(`POST /notifications/devices/`, removed at logout through `/devices/remove/`).
`notifications/push.py` sends on order updates in the order's language, in the
background like the emails; which updates notify is a one-row admin setting
(`PushSettings`: accepted with the time, ready, on its way, rejected, no
answer, cancelled on; new time and completed off). Uninstalled apps
(`DeviceNotRegistered`) are forgotten. The app asks permission **after the
first order**, with the reason, once (iPhones only ever show the question
once). Tapping a notification opens the order.

**Tests.** Jest with `jest-expo` and React Native Testing Library: screens
are rendered in memory against a fake API and fake storage.

**Order of work.** 1 skeleton, login and menu (this ADR) · 2 product
options, cart, checkout and tracking · 3 account, history, loyalty · 4
notifications (Expo push; Android needs a Firebase project) · 5 icon,
screenshots, privacy policy and Play's Data safety form, Play release ·
6 iOS after Apple's approval. Builds are made with EAS, Expo's build
service, so no Android Studio or Xcode set-up is needed.

## Consequences

- A change to an API response type breaks the app's type check as well as
  the websites', in the same pull request.
- Store builds can't be updated instantly like the website; old app versions
  stay in use, so API changes must stay backwards compatible.
- Guests who don't want an account keep the website.
- Expo Go (the development app) runs the app on a phone without a build
  until phase 4; notifications need a real build.
