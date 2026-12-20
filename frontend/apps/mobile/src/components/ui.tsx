/**
 * The app's building blocks, so every screen looks the same: text in Manrope,
 * buttons, form fields (with label, hint and error, and the eye on password
 * fields), and the loading / error states.
 */
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  Text as RNText,
  type TextProps,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native'
import { SymbolView } from 'expo-symbols'

import { colors, fonts, radius, space } from '../theme'

type Weight = keyof typeof fonts

export function Text({
  weight = 'regular',
  muted,
  size = 16,
  style,
  ...props
}: TextProps & { weight?: Weight; muted?: boolean; size?: number }) {
  return (
    <RNText
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          color: muted ? colors.stone600 : colors.stone900,
        },
        style,
      ]}
      {...props}
    />
  )
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text weight="bold" size={26} accessibilityRole="header" style={{ marginBottom: space.lg }}>
      {children}
    </Text>
  )
}

export function Button({
  title,
  pending,
  variant = 'primary',
  disabled,
  style,
  ...props
}: PressableProps & {
  title: string
  pending?: boolean
  variant?: 'primary' | 'secondary' | 'link'
  style?: ViewStyle
}) {
  const off = disabled || pending
  const look = {
    primary: { backgroundColor: colors.brand700, color: colors.white },
    secondary: { backgroundColor: colors.white, color: colors.stone900 },
    link: { backgroundColor: 'transparent', color: colors.brand700 },
  }[variant]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!pending }}
      disabled={off}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space.xl,
          backgroundColor: look.backgroundColor,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: colors.stone300,
          opacity: off ? 0.6 : pressed ? 0.85 : 1,
        },
        style,
      ]}
      {...props}
    >
      {pending ? (
        <ActivityIndicator color={look.color} />
      ) : (
        <Text
          weight="semibold"
          style={{
            color: look.color,
            textAlign: 'center',
            textDecorationLine: variant === 'link' ? 'underline' : 'none',
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  )
}

export function TextField({
  label,
  hint,
  error,
  secureTextEntry,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const isPassword = !!secureTextEntry
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text weight="semibold" size={14} style={{ marginBottom: space.xs }}>
        {label}
      </Text>
      <View style={{ justifyContent: 'center' }}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.stone500}
          secureTextEntry={isPassword && !shown}
          style={{
            minHeight: 50,
            borderWidth: 1,
            borderColor: error ? colors.red700 : colors.stone300,
            borderRadius: radius.md,
            backgroundColor: colors.white,
            paddingHorizontal: space.lg,
            paddingRight: isPassword ? 52 : space.lg,
            fontFamily: fonts.regular,
            fontSize: 16,
            color: colors.stone900,
          }}
          {...input}
        />
        {isPassword && (
          // The eye shows what was typed; pressing it again hides it.
          <Pressable
            onPress={() => setShown(!shown)}
            accessibilityRole="button"
            accessibilityLabel={t(shown ? 'account.hidePassword' : 'account.showPassword')}
            hitSlop={8}
            style={{
              position: 'absolute',
              right: 0,
              width: 52,
              height: 50,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SymbolView
              name={{
                ios: shown ? 'eye.slash' : 'eye',
                android: shown ? 'visibility_off' : 'visibility',
              }}
              tintColor={colors.stone500}
              size={22}
            />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text size={14} style={{ color: colors.red700, marginTop: space.xs }}>
          {error}
        </Text>
      ) : hint ? (
        <Text size={14} muted style={{ marginTop: space.xs }}>
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

/** Errors about the whole form (not about one field). */
export function FormErrors({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null
  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: colors.red50,
        borderRadius: radius.md,
        padding: space.md,
        marginBottom: space.lg,
      }}
    >
      {messages.map((message) => (
        <Text key={message} size={14} style={{ color: colors.red700 }}>
          {message}
        </Text>
      ))}
    </View>
  )
}

/** A message box: green for good news, red when something stops the order (store closed). */
export function Notice({
  children,
  tone = 'success',
}: {
  children: ReactNode
  tone?: 'success' | 'danger'
}) {
  const danger = tone === 'danger'
  return (
    <View
      accessible={danger}
      accessibilityRole={danger ? 'alert' : undefined}
      style={{
        backgroundColor: danger ? colors.red50 : colors.brand50,
        borderRadius: radius.md,
        borderWidth: danger ? 1 : 0,
        borderColor: colors.red200,
        padding: space.md,
        marginBottom: space.lg,
      }}
    >
      <Text
        size={14}
        weight={danger ? 'semibold' : undefined}
        style={{ color: danger ? colors.red700 : colors.brand800 }}
      >
        {children}
      </Text>
    </View>
  )
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
      <ActivityIndicator size="large" color={colors.brand700} />
    </View>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: space.xl,
        gap: space.lg,
      }}
    >
      <Text style={{ textAlign: 'center' }}>{t('app.error')}</Text>
      <Button title={t('app.retry')} variant="secondary" onPress={onRetry} />
    </View>
  )
}
