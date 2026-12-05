/**
 * Scrolling and scroll-driven animation, shared by all pages:
 * - Lenis smooths the scrolling (it glides instead of jumping per wheel step).
 * - GSAP ScrollTrigger runs animations as sections enter the screen, and sets
 *   the page colours (body[data-theme]) from the section in the middle.
 *
 * Nothing here runs with "reduce motion" on: the page then scrolls normally
 * and everything is simply in place.
 */
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

let lenis: Lenis | null = null

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The smooth scroller, if running (for scroll speed, and pausing under the menu). */
export const getLenis = () => lenis

/** Starts smooth scrolling for the whole site. Returns a function that stops it. */
export function startSmoothScroll(): () => void {
  gsap.registerPlugin(ScrollTrigger)
  if (prefersReducedMotion()) return () => {}
  lenis = new Lenis({ lerp: 0.1 })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time: number) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return () => {
    gsap.ticker.remove(tick)
    lenis?.destroy()
    lenis = null
  }
}

/** Scrolls to the top, or to an element, smoothly when possible. */
export function scrollToTarget(target: string | number) {
  if (lenis) lenis.scrollTo(target, { duration: 1.4 })
  else if (typeof target === 'number') window.scrollTo({ top: target })
  else document.querySelector(target)?.scrollIntoView()
}

/**
 * The section in the middle of the screen sets the page colours. Call this
 * after a page's other ScrollTriggers: ScrollTrigger measures in creation
 * order, and pinned sections add scroll length to everything below them.
 */
export function sectionThemes(scope: Element) {
  // the page's sections, and the footer (outside <main>, on every page)
  const sections = [
    ...scope.querySelectorAll<HTMLElement>('[data-theme]'),
    ...document.querySelectorAll<HTMLElement>('footer[data-theme]'),
  ]
  for (const section of sections) {
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: (self) => {
        if (self.isActive) document.body.dataset.theme = section.dataset.theme
      },
    })
  }
}

/**
 * Runs a page's scroll animations inside a GSAP "context", so leaving the page
 * undoes all of them (and resets the colours). Returns the clean-up function.
 */
export function scrollScene(
  scope: HTMLElement,
  setup: (reduceMotion: boolean) => void | (() => void),
): () => void {
  gsap.registerPlugin(ScrollTrigger)
  const reduceMotion = prefersReducedMotion()
  let extraCleanUp: void | (() => void)
  const context = gsap.context(() => {
    extraCleanUp = setup(reduceMotion)
    sectionThemes(scope)
  }, scope)
  // photos that load late change the page height: measure again
  const refresh = () => ScrollTrigger.refresh()
  window.addEventListener('load', refresh)
  return () => {
    window.removeEventListener('load', refresh)
    extraCleanUp?.()
    context.revert()
    document.body.dataset.theme = 'cream'
  }
}

export { gsap, ScrollTrigger }
