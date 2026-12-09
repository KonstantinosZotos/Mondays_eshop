/**
 * The phone's approximate location, after it asks the customer once. Used to
 * sort the stores by distance; nothing is stored or sent anywhere else.
 */
import * as Location from 'expo-location'

export interface Coordinates {
  latitude: number
  longitude: number
}

export async function currentPosition(): Promise<Coordinates> {
  const permission = await Location.requestForegroundPermissionsAsync()
  if (!permission.granted) throw new Error('Location permission denied.')
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
  return { latitude: position.coords.latitude, longitude: position.coords.longitude }
}
