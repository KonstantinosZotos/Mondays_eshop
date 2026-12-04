/**
 * The new-order alarm, made with the Web Audio API (no sound file needed).
 *
 * Browsers only allow sound after the user has interacted with the page, so
 * staff press "Enable sound" once; until then unlockSound() hasn't run.
 *
 * To cut through a noisy café the ring is:
 * - a bright 3-note bell played twice, each note mixing a harsh square wave
 *   with a pure tone an octave up (sounds like a shop bell, not a soft beep),
 * - sent through a compressor and boosted: the compressor evens out the
 *   peaks, so the whole ring can be much louder without crackling,
 * - repeated every 3 seconds, and every 1.5 seconds after a minute unanswered.
 * A browser can never play louder than the computer's own volume, hence the
 * "test sound" button.
 */
import { useEffect } from 'react'

let context: AudioContext | null = null
let output: AudioNode | null = null

export function unlockSound(): void {
  if (!context) {
    context = new AudioContext()
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -20
    compressor.ratio.value = 12
    compressor.attack.value = 0.002
    compressor.release.value = 0.2
    const boost = context.createGain()
    boost.gain.value = 2.5
    compressor.connect(boost).connect(context.destination)
    output = compressor
  }
  void context.resume()
}

export function soundUnlocked(): boolean {
  return context !== null && context.state === 'running'
}

const NOTES = [1046.5, 1318.5, 1568] // C6, E6, G6
const NOTE_GAP = 0.13 // seconds between notes
const RING_GAP = 0.55 // seconds between the two rings

/** One alarm ring: the 3-note bell, twice. */
export function playChime(): void {
  if (!context || !output) return
  const start = context.currentTime
  for (const ring of [0, 1]) {
    NOTES.forEach((frequency, index) => {
      const at = start + ring * RING_GAP + index * NOTE_GAP
      bellNote(frequency, at)
    })
  }
}

function bellNote(frequency: number, at: number): void {
  if (!context || !output) return
  const gain = context.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.9, at + 0.01) // sharp attack
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.35) // ringing decay
  gain.connect(output)

  for (const [type, multiple, level] of [
    ['square', 1, 0.35],
    ['sine', 2, 0.65],
  ] as const) {
    const oscillator = context.createOscillator()
    const mix = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency * multiple
    mix.gain.value = level
    oscillator.connect(mix).connect(gain)
    oscillator.start(at)
    oscillator.stop(at + 0.37)
  }
}

export const RING_EVERY_MS = 3_000
export const URGENT_AFTER_MS = 60_000
export const URGENT_RING_EVERY_MS = 1_500

/**
 * Rings while `ringing` is true (new orders waiting): straight away, then
 * every 3 seconds, and every 1.5 seconds once it has rung for a minute.
 */
export function useAlarm(ringing: boolean, enabled: boolean, play: () => void = playChime): void {
  useEffect(() => {
    if (!ringing || !enabled) return
    const startedAt = Date.now()
    let timer: ReturnType<typeof setTimeout>
    const ring = () => {
      play()
      const urgent = Date.now() - startedAt >= URGENT_AFTER_MS
      timer = setTimeout(ring, urgent ? URGENT_RING_EVERY_MS : RING_EVERY_MS)
    }
    ring()
    return () => clearTimeout(timer)
  }, [ringing, enabled, play])
}
