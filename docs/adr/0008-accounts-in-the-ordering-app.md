# 0008. Accounts in the ordering app

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Customers sign up, verify their email with a code, log in, reset forgotten
passwords and manage their profile and saved addresses in the ordering app.
The backend part exists since step 3 (django-allauth headless,
[ADR 0003](0003-authentication.md)). Emails and messages must be in Greek or
English, and branded.

## Decision

**Session cookie for the website, with CSRF protection.** The website uses
allauth's *browser* API: logging in sets an HttpOnly session cookie that
JavaScript can't read (so a script injected into the page can't steal it).
Every request that changes something carries Django's CSRF token in a header,
read from the `csrftoken` cookie, so other websites can't make a logged-in
customer's browser send requests. The mobile app will use the *app* API with a
session token instead.

**Generated types for the login API too.** allauth publishes an OpenAPI
schema (including our extra signup fields: name, phone, language). It is
exported with `manage.py export_auth_schema` and turned into TypeScript types,
like our own API; CI checks both are current. A small module
(`lib/auth.ts`) turns allauth's answers (200, 401 with pending steps such as
"verify your email", 400 with field errors) into four outcomes the screens
handle.

**Translations with Django's standard tools.** Backend texts customers see
(emails, cart errors) and admin labels use `gettext`; the Greek translations
live in `backend/locale/el/` (`makemessages`/`compilemessages`). Emails share
one HTML layout (tables and inline styles, since many email apps ignore
stylesheets) plus a plain-text version, and are sent in the language the
customer is using.

**Smaller decisions:**

- After login, customers return to where they were (`?next=`), but only to
  paths on this site: no "open redirect" to other websites.
- The password reset page answers the same whether or not the email has an
  account, so it can't be used to find out who is a customer.
- Logging out reloads the app, which clears personal data held in memory (the
  cart is kept).
- Logged-in customers with a default address that a store delivers to skip the
  "delivery or pickup" question.
- Saved addresses always have a location (from the address search) and
  require floor and doorbell name, so they can be used for delivery as they are.

## Alternatives considered

- **JWT tokens stored in the browser** (localStorage). Common, but any script
  injected into the page could read them; HttpOnly cookies can't be read by
  scripts.
- **Hand-written types for the login API.** Fewer files, but they would drift
  when allauth is upgraded.
- **Texts translated in templates with if/else per language.** Quick for two
  emails, but unmanageable as order emails and messages grow.

## Consequences

- In development the ordering app's dev server is a different origin from
  Django, so `CSRF_TRUSTED_ORIGINS` lists it (in production it comes from the
  environment).
- New translatable texts need `makemessages`, a translation and
  `compilemessages`; the Docker image includes the gettext tools.
- The order emails in step 7c reuse the email layout.
