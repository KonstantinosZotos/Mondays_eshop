import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAlarm } from './alarm'

describe('new-order alarm', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('rings straight away and then every 4 seconds while orders wait', () => {
    const play = vi.fn()
    const { rerender } = renderHook(({ ringing }) => useAlarm(ringing, true, play), {
      initialProps: { ringing: true },
    })
    expect(play).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(8_000)
    expect(play).toHaveBeenCalledTimes(3)

    rerender({ ringing: false }) // the order was answered
    vi.advanceTimersByTime(8_000)
    expect(play).toHaveBeenCalledTimes(3)
  })

  it('stays silent until sound is enabled', () => {
    const play = vi.fn()
    renderHook(() => useAlarm(true, false, play))
    vi.advanceTimersByTime(10_000)
    expect(play).not.toHaveBeenCalled()
  })
})
