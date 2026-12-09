import { useLocalSearchParams } from 'expo-router'

import { ProductScreen } from '../../features/menu/ProductScreen'

export default function ProductRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <ProductScreen productId={Number(id)} />
}
