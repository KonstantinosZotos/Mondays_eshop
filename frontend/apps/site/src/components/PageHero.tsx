import type { ReactNode } from 'react'

import { Rich } from './Rich'

/**
 * The top of every page except home: a small label, a big title (two lines,
 * the second usually *accented*) and an introduction.
 */
export function PageHero({
  label,
  title,
  intro,
  theme = 'cream',
  children,
}: {
  label: string
  title: [string, string?]
  intro?: string
  theme?: string
  children?: ReactNode
}) {
  return (
    <section className="page-hero" data-theme={theme}>
      <p className="label">{label}</p>
      <h1 data-rise>
        <Rich text={title[0]} />
        {title[1] && (
          <>
            <br />
            <Rich text={title[1]} />
          </>
        )}
      </h1>
      {intro && <p className="page-intro">{intro}</p>}
      {children}
    </section>
  )
}
