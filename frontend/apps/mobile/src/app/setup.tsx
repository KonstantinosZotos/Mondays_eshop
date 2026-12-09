/** Changing delivery / pickup or the store (slides up over the menu). */
import { router } from 'expo-router'
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native'

import { SetupPanel } from '../features/stores/SetupPanel'
import { space } from '../theme'

export default function SetupScreen() {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg }}
      >
        <SetupPanel onChosen={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
