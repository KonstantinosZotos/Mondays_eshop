/**
 * The portal's pages:
 *   /login                 staff login
 *   /                      choose a store (skipped when the user works in one store)
 *   /stores/<slug>         the orders board
 *   /stores/<slug>/stock   out-of-stock switches
 */
import { createBrowserRouter, type RouteObject } from 'react-router'

import { BoardPage } from '../features/board/BoardPage'
import { LoginPage } from '../features/session/LoginPage'
import { RequireStaff } from '../features/session/RequireStaff'
import { StorePicker } from '../features/session/StorePicker'
import { StockPage } from '../features/stock/StockPage'
import { StoreLayout } from '../components/StoreLayout'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireStaff />,
    children: [
      { path: '/', element: <StorePicker /> },
      {
        path: '/stores/:slug',
        element: <StoreLayout />,
        children: [
          { index: true, element: <BoardPage /> },
          { path: 'stock', element: <StockPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
