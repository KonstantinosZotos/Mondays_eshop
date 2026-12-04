/**
 * The app's pages:
 *   /                             delivery or pickup, and from which store
 *   /mondays-kallithea            the menu of that store (shareable link)
 *   /mondays-kallithea/checkout   checkout
 *   /order/<tracking ID>          an order's page (confirmation, tracking)
 *   /account/...                  login, signup, email code, password reset, my account
 */
import { createBrowserRouter, type RouteObject } from 'react-router'

import { Layout } from '../components/Layout'
import { AccountPage } from '../features/account/AccountPage'
import { LoginPage } from '../features/account/LoginPage'
import { PasswordResetPage } from '../features/account/PasswordResetPage'
import { SignupPage } from '../features/account/SignupPage'
import { VerifyEmailPage } from '../features/account/VerifyEmailPage'
import { NotFoundState } from '../components/states'
import { CheckoutPage } from '../features/checkout/CheckoutPage'
import { MenuPage } from '../features/menu/MenuPage'
import { OrderPage } from '../features/orders/OrderPage'
import { StartPage } from '../features/stores/StartPage'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <StartPage /> },
      { path: '/account', element: <AccountPage /> },
      { path: '/account/login', element: <LoginPage /> },
      { path: '/account/signup', element: <SignupPage /> },
      { path: '/account/verify-email', element: <VerifyEmailPage /> },
      { path: '/account/password/reset', element: <PasswordResetPage /> },
      { path: '/:storeSlug', element: <MenuPage /> },
      { path: '/:storeSlug/checkout', element: <CheckoutPage /> },
      { path: '/order/:publicId', element: <OrderPage /> },
      { path: '*', element: <NotFoundState /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
