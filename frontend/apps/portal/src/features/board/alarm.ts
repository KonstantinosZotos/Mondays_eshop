/**
 * The new-order alarm, made with the Web Audio API (no sound file needed).
 *
 * Browsers only allow sound after the user has tapped or clicked the page, and
 * forget it whenever the page loads again. They can also suspend it later
 * (computer asleep, headphones plugged in). useSoundReady() copes with all of
 * this: it tries to start without a tap, switches sound back on at any tap
 * anywhere, and reports when it is off, so "Enable sound" shows again.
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
import { useEffect, useState } from 'react'

let context: AudioContext | null = null
let output: AudioNode | null = null

/**
 * The sound pipeline, made once. A browser that wants a tap first keeps it
 * "suspended" (silent) until then. Null where there's no Web Audio (tests).
 */
function audioContext(): AudioContext | null {
  if (context) return context
  if (typeof AudioContext === 'undefined') return null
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
  return context
}

/** Asks the browser to switch sound on: works during a tap, or if it allows sound anyway. */
export function unlockSound(): void {
  const audio = audioContext()
  if (audio && audio.state !== 'running') audio.resume().catch(() => {})
}

export function soundUnlocked(): boolean {
  return context?.state === 'running'
}

/**
 * Whether the alarm can be heard right now, kept up to date:
 * - on load it tries to start without a tap (some browsers and set-ups allow it),
 * - any tap or key press anywhere on the page switches it on again,
 * - it turns false when the browser suspends sound, so the warning shows again.
 */
export function useSoundReady(): boolean {
  const [ready, setReady] = useState(soundUnlocked)

  useEffect(() => {
    const audio = audioContext()
    if (!audio) return
    const update = () => setReady(audio.state === 'running')
    audio.addEventListener('statechange', update)
    // Capture phase: runs for every tap, before any button handles it.
    document.addEventListener('pointerdown', unlockSound, true)
    document.addEventListener('keydown', unlockSound, true)
    unlockSound()
    update()
    return () => {
      audio.removeEventListener('statechange', update)
      document.removeEventListener('pointerdown', unlockSound, true)
      document.removeEventListener('keydown', unlockSound, true)
    }
  }, [])

  return ready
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
