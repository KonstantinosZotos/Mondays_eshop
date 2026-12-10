/** The order just placed, still in the cart's sheet (the Orders tab opens its own). */
import { useLocalSearchParams } from 'expo-router'

import { OrderScreen } from '../../../features/orders/OrderScreen'

export default function PlacedOrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <OrderScreen publicId={id} justPlaced />
}
