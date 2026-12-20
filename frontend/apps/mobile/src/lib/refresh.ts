/**
 * Keeping what's on screen fresh. A tab stays mounted once opened, so without
 * these it would show what it loaded the first time (e.g. the stamps before an
 * order was completed) until the app restarted.
 */
import { focusManager } from '@tanstack/react-query'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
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
