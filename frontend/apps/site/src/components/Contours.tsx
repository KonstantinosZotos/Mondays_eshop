import { contourSvg } from '../effects/contours'

// Made once when the code loads: the same lines on every page.
const svg = contourSvg()

/** The faint contour lines behind every page (they take the section's colour). */
export function Contours() {
  return <div className="contours" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}
