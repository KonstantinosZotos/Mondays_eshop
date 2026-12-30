"""
Events other modules react to, without the orders module knowing about them
(emails in notifications, sending to xqpos in xqpos_sync, ...).

They are sent only after the database transaction is committed, so a listener
never sees an order that was rolled back.
"""

from django.dispatch import Signal

# Sent with order=<Order> after a new order is saved.
order_placed = Signal()

# Sent with order=<Order>, from_status, to_status and notify after a status change.
# notify=False: don't email or notify the customer (HQ cancelling a test order).
order_status_changed = Signal()

# Sent with order=<Order> after the store sets a new time for an accepted order.
order_estimate_changed = Signal()
