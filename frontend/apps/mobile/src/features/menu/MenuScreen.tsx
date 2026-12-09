/**
 * The menu tab. Without a chosen store it asks for one first (each store has
 * its own menu and stock). Then: the store at the top (with "Change"), and the
 * menu by category. Tapping a product to add it to the cart comes with the
 * cart (phase 2).
 */
import type { MenuProduct } from '@mondays/api'
import { formatPrice, toCents } from '@mondays/web'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, SectionList, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { ErrorState, Loading, Notice, Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { useMenu, useStores } from '../stores/queries'
import { useStoreChoice } from '../stores/StoreChoice'
import { StoreList, StoreStatusBadge } from '../stores/StoreList'

export function MenuScreen() {
  const { slug } = useStoreChoice()
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.stone50 }}>
      {slug ? <Menu slug={slug} /> : <ChooseStoreFirst />}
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

function ChooseStoreFirst() {
  const { t } = useTranslation()
  const { choose } = useStoreChoice()
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg }}>
      <Logo />
      <Text weight="bold" size={22} accessibilityRole="header" style={{ marginVertical: space.lg }}>
        {t('mobile.chooseStore')}
      </Text>
      <StoreList onPick={choose} />
    </ScrollView>
  )
}

function Menu({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation()
  const menu = useMenu(slug)
  const store = useStores().data?.find((s) => s.slug === slug)

  if (menu.isPending) return <Loading />
  if (menu.isError) return <ErrorState onRetry={() => void menu.refetch()} />

  const sections = menu.data.categories
    .filter((category) => category.products.length > 0)
    .map((category) => ({ key: category.slug, title: category.name, data: category.products }))
  const price = (value: string) => formatPrice(toCents(value), menu.data.currency, i18n.language)

  return (
    <SectionList
      sections={sections}
      keyExtractor={(product) => String(product.id)}
      stickySectionHeadersEnabled
      refreshing={menu.isRefetching}
      onRefresh={() => void menu.refetch()}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: space.lg }}>
          <Logo />
          <Pressable
            onPress={() => router.push('/stores')}
            accessibilityRole="button"
            accessibilityHint={t('stores.change')}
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
              <Text size={12} muted>
                {t('mobile.store')}
              </Text>
              <Text weight="bold">{store?.name ?? ''}</Text>
            </View>
            {store && <StoreStatusBadge status={store.status} />}
            <Text weight="semibold" size={14} style={{ color: colors.brand700 }}>
              {t('stores.change')}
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
  )
}

function ProductRow({ product, price }: { product: MenuProduct; price: string }) {
  const { t } = useTranslation()
  return (
    <View
      accessible
      style={{
        flexDirection: 'row',
        gap: space.md,
        marginHorizontal: space.lg,
        marginBottom: space.md,
        padding: space.md,
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.stone200,
        opacity: product.is_available ? 1 : 0.55,
      }}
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
    </View>
  )
}
