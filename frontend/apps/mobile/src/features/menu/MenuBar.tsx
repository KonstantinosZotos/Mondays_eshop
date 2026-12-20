/**
 * The bar that stays at the top of the menu while scrolling (as on the
 * ordering website): the search box and the row of categories. Tapping a
 * category scrolls to it; the one being read is green, and the row scrolls by
 * itself to keep it in view.
 */
import { type ComponentRef, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native'

import { Text } from '../../components/ui'
import { colors, fonts, radius, space } from '../../theme'

export interface BarCategory {
  slug: string
  name: string
}

export function MenuBar({
  search,
  onSearch,
  categories,
  active,
  onCategory,
  onLayout,
}: {
  search: string
  onSearch: (value: string) => void
  categories: BarCategory[]
  active: string | undefined
  onCategory: (slug: string) => void
  onLayout: (event: LayoutChangeEvent) => void
}) {
  const { t } = useTranslation()
  const row = useRef<ComponentRef<typeof ScrollView>>(null)
  const chips = useRef(new Map<string, number>()) // slug → x in the row

  // Keep the green chip in view (a little room on the left).
  useEffect(() => {
    const x = active ? chips.current.get(active) : undefined
    if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - space.lg), animated: true })
  }, [active])

  return (
    <View
      onLayout={onLayout}
      style={{
        backgroundColor: colors.stone50,
        paddingTop: space.sm,
        paddingBottom: space.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.stone200,
        gap: space.sm,
      }}
    >
      <View style={{ marginHorizontal: space.lg, justifyContent: 'center' }}>
        <Text style={{ position: 'absolute', left: space.md, zIndex: 1 }} accessible={false}>
          🔍
        </Text>
        <TextInput
          value={search}
          onChangeText={onSearch}
          placeholder={t('menu.search')}
          placeholderTextColor={colors.stone500}
          accessibilityLabel={t('menu.search')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="never"
          style={{
            backgroundColor: colors.white,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: colors.stone300,
            paddingVertical: 10,
            paddingLeft: 42,
            paddingRight: 44,
            fontFamily: fonts.regular,
            fontSize: 16,
            color: colors.stone900,
          }}
        />
        {!!search && (
          <Pressable
            onPress={() => onSearch('')}
            accessibilityRole="button"
            accessibilityLabel={t('menu.clearSearch')}
            hitSlop={8}
            style={{ position: 'absolute', right: space.sm, padding: space.xs }}
          >
            <Text size={20} muted>
              ×
            </Text>
          </Pressable>
        )}
      </View>
      {categories.length > 1 && (
        <ScrollView
          ref={row}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={t('menu.categories')}
          contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm }}
        >
          {categories.map((category) => {
            const selected = category.slug === active
            return (
              <Pressable
                key={category.slug}
                onPress={() => onCategory(category.slug)}
                onLayout={(event) => chips.current.set(category.slug, event.nativeEvent.layout.x)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  paddingHorizontal: space.md,
                  paddingVertical: 7,
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: selected ? colors.brand700 : colors.stone200,
                  backgroundColor: selected ? colors.brand700 : colors.white,
                }}
              >
                <Text
                  weight="semibold"
                  size={14}
                  style={{ color: selected ? colors.white : colors.stone700 }}
                >
                  {category.name}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      )}
    </View>
  )
}
