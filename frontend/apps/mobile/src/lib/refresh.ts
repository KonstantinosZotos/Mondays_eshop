/**
 * Keeping what's on screen fresh. A tab stays mounted once opened, so without
 * these it would show what it loaded the first time (e.g. the stamps before an
 * order was completed) until the app restarted.
 */
import { focusManager } from '@tanstack/react-query'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { AppState } from 'react-native'

/**
 * React Query reloads stale data when the "window" gets focus; in an app that
 * is the app coming back from the background. Call once at start-up.
 */
export function setUpAppFocus(): void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (state) =>
      handleFocus(state === 'active'),
    )
    return () => subscription.remove()
  })
}

/** Reloads every time the screen comes back into view (not the first time: it loads anyway). */
export function useRefreshOnFocus(refetch: () => unknown, enabled = true): void {
  const first = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false
        return
      }
      if (enabled) void refetch()
    }, [refetch, enabled]),
  )
}

/**
 * Pull to refresh: the spinner shows only while a pull's reloads run, not
 * during the reloads that happen by themselves (every minute, on focus).
 */
export function usePullRefresh(...refetches: (() => Promise<unknown>)[]): {
  refreshing: boolean
  onRefresh: () => void
} {
  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = () => {
    setRefreshing(true)
    void Promise.allSettled(refetches.map((refetch) => refetch())).finally(() =>
      setRefreshing(false),
    )
  }
  return { refreshing, onRefresh }
}
