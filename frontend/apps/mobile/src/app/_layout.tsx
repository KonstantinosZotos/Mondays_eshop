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
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SessionProvider } from '../features/account/session'
import { CartProvider, loadSavedCart } from '../features/cart/CartProvider'
import { OrderSetupProvider, savedSetup } from '../features/stores/OrderSetup'
import { loadLanguage } from '../i18n'
import { sessionToken } from '../lib/session'
import { colors, fonts } from '../theme'

void SplashScreen.preventAutoHideAsync()

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
})

async function loadSaved(): Promise<void> {
  await Promise.all([loadLanguage(), sessionToken.load(), savedSetup.load(), loadSavedCart()])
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

function Screens() {
  const { t } = useTranslation()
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
      <Stack.Screen name="login" options={{ title: t('account.login'), presentation: 'modal' }} />
      <Stack.Screen name="signup" options={{ title: t('account.signup'), presentation: 'modal' }} />
      <Stack.Screen
        name="verify-email"
        options={{ title: t('account.verifyTitle'), presentation: 'modal' }}
      />
      <Stack.Screen
        name="password-reset"
        options={{ title: t('account.resetTitle'), presentation: 'modal' }}
      />
      <Stack.Screen name="setup" options={{ title: t('setup.title'), presentation: 'modal' }} />
      <Stack.Screen name="product/[id]" options={{ title: '', presentation: 'modal' }} />
      {/* The cart sheet has its own stack (cart → checkout), with its own headers. */}
      <Stack.Screen name="cart" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="order/[id]" options={{ title: t('tabs.orders') }} />
    </Stack>
  )
}
