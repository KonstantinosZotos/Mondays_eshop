/**
 * Scroll animations shared by the pages (besides home, see homeMotion.ts):
 * big headings rise into place, and stamp cards are stamped in.
 */
import { gsap, ScrollTrigger } from './motion'

export function pageMotion(root: HTMLElement, reduceMotion: boolean) {
  const stamps = [...root.querySelectorAll<HTMLElement>('[data-stamp]')]
  if (reduceMotion) {
    stamps.slice(0, Math.ceil(stamps.length * 0.6)).forEach((stamp) => stamp.classList.add('on'))
    return
  }
  for (const heading of root.querySelectorAll<HTMLElement>('[data-rise]')) {
    gsap.from(heading, {
      yPercent: 30,
      opacity: 0,
      duration: 1.1,
      ease: 'expo.out',
      scrollTrigger: { trigger: heading, start: 'top 90%' },
    })
  }
  if (stamps.length) {
    ScrollTrigger.create({
      trigger: stamps[0].parentElement,
      start: 'top 80%',
      end: 'bottom 40%',
      onUpdate: (self) =>
        stamps.forEach((stamp, i) =>
          stamp.classList.toggle('on', self.progress > (i + 0.5) / stamps.length),
        ),
    })
  }
}
