/**
 * The app's frame. Before the first screen it loads, behind the splash
 * screen: the Manrope font, the language chosen earlier, the saved login and
 * how the customer orders (delivery or pickup, store). Then come the tabs, and the screens that slide up over
 * them (login, signup, choosing a store...).
 */
import {
  Manrope_400Regular,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { router, Stack } from 'expo-router'
import * as Notifications from 'expo-notifications'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CloseButton } from '../components/CloseButton'
import { SessionProvider } from '../features/account/session'
import { CartProvider, loadSavedCart } from '../features/cart/CartProvider'
import { OrderSetupProvider, savedSetup } from '../features/stores/OrderSetup'
import i18n, { loadLanguage } from '../i18n'
import { setUpAppFocus } from '../lib/refresh'
import { setUpNotifications } from '../lib/push'
import { sessionToken } from '../lib/session'
import { colors, fonts } from '../theme'

void SplashScreen.preventAutoHideAsync()

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
})
// The API answers in the app's language (product, card and store names), so
// after a switch everything already loaded is fetched again in the new one.
i18n.on('languageChanged', () => void queryClient.invalidateQueries())
// Coming back from the background reloads what's on screen (see lib/refresh).
setUpAppFocus()

async function loadSaved(): Promise<void> {
  await Promise.all([loadLanguage(), sessionToken.load(), savedSetup.load(), loadSavedCart()])
  await setUpNotifications(i18n.t('mobile.pushChannel')).catch(() => {})
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  })
  const [savedLoaded, setSavedLoaded] = useState(false)

  useEffect(() => {
    loadSaved().finally(() => setSavedLoaded(true))
  }, [])

  const ready = (fontsLoaded || !!fontError) && savedLoaded
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

  if (!ready) return null
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <OrderSetupProvider>
          <CartProvider>
            <StatusBar style="dark" />
            <Screens />
          </CartProvider>
        </OrderSetupProvider>
      </SessionProvider>
    </QueryClientProvider>
  )
}

/** A screen that slides up as a sheet, with ✕ to close it (or swipe it down). */
function sheet(title: string) {
  return {
    title,
    presentation: 'modal' as const,
    // Android opens these full-screen and adds a back arrow; ✕ already closes.
    headerBackVisible: false,
    headerRight: () => <CloseButton onPress={() => router.back()} />,
  }
}

/** Tapping an order notification opens that order (also when it started the app). */
function useOpenTappedOrder() {
  const response = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const order = response?.notification.request.content.data?.order
    if (typeof order === 'string') {
      router.push(`/order/${order}`)
      void Notifications.clearLastNotificationResponseAsync() // only once
    }
  }, [response])
}

function Screens() {
  const { t } = useTranslation()
  useOpenTappedOrder()
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.brand700,
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.stone900 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.stone50 },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={sheet(t('account.login'))} />
      <Stack.Screen name="signup" options={sheet(t('account.signup'))} />
      <Stack.Screen name="verify-email" options={sheet(t('account.verifyTitle'))} />
      <Stack.Screen name="password-reset" options={sheet(t('account.resetTitle'))} />
      <Stack.Screen name="setup" options={sheet(t('setup.title'))} />
      {/* See-through header: the product's photo starts at the top, ✕ floats on it. */}
      <Stack.Screen
        name="product/[id]"
        options={{ ...sheet(''), headerTransparent: true, headerShadowVisible: false }}
      />
      {/* The cart sheet has its own stack (cart → checkout), with its own headers. */}
      <Stack.Screen name="cart" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen
        name="address/[id]"
        options={({ route }) =>
          sheet(
            (route.params as { id?: string })?.id === 'new'
              ? t('mobile.newAddress')
              : t('mobile.editAddress'),
          )
        }
      />
      <Stack.Screen name="delete-account" options={sheet(t('account.deleteTitle'))} />
      <Stack.Screen name="order/[id]" options={{ title: t('tabs.orders') }} />
    </Stack>
  )
}
