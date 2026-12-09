/**
 * The menu tab. First it asks how the customer orders (delivery to an address
 * or pickup), which decides the store: each store has its own menu and stock.
 * Then: that choice at the top (with "Change"), and the menu by category.
 */
import type { MenuProduct } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  View,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorState, Loading, Notice, Text } from '../../components/ui'
import { CART_BAR_HEIGHT, CartBar } from '../cart/CartBar'
import { useCart } from '../cart/CartProvider'
import { colors, radius, space } from '../../theme'
import { type Setup, useOrderSetup } from '../stores/OrderSetup'
import { useMenu, useStores } from '../stores/queries'
import { SetupPanel } from '../stores/SetupPanel'
import { StoreStatusBadge } from '../stores/StoreStatusBadge'

export function MenuScreen() {
  const { setup } = useOrderSetup()
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.stone50 }}>
      {setup ? <Menu setup={setup} /> : <SetupFirst />}
    </SafeAreaView>
  )
}

function Logo() {
  return (
    <Image
      source={require('../../../assets/images/logo.png')}
      style={{ width: 96, height: 50, alignSelf: 'center', marginVertical: space.sm }}
      contentFit="contain"
      accessibilityLabel="Monday's"
    />
  )
}

function SetupFirst() {
  const { t } = useTranslation()
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ padding: space.lg }} keyboardShouldPersistTaps="handled">
        <Logo />
        <Text weight="bold" size={22} accessibilityRole="header" style={{ marginTop: space.lg }}>
          {t('setup.title')}
        </Text>
        <Text muted style={{ marginTop: space.xs, marginBottom: space.lg }}>
          {t('setup.hint')}
        </Text>
        <SetupPanel />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function Menu({ setup }: { setup: Setup }) {
  const { t, i18n } = useTranslation()
  const menu = useMenu(setup.storeSlug)
  const store = useStores().data?.find((s) => s.slug === setup.storeSlug)
  const insets = useSafeAreaInsets()
  const { cart } = useCart()
  const hasCart = cart.storeSlug === setup.storeSlug && cart.lines.length > 0

  if (menu.isPending) return <Loading />
  if (menu.isError) return <ErrorState onRetry={() => void menu.refetch()} />

  const sections = menu.data.categories
    .filter((category) => category.products.length > 0)
    .map((category) => ({ key: category.slug, title: category.name, data: category.products }))
  const price = (value: string) => formatPrice(toCents(value), menu.data.currency, i18n.language)

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(product) => String(product.id)}
        stickySectionHeadersEnabled
        refreshing={menu.isRefetching}
        onRefresh={() => void menu.refetch()}
        // The tab bar floats over the list on iOS 26: "automatic" scrolls the
        // last products clear of it, and the padding clears the cart bar.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: space.xxl + (hasCart ? CART_BAR_HEIGHT : 0) }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: space.lg }}>
            <Logo />
            <Pressable
              onPress={() => router.push('/setup')}
              accessibilityRole="button"
              accessibilityHint={t('mobile.change')}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                backgroundColor: colors.white,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.stone200,
                padding: space.md,
                marginBottom: space.md,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text weight="bold" numberOfLines={1}>
                  {setup.fulfilment === 'delivery' && setup.address
                    ? t('setup.deliveryTo', {
                        address: `${setup.address.street} ${setup.address.streetNumber}`,
                      })
                    : t('mobile.pickupFrom', { store: store?.name ?? '' })}
                </Text>
                {setup.fulfilment === 'delivery' && (
                  <Text size={12} muted numberOfLines={1}>
                    {store?.name ?? ''}
                  </Text>
                )}
              </View>
              {store && <StoreStatusBadge status={store.status} />}
              <Text weight="semibold" size={14} style={{ color: colors.brand700 }}>
                {t('mobile.change')}
              </Text>
            </Pressable>
            {store && store.status !== 'open' && (
              <Notice>
                {t(store.status === 'paused' ? 'stores.pausedBanner' : 'stores.closedBanner')}{' '}
                {t('stores.browseOnly')}
              </Notice>
            )}
            {sections.length === 0 && <Text muted>{t('menu.empty')}</Text>}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View
            style={{
              backgroundColor: colors.stone50,
              paddingHorizontal: space.lg,
              paddingTop: space.lg,
              paddingBottom: space.sm,
            }}
          >
            <Text weight="bold" size={20} accessibilityRole="header">
              {section.title}
            </Text>
          </View>
        )}
        renderItem={({ item }) => <ProductRow product={item} price={price(item.price)} />}
      />
      <CartBar storeSlug={setup.storeSlug} bottom={insets.bottom} />
    </View>
  )
}

function ProductRow({ product, price }: { product: MenuProduct; price: string }) {
  const { t } = useTranslation()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !product.is_available }}
      disabled={!product.is_available}
      onPress={() => router.push(`/product/${product.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: space.md,
        marginHorizontal: space.lg,
        marginBottom: space.md,
        padding: space.md,
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.stone200,
        opacity: product.is_available ? (pressed ? 0.85 : 1) : 0.55,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text weight="bold">{product.name}</Text>
        {!!product.description && (
          <Text muted size={14} numberOfLines={2} style={{ marginTop: 2 }}>
            {product.description}
          </Text>
        )}
        <Text weight="semibold" style={{ marginTop: space.sm }}>
          {product.is_available ? price : t('menu.outOfStock')}
        </Text>
      </View>
      {product.image && (
        <Image
          source={product.image}
          style={{
            width: 88,
            height: 88,
            borderRadius: radius.md,
            backgroundColor: colors.stone100,
          }}
          contentFit="cover"
          transition={150}
        />
      )}
    </Pressable>
  )
}
