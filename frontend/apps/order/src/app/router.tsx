/**
 * The app's pages:
 *   /                    choose a store
 *   /mondays-kallithea   the menu of that store (shareable link)
 */
import { createBrowserRouter, type RouteObject } from 'react-router'

import { Layout } from '../components/Layout'
import { NotFoundState } from '../components/states'
import { MenuPage } from '../features/menu/MenuPage'
import { StoreChooserPage } from '../features/stores/StoreChooserPage'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <StoreChooserPage /> },
      { path: '/:storeSlug', element: <MenuPage /> },
      { path: '*', element: <NotFoundState /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
