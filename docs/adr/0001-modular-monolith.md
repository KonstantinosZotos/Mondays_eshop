# 0001. Modular monolith architecture

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Mondays needs an ordering platform with many business areas: stores and
delivery zones, a product catalogue, orders, loyalty, coupons, payments,
notifications, and an integration with the stores' tax software (xqpos.io).
More features will follow (newsletter, mobile apps, CRM sync).

The system is built and maintained by one developer. Expected traffic is that
of a regional café chain: tens of stores, not millions of users.

## Decision

Build **one Django backend, deployed as a single application, with one
PostgreSQL database**, split internally into modules (Django apps) by business
area under `backend/apps/`.

Rules that keep the modules independent:

1. **Each module owns its data.** Other modules don't query its models directly.
2. **Modules talk through each other's public functions** (`services.py` for
   actions, `selectors.py` for queries), never through internal details.
3. **Views stay thin.** They handle HTTP only; business logic lives in services,
   where it can be tested without HTTP.
4. **Side effects react to events.** E.g. when an order is placed, the
   notifications and xqpos-sync modules react to it; the orders module doesn't
   need to know they exist.

## Alternatives considered

- **Microservices** (one service and database per area). Lets large teams deploy
  independently, but adds network calls between services, data spread across
  databases, distributed transactions, and many deployments. That is a heavy
  cost for one developer with no matching benefit at this scale.
- **Unstructured monolith** (one large app). Fastest at first, but business
  areas become tangled, and adding features gets riskier over time.

## Consequences

- One codebase, one deployment, one database: simple to run, debug and test.
- Database transactions keep related data consistent (an order, its loyalty
  points and its xqpos-sync entry are saved together or not at all).
- Clear module boundaries make it easy to add features, and to extract a module
  into its own service later if a real need appears.
- The boundary rules are a convention, not enforced by the framework, so code
  review must uphold them.
