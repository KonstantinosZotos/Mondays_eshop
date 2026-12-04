/**
 * The app's pages:
 *   /                             delivery or pickup, and from which store
 *   /mondays-kallithea            the menu of that store (shareable link)
 *   /mondays-kallithea/checkout   checkout (step 7)
 */
import { createBrowserRouter, type RouteObject } from 'react-router'

import { Layout } from '../components/Layout'
import { NotFoundState } from '../components/states'
import { CheckoutPlaceholderPage } from '../features/cart/CheckoutPlaceholderPage'
import { MenuPage } from '../features/menu/MenuPage'
import { StartPage } from '../features/stores/StartPage'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <StartPage /> },
      { path: '/:storeSlug', element: <MenuPage /> },
      { path: '/:storeSlug/checkout', element: <CheckoutPlaceholderPage /> },
      { path: '*', element: <NotFoundState /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
