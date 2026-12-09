/** Choosing another store (slides up over the menu). */
import { router } from 'expo-router'
import { ScrollView } from 'react-native'

import { useStoreChoice } from '../features/stores/StoreChoice'
import { StoreList } from '../features/stores/StoreList'
import { space } from '../theme'

export default function StoresScreen() {
  const { slug, choose } = useStoreChoice()
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: space.lg }}
    >
      <StoreList
        chosen={slug}
        onPick={(picked) => {
          choose(picked)
          router.back()
        }}
      />
    </ScrollView>
  )
}
