import { Outlet } from 'react-router'

import { useCouponFromLink } from '../features/checkout/coupon'
import { OrderBubble } from '../features/orders/OrderBubble'
import { Footer } from './Footer'
import { Header } from './Header'

/** The frame around every page: header, the page, footer, and the order bubble. */
export function Layout() {
  useCouponFromLink() // ?coupon=SUMMER10 on any page
  return (
    // A column as tall as the screen: the footer stays at the bottom of short pages.
    <div className="flex min-h-dvh flex-col">
      <Header />
      <div className="flex-1">
        <Outlet />
      </div>
      <Footer />
      <OrderBubble />
    </div>
  )
}
