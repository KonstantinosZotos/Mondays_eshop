import { useLocalSearchParams } from 'expo-router'

import { AddressForm } from '../../features/account/AddressForm'

/** /address/new adds one; /address/<id> changes a saved one. */
export default function AddressRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <AddressForm id={id} />
}
