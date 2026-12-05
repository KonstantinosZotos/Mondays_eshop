import { Fragment } from 'react'

import { type Part, splitMarked } from '../lib/marked'

/**
 * Text with two markers for single words, so wording stays in the content
 * files: *word* becomes the green italic serif, _word_ is hand-lettered in
 * LORE. "ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ *ΝΟΗΜΑ*" -> ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ <em>ΝΟΗΜΑ</em>
 *
 * words: wrap every word in <span class="word"> (the manifesto lights them
 * up one by one).
 */
export function Rich({ text, words = false }: { text: string; words?: boolean }) {
  const parts = splitMarked(text)
  if (!words) return <>{parts.map(render)}</>
  return (
    <>
      {parts
        .flatMap((part) =>
          part.style
            ? [part]
            : part.text
                .split(/(\s+)/)
                .filter(Boolean) // no empty pieces at the edges
                .map((text) => ({ text, style: null })),
        )
        .map((part, i) =>
          /^\s+$/.test(part.text) ? (
            <Fragment key={i}>{part.text}</Fragment>
          ) : (
            <span key={i} className="word">
              {render(part, i)}
            </span>
          ),
        )}
    </>
  )
}

function render(part: Part, key: number) {
  if (part.style === 'accent') return <em key={key}>{part.text}</em>
  if (part.style === 'hand')
    return (
      <span key={key} className="hand">
        {part.text}
      </span>
    )
  return <Fragment key={key}>{part.text}</Fragment>
}
