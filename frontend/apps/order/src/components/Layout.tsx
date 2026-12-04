import { Outlet } from 'react-router'

import { Header } from './Header'

/** The frame around every page: header on top, the page below. */
export function Layout() {
  return (
    <div className="min-h-dvh">
      <Header />
      <Outlet />
    </div>
  )
}
