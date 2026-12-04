# 0010. Order workflow, background tasks and emails

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

After checkout a store must accept an order (with an estimated time) or reject
it; orders nobody answers within 10 minutes are cancelled automatically with
a "store did not respond" message; customers follow the order and may cancel
it until the store accepts; emails go out at each important step. Sending an
email must never slow down checkout, and a job must be able to run "in 10
minutes" even if the web server restarts in the meantime.

## Decision

**One place changes statuses** (`orders/workflow.py`). An allowed-transitions
table defines the flow (pending → accepted → ready / out for delivery →
completed; pending → rejected / not responded / cancelled). Each change:

- locks the order row (`SELECT ... FOR UPDATE`) inside a transaction, so the
  store accepting and the 10-minute timeout can't both succeed at the same
  second,
- records an `OrderEvent` (from, to, who, when, note): the customer's timeline
  and the staff audit trail,
- sends `order_status_changed` after the commit.

**Background tasks with Django's Tasks framework** (built into Django 6) and
the `django-tasks-db` backend, which stores tasks in PostgreSQL; a separate
`worker` process (`manage.py db_worker`) runs them. When an order is placed,
a task is scheduled to run at its `accept_by` time (`run_after`); if the order
is still pending then, it becomes "not responded". If the store answered, the
task finds nothing to do (it is safe to run twice).

**Emails in their own module** (`notifications`). It listens to
`order_placed` and `order_status_changed` and queues one email task per event
(received, accepted, rejected, not responded, cancelled; none for ready / out
for delivery / completed, or estimate changes). The task renders the email in
the order's language from the shared layout, sends it, and records it in
`EmailLog` (sent or failed, with the error). The orders module doesn't know
emails exist.

**Customers follow their order** on a page that asks for updates every 10
seconds while the order is active (stopping once it is finished). Staff
answer orders from Django admin for now (accept with minutes pre-filled from
the store's default, reject with a reason, ready / out for delivery,
completed, change the time); the store portal (step 8) replaces this.

## Alternatives considered

- **Celery + Redis.** The industry standard for heavy workloads, but it adds
  a broker and its operations for a workload of a few emails and timers per
  order. Django's Tasks framework keeps the same "enqueue a task" code style,
  so switching later means changing the backend, not the code.
- **A cron job every minute** looking for overdue orders. Simple, but needs a
  scheduler, and runs every minute even when there are no orders.
- **Sending emails inside the request.** Checkout would wait for the mail
  server, and fail if it is down.
- **WebSockets for live updates now.** Instant, but needs more infrastructure;
  polling every 10 seconds is enough for customers, and step 8 decides on
  instant updates for the store portal.

## Consequences

- One more process to run (the worker) locally and in production.
- If the worker is down, emails and timeouts wait in the database and run when
  it comes back (none are lost).
- Tests use Django's dummy task backend: they check what was scheduled and
  run the task functions directly.
- pytest now always uses the test settings (`--ds`), also inside the Docker
  container, where the environment variable pointed to the dev settings.
