/**
 * A drawn arrow: the ↗ character shows as a blue emoji on iPhones, so it is an
 * SVG that takes the text colour and size instead.
 */
export function ArrowUpRight() {
  return (
    <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 18 18 6M8 6h10v10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
