import { act, fireEvent, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * A stand-in for the browser's AudioContext. `allowed` plays the browser's
 * rule: resume() only works during a tap, or where sound is allowed anyway.
 */
class FakeAudioContext extends EventTarget {
  static allowed = false
  static last: FakeAudioContext | null = null
  state: AudioContextState = 'suspended'
  currentTime = 0
  destination = {}

  constructor() {
    super()
    FakeAudioContext.last = this
  }
  createDynamicsCompressor() {
    const value = () => ({ value: 0 })
    return { threshold: value(), ratio: value(), attack: value(), release: value(), connect }
  }
  createGain() {
    return { gain: { value: 0 }, connect }
  }
  async resume() {
    if (FakeAudioContext.allowed) this.setState('running')
  }
  setState(state: AudioContextState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}
const connect = <T>(node: T) => node

/** A fresh copy of alarm.ts, so each test starts with no sound set up. */
async function loadAlarm() {
  vi.resetModules()
  return import('./alarm')
}

describe('sound', () => {
  beforeEach(() => {
    FakeAudioContext.allowed = false
    vi.stubGlobal('AudioContext', FakeAudioContext)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is off until the first tap anywhere on the page', async () => {
    const { useSoundReady } = await loadAlarm()
    const { result } = renderHook(() => useSoundReady())
    expect(result.current).toBe(false)

    FakeAudioContext.allowed = true // the browser allows it during a tap...
    fireEvent.pointerDown(document.body) // ...e.g. accepting an order

    await waitFor(() => expect(result.current).toBe(true))
  })

  it('needs no tap where the browser allows sound anyway', async () => {
    FakeAudioContext.allowed = true
    const { useSoundReady } = await loadAlarm()

    const { result } = renderHook(() => useSoundReady())

    await waitFor(() => expect(result.current).toBe(true))
  })

  it('reports it when the browser switches sound off, and the next tap fixes it', async () => {
    FakeAudioContext.allowed = true
    const { useSoundReady } = await loadAlarm()
    const { result } = renderHook(() => useSoundReady())
    await waitFor(() => expect(result.current).toBe(true))

    act(() => FakeAudioContext.last!.setState('suspended')) // e.g. the computer slept
    expect(result.current).toBe(false) // so "Enable sound" shows again

    fireEvent.keyDown(document.body, { key: 'a' })
    await waitFor(() => expect(result.current).toBe(true))
  })
})
