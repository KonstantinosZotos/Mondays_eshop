/**
 * The frame of the account screens: scrolls, and stays above the keyboard.
 * contentInsetAdjustmentBehavior="automatic" starts the content below the
 * title bar, which is see-through on iOS 26 (otherwise the first field hides
 * under it).
 */
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native'

import { space } from '../../theme'

export function Form({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: space.lg }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
