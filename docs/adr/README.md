# Architecture Decision Records (ADRs)

Each file records one important technical decision: the situation, what we
chose, the alternatives, and the trade-offs we accepted. They explain *why*
the code looks the way it does, long after the decision was made.

| # | Decision | Status |
|---|---|---|
| [0001](0001-modular-monolith.md) | Modular monolith architecture | Accepted |
| [0002](0002-tech-stack.md) | Technology stack | Accepted |
| [0003](0003-authentication.md) | Authentication with django-allauth (headless) | Accepted |
| [0004](0004-geography-and-store-selection.md) | Geography and store selection | Accepted |
| [0005](0005-catalogue-pricing.md) | Catalogue-based pricing, calculated on the server | Accepted |
| [0006](0006-ordering-app-frontend.md) | Ordering app frontend architecture | Accepted |
| [0007](0007-store-selection-and-cart.md) | Store selection, address search and the cart | Accepted |
| [0008](0008-accounts-in-the-ordering-app.md) | Accounts in the ordering app | Accepted |
| [0009](0009-placing-orders.md) | Placing orders | Accepted |
| [0010](0010-order-workflow-and-background-tasks.md) | Order workflow, background tasks and emails | Accepted |
| [0011](0011-store-portal.md) | Store portal | Accepted |
| [0012](0012-order-follow-up.md) | Auto-complete, order history, order again, louder alarm | Accepted |
| [0013](0013-coupons.md) | Coupons | Accepted |
| [0014](0014-loyalty-points.md) | Loyalty points | Accepted |
| [0015](0015-stamp-cards.md) | Stamp cards | Accepted |
| [0016](0016-menu-import.md) | Importing the real menu from the old ordering site | Accepted |
| [0017](0017-closing-pickup-or-delivery.md) | Stores can close pickup or delivery | Accepted |
| [0018](0018-marketing-site.md) | The marketing site: pre-rendered React pages | Accepted |
| [0019](0019-deployment.md) | Deployment: one Hetzner server with Docker Compose and Caddy | Accepted |
| [0020](0020-bot-protection-for-orders.md) | Protecting checkout against automated orders | Accepted |
| [0021](0021-automatic-discounts.md) | Automatic discounts, and no discount on the environmental tax | Accepted |
| [0022](0022-xqpos-pos.md) | Sending accepted orders to the xqpos POS; automatic acceptance | Accepted |
| [0023](0023-mobile-app.md) | The customer app for Android and iOS | Accepted |
| [0024](0024-windows-store-app.md) | The store portal as a Windows app | Accepted |

New ADRs copy the structure of an existing one and take the next number.
