/**
 * "Order again": rebuilds a past order against the chosen store's menu today
 * (the website's rules, shared in @mondays/web: linesFromOrder), asks before
 * replacing a cart that has items, then says what was added (and what
 * couldn't be) and opens the cart.
 */
import { linesFromOrder } from '@mondays/web'
import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'

import { useCart } from '../cart/CartProvider'
import { useOrderSetup } from '../stores/OrderSetup'
import { menuQuery } from '../stores/queries'
import { orderQuery } from './queries'

export function useReorder() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { setup } = useOrderSetup()
  const { cart, dispatch } = useCart()

  async function fill(publicId: string, storeSlug: string) {
    try {
      const [order, menu] = await Promise.all([
        queryClient.fetchQuery(orderQuery(publicId)),
        queryClient.fetchQuery(menuQuery(storeSlug, i18n.language)),
      ])
      const { lines, skipped } = linesFromOrder(order, menu)
      const added = lines.reduce((sum, line) => sum + line.quantity, 0)
      if (lines.length > 0) dispatch({ type: 'replace', storeSlug, currency: menu.currency, lines })
      const message = [
        added > 0 ? t('reorder.added', { count: added }) : t('reorder.none'),
        skipped > 0 && added > 0 ? t('reorder.skipped', { count: skipped }) : '',
      ]
        .filter(Boolean)
        .join('\n')
      Alert.alert(t('reorder.button'), message, [
        { text: t('mobile.ok'), onPress: added > 0 ? () => router.push('/cart') : undefined },
      ])
    } catch {
      Alert.alert(t('app.error'))
    }
  }

  return (publicId: string) => {
    if (!setup) {
      // The menu (and prices) depend on the store: choose it first.
      Alert.alert(t('reorder.button'), t('mobile.chooseSetupFirst'), [
        { text: t('mobile.ok'), onPress: () => router.push('/setup') },
      ])
      return
    }
    const storeSlug = setup.storeSlug
    if (cart.lines.length > 0) {
      Alert.alert(t('reorder.button'), t('reorder.replaceCart'), [
        { text: t('account.cancel'), style: 'cancel' },
        { text: t('reorder.button'), onPress: () => void fill(publicId, storeSlug) },
      ])
    } else {
      void fill(publicId, storeSlug)
    }
  }
}
