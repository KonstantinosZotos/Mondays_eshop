/**
 * The menu tab. First it asks how the customer orders (delivery to an address
 * or pickup), which decides the store: each store has its own menu and stock.
 * Then: that choice at the top (with "Change"), the search and categories bar
 * that stays at the top (MenuBar), and the menu by category.
 */
import type { MenuProduct, Store } from '@mondays/api'
import { formatPrice, matchesSearch, toCents } from '@mondays/web'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { createContext, type ReactNode, use, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type LayoutChangeEvent,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorState, Loading, Notice, Text } from '../../components/ui'
import { usePullRefresh } from '../../lib/refresh'
import { CART_BAR_HEIGHT, CartBar } from '../cart/CartBar'
import { useCart } from '../cart/CartProvider'
import { colors, radius, space } from '../../theme'
import { type Setup, useOrderSetup } from '../stores/OrderSetup'
import { useMenu, useStores } from '../stores/queries'
import { MenuBar } from './MenuBar'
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

/** The rows of the menu list: the bar (row 1) stays at the top while scrolling. */
type Row =
  | { kind: 'header' }
  | { kind: 'bar' }
  | { kind: 'category'; slug: string; title: string }
  | { kind: 'product'; slug: string; product: MenuProduct }
  | { kind: 'empty' }

/** Each row's position in the list, as rows are laid out (see Cell). */
const PositionsContext = createContext<((index: number, y: number) => void) | null>(null)

function Menu({ setup }: { setup: Setup }) {
  const { t, i18n } = useTranslation()
  const menu = useMenu(setup.storeSlug)
  const stores = useStores()
  const store = stores.data?.find((s) => s.slug === setup.storeSlug)
  // Pulling down reloads the store too: its open/closed status is shown here.
  const pull = usePullRefresh(menu.refetch, stores.refetch)
  const insets = useSafeAreaInsets()
  const { cart } = useCart()
  const hasCart = cart.storeSlug === setup.storeSlug && cart.lines.length > 0
  const [search, setSearch] = useState('')
  const [active, setActive] = useState<string>()
  const list = useRef<FlatList<Row>>(null)
  const positions = useRef(new Map<number, number>()) // row index → y
  const barHeight = useRef(0)
  const followScroll = useRef(0) // ignore scrolling until then (a tap's own scroll)

  if (menu.isPending) return <Loading />
  if (menu.isError) return <ErrorState onRetry={() => void menu.refetch()} />

  const categories = menu.data.categories.filter((category) => category.products.length > 0)
  const shown = filterMenu(categories, search)
  const rows: Row[] = [
    { kind: 'header' },
    { kind: 'bar' },
    ...shown.flatMap((category): Row[] => [
      { kind: 'category', slug: category.slug, title: category.name },
      ...category.products.map((product): Row => ({
        kind: 'product',
        slug: category.slug,
        product,
      })),
    ]),
  ]
  if (shown.length === 0) rows.push({ kind: 'empty' })
  const current = active && shown.some((c) => c.slug === active) ? active : shown[0]?.slug
  const price = (value: string) => formatPrice(toCents(value), menu.data.currency, i18n.language)

  /** The category whose title is at or above the bar's bottom edge. */
  const followCategory = (y: number) => {
    if (Date.now() < followScroll.current) return
    let found = shown[0]?.slug
    rows.forEach((row, index) => {
      const top = positions.current.get(index)
      if (row.kind === 'category' && top !== undefined && top <= y + barHeight.current + 1) {
        found = row.slug
      }
    })
    if (found !== current) setActive(found)
  }

  const goTo = (slug: string) => {
    const index = rows.findIndex((row) => row.kind === 'category' && row.slug === slug)
    if (index < 0) return
    setActive(slug)
    followScroll.current = Date.now() + 800
    const top = positions.current.get(index)
    if (top !== undefined) {
      list.current?.scrollToOffset({ offset: top - barHeight.current, animated: true })
    } else {
      list.current?.scrollToIndex({ index, viewOffset: barHeight.current, animated: true })
    }
  }

  const changeSearch = (value: string) => {
    positions.current.clear() // the rows change
    setSearch(value)
    // Keep the bar at the top, so the results show right under it.
    const barTop = positions.current.get(1)
    if (barTop !== undefined) list.current?.scrollToOffset({ offset: barTop, animated: false })
  }

  return (
    <View style={{ flex: 1 }}>
      <PositionsContext value={(index, y) => positions.current.set(index, y)}>
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={rowKey}
          stickyHeaderIndices={[1]}
          CellRendererComponent={Cell}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          scrollEventThrottle={32}
          onScroll={(event) => followCategory(event.nativeEvent.contentOffset.y)}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false })
            requestAnimationFrame(() =>
              list.current?.scrollToIndex({ index, viewOffset: barHeight.current }),
            )
          }}
          // The tab bar floats over the list on iOS 26: "automatic" scrolls the
          // last products clear of it, and the padding clears the cart bar.
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingBottom: space.xxl + (hasCart ? CART_BAR_HEIGHT : 0) }}
          renderItem={({ item }) => {
            switch (item.kind) {
              case 'header':
                return <MenuHeader setup={setup} storeName={store?.name} status={store?.status} />
              case 'bar':
                return (
                  <MenuBar
                    search={search}
                    onSearch={changeSearch}
                    categories={shown.map((c) => ({ slug: c.slug, name: c.name }))}
                    active={current}
                    onCategory={goTo}
                    onLayout={(event) => (barHeight.current = event.nativeEvent.layout.height)}
                  />
                )
              case 'category':
                return (
                  <View
                    style={{
                      paddingHorizontal: space.lg,
                      paddingTop: space.lg,
                      paddingBottom: space.sm,
                    }}
                  >
                    <Text weight="bold" size={20} accessibilityRole="header">
                      {item.title}
                    </Text>
                  </View>
                )
              case 'product':
                return <ProductRow product={item.product} price={price(item.product.price)} />
              case 'empty':
                return (
                  <Text muted style={{ padding: space.lg }}>
                    {categories.length === 0
                      ? t('menu.empty')
                      : t('menu.noResults', { query: search.trim() })}
                  </Text>
                )
            }
          }}
        />
      </PositionsContext>
      <CartBar storeSlug={setup.storeSlug} bottom={insets.bottom} />
    </View>
  )
}

/** A list cell that also reports where it is, so the menu knows each category's position. */
/** What FlatList gives each cell (React Native's CellRendererProps). */
interface CellProps {
  index: number
  item?: unknown
  cellKey?: string
  children: ReactNode
  style?: StyleProp<ViewStyle>
  onLayout?: (event: LayoutChangeEvent) => void
}

function Cell({ index, onLayout, item: _item, cellKey: _cellKey, ...props }: CellProps) {
  const report = use(PositionsContext)
  return (
    <View
      {...props}
      onLayout={(event) => {
        onLayout?.(event)
        report?.(index, event.nativeEvent.layout.y)
      }}
    />
  )
}

function rowKey(row: Row): string {
  switch (row.kind) {
    case 'category':
      return `category-${row.slug}`
    case 'product':
      return `product-${row.product.id}`
    default:
      return row.kind
  }
}

/**
 * The categories and products matching the search, as on the website: name,
 * description or category, without accents or capitals ("φρεντο" finds Freddo).
 */
function filterMenu<C extends { name: string; products: MenuProduct[] }>(
  categories: C[],
  search: string,
): C[] {
  if (!search.trim()) return categories
  return categories
    .map((category) => ({
      ...category,
      products: category.products.filter((product) =>
        matchesSearch(search, product.name, product.description, category.name),
      ),
    }))
    .filter((category) => category.products.length > 0)
}

/** The logo and the "how and from where" card, above the bar. */
function MenuHeader({
  setup,
  storeName,
  status,
}: {
  setup: Setup
  storeName: string | undefined
  status: Store['status'] | undefined
}) {
  const { t } = useTranslation()
  return (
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
              : t('mobile.pickupFrom', { store: storeName ?? '' })}
          </Text>
          {setup.fulfilment === 'delivery' && (
            <Text size={12} muted numberOfLines={1}>
              {storeName ?? ''}
            </Text>
          )}
        </View>
        {status && <StoreStatusBadge status={status} />}
        <Text weight="semibold" size={14} style={{ color: colors.brand700 }}>
          {t('mobile.change')}
        </Text>
      </Pressable>
      {status && status !== 'open' && (
        <Notice tone="danger">
          {t(status === 'paused' ? 'stores.pausedBanner' : 'stores.closedBanner')}{' '}
          {t('stores.browseOnly')}
        </Notice>
      )}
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
