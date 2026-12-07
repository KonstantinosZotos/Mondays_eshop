import type { PortalOrder } from '@mondays/api'
import { useEffect, useRef, useState } from 'react'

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

/**
 * Calls onArrive once for each order accepted automatically that shows up
 * on the board: it never rang as "new", so the portal rings and prints it
 * now. Orders already on the board when the page opens don't count.
 */
export function useAutoAcceptedArrivals(
  orders: PortalOrder[] | undefined,
  onArrive: (order: PortalOrder) => void,
): void {
  const handled = useRef<Set<string> | null>(null)
  const callback = useRef(onArrive)
  useEffect(() => {
    callback.current = onArrive
  })
  useEffect(() => {
    if (!orders) return
    const automatic = orders.filter((order) => order.auto_accepted)
    if (handled.current === null) {
      handled.current = new Set(automatic.map((order) => order.public_id))
      return
    }
    for (const order of automatic) {
      if (handled.current.has(order.public_id)) continue
      handled.current.add(order.public_id)
      callback.current(order)
    }
  }, [orders])
}
