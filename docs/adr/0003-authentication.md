# 0003. Authentication with django-allauth (headless)

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Customers sign up and log in from the ordering website, and later from iOS
and Android apps. We need signup, email verification, login, logout, password
reset and account deletion, with Google/Apple sign-in planned after launch.

Authentication is security-critical: mistakes leak accounts. The project has
one developer.

## Decision

Use **django-allauth in "headless" mode** (API only, no HTML pages):

- **Websites** use allauth's *browser* API (`/_allauth/browser/v1/`). Login sets
  Django's session cookie, which is `HttpOnly` (page scripts can't read it, so an
  injected script can't steal it) and protected against CSRF.
- **Mobile apps** use the *app* API (`/_allauth/app/v1/`). Login returns a session
  token the app keeps in the phone's secure storage and sends as the
  `X-Session-Token` header.
- Our own endpoints accept both, through DRF's `SessionAuthentication` and a
  small subclass of allauth's `XSessionTokenAuthentication` that answers
  **401** (log in, please) instead of 403 when no valid token is sent.

Configuration choices:

| Setting | Choice | Why |
|---|---|---|
| Login method | Email + password | No usernames to remember |
| Email verification | **Mandatory**, by **code** | Blocks fake accounts collecting coupons/points. A code works the same on web and mobile; links are awkward in apps. Guests can still order without an account. |
| Password reset | By code | Same reason |
| Signup fields | Email, password, first/last name, **phone (required)**, language, newsletter consent | Phone is needed for delivery; consent is recorded for GDPR |
| Rate limiting | allauth defaults | Slows down password guessing |
| Account deletion | `POST /api/v1/accounts/me/delete/` with password | GDPR right to erasure; Apple requires in-app deletion |

## Alternatives considered

- **Custom JWT endpoints (e.g. djangorestframework-simplejwt).** Popular, but we
  would write signup, verification and reset ourselves. JWTs can't be revoked
  before they expire, and storing them in the browser exposes them to injected
  scripts.
- **Plain Django sessions with our own views.** Fine for web, awkward for mobile,
  and still means writing verification and reset ourselves.

## Consequences

- Very little authentication code of our own: fewer places for security bugs.
- Google/Apple sign-in later is mostly configuration. (If the iOS app offers
  Google sign-in, Apple requires Sign in with Apple too.)
- Two sets of auth URLs (browser and app) to understand. allauth documents
  them at `/_allauth/openapi.html`.
- Behaviour to know: right after signup, logging in again before entering the
  code is refused for a few minutes (allauth won't send a second code that
  quickly). The frontend should continue the signup flow instead.
