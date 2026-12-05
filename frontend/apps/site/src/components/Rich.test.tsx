import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { splitMarked } from '../lib/marked'
import { Rich } from './Rich'

describe('Rich', () => {
  it('turns *word* into the serif accent and _word_ into the hand-lettered font', () => {
    expect(splitMarked("IT'S A _HAPPY_ START ✦ *ΝΟΗΜΑ*")).toEqual([
      { text: "IT'S A ", style: null },
      { text: 'HAPPY', style: 'hand' },
      { text: ' START ✦ ', style: null },
      { text: 'ΝΟΗΜΑ', style: 'accent' },
    ])
    const { container } = render(<Rich text="ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ *ΝΟΗΜΑ*" />)
    expect(container.innerHTML).toBe('ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ <em>ΝΟΗΜΑ</em>')
  })

  it('can wrap each word, for the manifesto that lights up word by word', () => {
    const { container } = render(<Rich text="ΕΝΑ *ΕΥΧΑΡΙΣΤΟ* ΞΕΚΙΝΗΜΑ" words />)
    expect([...container.querySelectorAll('.word')].map((word) => word.innerHTML)).toEqual([
      'ΕΝΑ',
      '<em>ΕΥΧΑΡΙΣΤΟ</em>',
      'ΞΕΚΙΝΗΜΑ',
    ])
  })
})
