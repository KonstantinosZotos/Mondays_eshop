import { type RefObject, useEffect } from 'react'

import { scrollScene } from '../effects/motion'
import { pageMotion } from '../effects/pageMotion'

/** A page's scroll animations and colour themes, undone when leaving it. */
export function usePageMotion(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current
    if (!element) return undefined
    return scrollScene(element, (reduce) => pageMotion(element, reduce))
  }, [root])
}
