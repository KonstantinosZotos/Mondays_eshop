import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import { describeNextOpening } from './opening'

// Monday 7 December 2026, 22:00 in Athens (20:00 UTC).
const MONDAY_NIGHT = new Date('2026-12-07T20:00:00Z')
const t = i18n.getFixedT('en')

describe('describeNextOpening', () => {
  it('says "today" for later today', () => {
    expect(describeNextOpening('2026-12-07T23:00:00+02:00', t, 'en', MONDAY_NIGHT)).toBe(
      'Opens today at 23:00',
    )
  })

  it('says "tomorrow"', () => {
    expect(describeNextOpening('2026-12-08T07:00:00+02:00', t, 'en', MONDAY_NIGHT)).toBe(
      'Opens tomorrow at 07:00',
    )
  })

  it('names the day further ahead', () => {
    expect(describeNextOpening('2026-12-10T07:00:00+02:00', t, 'en', MONDAY_NIGHT)).toBe(
      'Opens on Thursday at 07:00',
    )
  })
})
