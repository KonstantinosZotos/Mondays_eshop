import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAlarm } from './alarm'

describe('new-order alarm', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('rings straight away and then every 3 seconds while orders wait', () => {
    const play = vi.fn()
    const { rerender } = renderHook(({ ringing }) => useAlarm(ringing, true, play), {
      initialProps: { ringing: true },
    })
    expect(play).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(6_000)
    expect(play).toHaveBeenCalledTimes(3)

    rerender({ ringing: false }) // the order was answered
    vi.advanceTimersByTime(6_000)
    expect(play).toHaveBeenCalledTimes(3)
  })

  it('rings twice as often after a minute unanswered', () => {
    const play = vi.fn()
    renderHook(() => useAlarm(true, true, play))

    vi.advanceTimersByTime(60_000) // rings at 0, 3, 6 … 60 s
    expect(play).toHaveBeenCalledTimes(21)

    vi.advanceTimersByTime(6_000) // then every 1.5 s
    expect(play).toHaveBeenCalledTimes(25)
  })

  it('stays silent until sound is enabled', () => {
    const play = vi.fn()
    renderHook(() => useAlarm(true, false, play))
    vi.advanceTimersByTime(10_000)
    expect(play).not.toHaveBeenCalled()
  })
})
