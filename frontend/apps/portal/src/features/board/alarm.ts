/**
 * The new-order chime, made with the Web Audio API (no sound file needed).
 *
 * Browsers only allow sound after the user has interacted with the page, so
 * staff press "Enable sound" once; until then unlockSound() hasn't run.
 */
import { useEffect } from 'react'

let context: AudioContext | null = null

export function unlockSound(): void {
  context ??= new AudioContext()
  void context.resume()
}

export function soundUnlocked(): boolean {
  return context !== null && context.state === 'running'
}

/** Two short rising tones. */
export function playChime(): void {
  if (!context) return
  const start = context.currentTime
  for (const [offset, frequency] of [
    [0, 880],
    [0.18, 1320],
  ] as const) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(0.4, start + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.3)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start + offset)
    oscillator.stop(start + offset + 0.32)
  }
}

/** Rings every few seconds while `ringing` is true (new orders waiting). */
export function useAlarm(ringing: boolean, enabled: boolean, play: () => void = playChime): void {
  useEffect(() => {
    if (!ringing || !enabled) return
    play()
    const timer = setInterval(play, 4_000)
    return () => clearInterval(timer)
  }, [ringing, enabled, play])
}
