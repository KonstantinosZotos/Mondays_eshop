import { useEffect, useState } from 'react'

/** The current time, updated every second, corrected by the server clock offset. */
export function useNow(clockOffset = 0): number {
  const [now, setNow] = useState(() => Date.now() + clockOffset)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + clockOffset), 1000)
    return () => clearInterval(timer)
  }, [clockOffset])
  return now
}

/** A setting remembered on this device (sound, auto-print). */
export function useDeviceSetting(
  key: string,
  initial: boolean,
): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    const saved = localStorage.getItem(`portal.${key}`)
    return saved === null ? initial : saved === 'true'
  })
  const update = (next: boolean) => {
    localStorage.setItem(`portal.${key}`, String(next))
    setValue(next)
  }
  return [value, update]
}

/** Keeps the tablet's screen on while the board is open (where the browser supports it). */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const request = () => {
      if (document.visibilityState === 'visible') {
        navigator.wakeLock
          .request('screen')
          .then((l) => (lock = l))
          .catch(() => {})
      }
    }
    request()
    document.addEventListener('visibilitychange', request) // the lock ends when the tab is hidden
    return () => {
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}
