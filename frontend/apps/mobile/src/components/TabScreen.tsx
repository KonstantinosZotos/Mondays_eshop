/** A tab's page: safe from the notch, scrolls, with its title at the top. */
import type { ReactNode } from 'react'
import { ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { colors, space } from '../theme'
import { Title } from './ui'

export function TabScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.stone50 }}>
      {/* "automatic": scrolls the content clear of the floating iOS tab bar. */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: space.lg }}
      >
        <Title>{title}</Title>
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}
