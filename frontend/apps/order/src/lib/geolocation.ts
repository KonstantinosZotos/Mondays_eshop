/** The device's location, after the browser asks the customer for permission. */
export interface Coordinates {
  latitude: number
  longitude: number
}

export function isGeolocationAvailable(): boolean {
  return 'geolocation' in navigator
}

export function currentPosition(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  })
}
