import { Outlet } from 'react-router'

import { useCouponFromLink } from '../features/checkout/coupon'
import { OrderBubble } from '../features/orders/OrderBubble'
import { Header } from './Header'

/** The frame around every page: header on top, the page below, the order bubble. */
export function Layout() {
  useCouponFromLink() // ?coupon=SUMMER10 on any page
  return (
    <div className="min-h-dvh">
      <Header />
      <Outlet />
      <OrderBubble />
    </div>
  )
}
