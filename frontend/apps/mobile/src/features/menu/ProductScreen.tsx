/**
 * A product's options and quantity, then "Add". The rules (required groups,
 * how many choices, nested groups like Syrup → Flavour, prices) are the
 * website's own, shared in @mondays/web (selection.ts). The server checks and
 * prices everything again at checkout.
 */
import type { MenuProduct } from '@mondays/api'
import {
  type Choice,
  type Choices,
  describeChoices,
  formatPrice,
  LINE_NOTES_MAX_LENGTH,
  type GroupLike,
  initialChoices,
  missingGroups,
  toApiChoices,
  toCents,
  toggleOption,
  unavailableChoices,
  unitPrice,
} from '@mondays/web'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import type { TFunction } from 'i18next'
import { type ComponentRef, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { QuantityStepper } from '../../components/QuantityStepper'
import { Button, ErrorState, Loading, Text } from '../../components/ui'
import { colors, fonts, radius, space } from '../../theme'
import { useCart } from '../cart/CartProvider'
import { useOrderSetup } from '../stores/OrderSetup'
import { useMenu, useStores } from '../stores/queries'

/** Android's header height, kept free when a product has no photo. */
const HEADER = 64

export function ProductScreen({ productId }: { productId: number }) {
  const { setup } = useOrderSetup()
  const menu = useMenu(setup?.storeSlug ?? '')
  if (!setup) return null
  if (menu.isPending) return <Loading />
  if (menu.isError) return <ErrorState onRetry={() => void menu.refetch()} />
  const product = menu.data.categories
    .flatMap((category) => category.products)
    .find((p) => p.id === productId)
  if (!product) return <ErrorState onRetry={() => router.back()} />
  return <ProductForm product={product} storeSlug={setup.storeSlug} currency={menu.data.currency} />
}

function ProductForm({
  product,
  storeSlug,
  currency,
}: {
  product: MenuProduct
  storeSlug: string
  currency: string
}) {
  const { t, i18n } = useTranslation()
  const insets = useSafeAreaInsets()
  const { dispatch } = useCart()
  const store = useStores().data?.find((s) => s.slug === storeSlug)
  const [choices, setChoices] = useState<Choices>(() => initialChoices(product.modifier_groups))
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)

  const groups = product.modifier_groups
  const missing = missingGroups(groups, choices)
  // The menu refreshes while the screen is open: the product or a chosen
  // option may run out meanwhile.
  const gone = unavailableChoices(groups, choices)
  const soldOut = !product.is_available
  const canOrder = store?.status === 'open'
  const price = unitPrice(product, choices)
  const money = (cents: number) => formatPrice(cents, currency, i18n.language)

  function add() {
    dispatch({
      type: 'add',
      storeSlug,
      currency,
      line: {
        productId: product.id,
        name: product.name,
        summary: describeChoices(groups, choices),
        choices: toApiChoices(groups, choices),
        unitPrice: price,
        quantity,
        notes: notes.trim(),
      },
    })
    router.back()
  }

  const problem = !canOrder
    ? null
    : soldOut
      ? t('menu.soldOutNow')
      : gone.length > 0
        ? t('menu.optionsGone', { options: gone.map((o) => o.name).join(', ') })
        : missing.length > 0
          ? t('menu.missing', { groups: missing.map((g) => g.name).join(', ') })
          : null

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.stone50 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* The header is see-through (app/_layout.tsx): the photo starts at the top
          with ✕ over it. Without a photo the content keeps the header's space:
          iOS leaves it by itself ("automatic"), Android gets it as padding. */}
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior={product.image ? 'never' : 'automatic'}
        contentContainerStyle={{
          paddingBottom: space.xl,
          paddingTop: !product.image && Platform.OS === 'android' ? insets.top + HEADER : 0,
        }}
      >
        {product.image && (
          <Image
            source={product.image}
            style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.stone100 }}
            contentFit="cover"
            accessibilityIgnoresInvertColors
          />
        )}
        <View style={{ padding: space.lg }}>
          <Text weight="bold" size={24} accessibilityRole="header">
            {product.name}
          </Text>
          {!!product.description && (
            <Text muted style={{ marginTop: space.xs }}>
              {product.description}
            </Text>
          )}
          <Text weight="semibold" size={17} style={{ marginTop: space.sm }}>
            {money(toCents(product.price))}
          </Text>
          {groups.map((group) => (
            <GroupPicker
              key={group.id}
              group={group}
              chosen={choices[group.id] ?? []}
              onChange={(chosen) => setChoices({ ...choices, [group.id]: chosen })}
              isMissing={missing.includes(group)}
              money={money}
            />
          ))}
          {canOrder && (
            <NotesField
              value={notes}
              onChange={setNotes}
              // Keep the box in view above the keyboard once it has opened.
              onFocus={() => setTimeout(() => scroll.current?.scrollToEnd(), 300)}
            />
          )}
        </View>
      </ScrollView>

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.stone200,
          backgroundColor: colors.white,
          paddingHorizontal: space.lg,
          paddingTop: space.md,
          paddingBottom: Math.max(insets.bottom, space.md),
          gap: space.sm,
        }}
      >
        {problem && (
          <Text size={14} accessibilityRole="alert" style={{ color: colors.amber800 }}>
            {problem}
          </Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <QuantityStepper value={quantity} onChange={setQuantity} />
          <Button
            style={{ flex: 1 }}
            title={
              canOrder
                ? t('menu.addToCart', { price: money(price * quantity) })
                : t('menu.storeClosed')
            }
            disabled={!canOrder || problem !== null}
            onPress={add}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

/** The customer's note for this product, e.g. "no ice". */
function NotesField({
  value,
  onChange,
  onFocus,
}: {
  value: string
  onChange: (value: string) => void
  onFocus: () => void
}) {
  const { t } = useTranslation()
  return (
    <View style={{ marginTop: space.xl }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          marginBottom: space.sm,
        }}
      >
        <Text weight="bold" size={17}>
          {t('menu.notes')}
        </Text>
        <View
          style={{
            borderRadius: radius.full,
            paddingHorizontal: space.sm,
            paddingVertical: 2,
            backgroundColor: colors.stone100,
          }}
        >
          <Text size={12} weight="semibold" style={{ color: colors.stone600 }}>
            {t('menu.optional')}
          </Text>
        </View>
      </View>
      <TextInput
        accessibilityLabel={t('menu.notes')}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        maxLength={LINE_NOTES_MAX_LENGTH}
        multiline
        placeholder={t('menu.notesPlaceholder')}
        placeholderTextColor={colors.stone500}
        style={{
          minHeight: 72,
          borderWidth: 1,
          borderColor: colors.stone300,
          borderRadius: radius.md,
          backgroundColor: colors.white,
          paddingHorizontal: space.lg,
          paddingTop: space.md,
          paddingBottom: space.md,
          fontFamily: fonts.regular,
          fontSize: 16,
          color: colors.stone900,
          textAlignVertical: 'top',
        }}
      />
    </View>
  )
}

/** One option group: round marks for "pick one", square ones otherwise. */
function GroupPicker({
  group,
  chosen,
  onChange,
  isMissing,
  money,
  nested,
}: {
  group: GroupLike
  chosen: Choice[]
  onChange: (chosen: Choice[]) => void
  isMissing: boolean
  money: (cents: number) => string
  nested?: boolean
}) {
  const { t } = useTranslation()
  const isRadio = group.max_choices === 1
  const required = group.min_choices > 0
  const rule = choiceRule(group, t)

  return (
    <View
      accessibilityRole={isRadio ? 'radiogroup' : undefined}
      accessibilityLabel={group.name}
      style={{ marginTop: nested ? space.sm : space.xl, marginLeft: nested ? space.xl : 0 }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          marginBottom: space.sm,
        }}
      >
        <Text weight="bold" size={nested ? 15 : 17} style={{ flexShrink: 1 }}>
          {group.name}
        </Text>
        <View
          style={{
            borderRadius: radius.full,
            paddingHorizontal: space.sm,
            paddingVertical: 2,
            backgroundColor: !required
              ? colors.stone100
              : isMissing
                ? colors.amber50
                : colors.brand100,
          }}
        >
          <Text
            size={12}
            weight="semibold"
            style={{
              color: !required ? colors.stone600 : isMissing ? colors.amber800 : colors.brand800,
            }}
          >
            {required ? t('menu.required') : t('menu.optional')}
          </Text>
        </View>
        {!!rule && (
          <Text size={12} muted>
            {rule}
          </Text>
        )}
      </View>

      <View
        style={{
          backgroundColor: colors.white,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.stone200,
        }}
      >
        {group.modifiers.map((option, index) => {
          const choice = chosen.find((c) => c.modifierId === option.id)
          const checked = choice !== undefined
          const full = !isRadio && !checked && chosen.length >= group.max_choices
          const disabled = !option.is_available || full
          const extra = !option.is_available
            ? t('menu.outOfStock')
            : toCents(option.price) > 0
              ? `+${money(toCents(option.price))}`
              : ''
          return (
            <View
              key={option.id}
              style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.stone100 }}
            >
              <Pressable
                accessibilityRole={isRadio ? 'radio' : 'checkbox'}
                accessibilityLabel={extra ? `${option.name}, ${extra}` : option.name}
                accessibilityState={{ checked, disabled }}
                disabled={disabled}
                onPress={() =>
                  // Tapping the chosen "pick one" option again clears an optional group.
                  onChange(
                    isRadio && checked && !required ? [] : toggleOption(chosen, group, option),
                  )
                }
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  padding: space.md,
                  minHeight: 48,
                  opacity: disabled ? 0.5 : 1,
                  backgroundColor: pressed ? colors.brand50 : 'transparent',
                })}
              >
                <Mark round={isRadio} checked={checked} />
                <Text style={{ flex: 1 }}>{option.name}</Text>
                {!!extra && (
                  <Text size={13} muted>
                    {extra}
                  </Text>
                )}
              </Pressable>
              {/* Nested groups appear once their option is chosen (Syrup -> Flavour). */}
              {choice &&
                option.groups?.map((nestedGroup) => (
                  <View
                    key={nestedGroup.id}
                    style={{ paddingBottom: space.md, paddingRight: space.md }}
                  >
                    <GroupPicker
                      group={nestedGroup}
                      nested
                      chosen={choice.children[nestedGroup.id] ?? []}
                      onChange={(nestedChosen) =>
                        onChange(
                          chosen.map((c) =>
                            c === choice
                              ? {
                                  ...c,
                                  children: { ...c.children, [nestedGroup.id]: nestedChosen },
                                }
                              : c,
                          ),
                        )
                      }
                      isMissing={
                        (choice.children[nestedGroup.id] ?? []).length < nestedGroup.min_choices
                      }
                      money={money}
                    />
                  </View>
                ))}
            </View>
          )
        })}
      </View>
    </View>
  )
}

function Mark({ round, checked }: { round: boolean; checked: boolean }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: round ? 11 : 6,
        borderWidth: 2,
        borderColor: checked ? colors.brand700 : colors.stone300,
        backgroundColor: checked && !round ? colors.brand700 : colors.white,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked &&
        (round ? (
          <View
            style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand700 }}
          />
        ) : (
          <Text weight="bold" size={13} style={{ color: colors.white, lineHeight: 16 }}>
            ✓
          </Text>
        ))}
    </View>
  )
}

/** "Choose 1", "Up to 3"... Nothing for optional pick-one groups: the badge says it all. */
function choiceRule(group: GroupLike, t: TFunction): string {
  const { min_choices: min, max_choices: max } = group
  if (min === 1 && max === 1) return t('menu.chooseOne')
  if (min === max) return t('menu.chooseExactly', { count: min })
  if (min === 0) return max === 1 ? '' : t('menu.chooseUpTo', { count: max })
  return t('menu.chooseBetween', { min, max })
}
