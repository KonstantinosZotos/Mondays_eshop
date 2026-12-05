/**
 * The home page's scroll animations (see the preview approved on 2026-12-05):
 * marquees, the hand-lettered scribble, the manifesto lighting up word by
 * word, the collage moving at different speeds, the favourites scrolling
 * sideways while the section stays put, the stamp card, the big headings.
 */
import { getLenis, gsap, ScrollTrigger } from './motion'

export function homeMotion(root: HTMLElement, reduceMotion: boolean): (() => void) | undefined {
  const all = <T extends Element = HTMLElement>(selector: string) => [
    ...root.querySelectorAll<T>(selector),
  ]
  const stamps = all('[data-stamp]')

  if (reduceMotion) {
    // everything in its final place, the card shown with a few stamps
    stamps.slice(0, Math.ceil(stamps.length * 0.6)).forEach((stamp) => stamp.classList.add('on'))
    return undefined
  }

  // Marquees: always moving, faster while you scroll.
  for (const marquee of all('.marquee')) {
    const track = marquee.querySelector<HTMLElement>('.marquee-track')!
    const leftward = marquee.dataset.direction === '-1'
    const tween = gsap.fromTo(
      track,
      { xPercent: leftward ? 0 : -50 },
      { xPercent: leftward ? -50 : 0, duration: 28, ease: 'none', repeat: -1 },
    )
    const speedUp = () => {
      const speed = 1 + Math.min(Math.abs(getLenis()?.velocity ?? 0) * 0.12, 4)
      tween.timeScale(gsap.utils.interpolate(tween.timeScale(), speed, 0.1))
    }
    gsap.ticker.add(speedUp)
    // removed with the page (gsap.context doesn't track ticker functions)
    ScrollTrigger.create({ trigger: marquee, onKill: () => gsap.ticker.remove(speedUp) })
  }

  // "happy start!" is written in, left to right; the photo zooms out a little.
  gsap.to('.scribble', {
    clipPath: 'inset(0 0% 0 0)',
    ease: 'none',
    scrollTrigger: { trigger: '.pour', start: 'top 70%', end: 'center 40%', scrub: 0.6 },
  })
  gsap.from('.pour img', {
    scale: 1.25,
    ease: 'none',
    scrollTrigger: { trigger: '.pour', start: 'top bottom', end: 'bottom top', scrub: true },
  })

  // Manifesto: words light up one by one.
  gsap.to('.manifesto-text .word', {
    opacity: 1,
    stagger: 0.1,
    ease: 'none',
    scrollTrigger: { trigger: '.manifesto-text', start: 'top 80%', end: 'bottom 45%', scrub: true },
  })

  // Large screens: the collage moves at different speeds, and the favourites
  // scroll sideways. (Phones: a simple grid and a swipeable row.)
  const largeScreens = gsap.matchMedia()
  largeScreens.add('(min-width: 861px)', () => {
    for (const figure of all('.collage figure')) {
      gsap.to(figure, {
        y: () => -Number(figure.dataset.speed) * 260,
        ease: 'none',
        scrollTrigger: { trigger: '.collage', start: 'top bottom', end: 'bottom top', scrub: true },
      })
    }
    const track = root.querySelector<HTMLElement>('.fav-track')
    if (track) {
      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth)
      gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: '.favourites',
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      })
    }
  })

  // Stamp card: stamped in as you scroll.
  ScrollTrigger.create({
    trigger: '.stamps',
    start: 'top 80%',
    end: 'bottom 40%',
    onUpdate: (self) =>
      stamps.forEach((stamp, i) =>
        stamp.classList.toggle('on', self.progress > (i + 0.5) / stamps.length),
      ),
  })

  // Big headings rise into place.
  for (const heading of all('[data-rise]')) {
    gsap.from(heading, {
      yPercent: 30,
      opacity: 0,
      duration: 1.1,
      ease: 'expo.out',
      scrollTrigger: { trigger: heading, start: 'top 85%' },
    })
  }

  // The hero title drifts up and fades as you scroll away (so it never ends
  // up over the logo and buttons).
  gsap.to('.hero-title', {
    yPercent: -40,
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  })

  return () => largeScreens.revert()
}
