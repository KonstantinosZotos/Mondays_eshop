/**
 * The phone's approximate location, after it asks the customer once. Used to
 * sort the stores by distance; nothing is stored or sent anywhere else.
 */
import * as Location from 'expo-location'

export interface Coordinates {
  latitude: number
  longitude: number
}

/** A location the phone found in the last 10 minutes is close enough. */
const RECENT_MS = 10 * 60 * 1000
/** Some phones never answer (weak signal, location settings off): give up. */
const TIMEOUT_MS = 15 * 1000

export async function currentPosition(): Promise<Coordinates> {
  const permission = await Location.requestForegroundPermissionsAsync()
  if (!permission.granted) throw new Error('Location permission denied.')
  const recent = await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS }).catch(() => null)
  const position =
    recent ??
    (await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      TIMEOUT_MS,
    ))
  return { latitude: position.coords.latitude, longitude: position.coords.longitude }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Location timed out.')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}
