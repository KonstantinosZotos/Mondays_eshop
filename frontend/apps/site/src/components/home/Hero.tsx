import { useEffect, useRef, useState } from 'react'

import cupPhoto from '../../assets/images/cup-reveal.jpg'
import shopPhoto from '../../assets/images/storefront-hero.jpg'
import { home } from '../../content/home'
import { useLang } from '../../lib/useLang'
import { Rich } from '../Rich'

/**
 * The shop photo with the big title. The WebGL effect (coffeeReveal.ts) is
 * loaded after the page shows: three.js is large, and the photo is already
 * there underneath, so nobody waits for it.
 */
export function Hero() {
  const { lang } = useLang()
  const t = home[lang].hero
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let stop: (() => void) | null = null
    let cancelled = false
    void import('../../effects/coffeeReveal').then(({ startCoffeeReveal }) => {
      if (cancelled || !canvas.current) return
      stop = startCoffeeReveal(canvas.current, {
        photo: shopPhoto,
        photoFocus: [0.5, 0.6], // keeps the MONDAY'S sign in view on phones
        reveal: cupPhoto,
        revealFocus: [0.5, 0.47], // the cup
        beanOpacity: 0.35,
        onReady: () => setReady(true),
      })
      if (!stop) setReady(true) // no WebGL: show the title over the photo anyway
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])

  return (
    <section className={`hero${ready ? ' ready' : ''}`} data-theme="cream">
      <img className="hero-fallback" src={shopPhoto} alt="" fetchPriority="high" />
      <canvas ref={canvas} aria-hidden="true" />
      <div className="hero-shade" />
      <p className="hero-kicker">{t.kicker}</p>
      <h1 className="hero-title" aria-label="It's a happy start">
        {t.lines.map((line) => (
          <span className="line" key={line}>
            <span>
              <Rich text={line} />
            </span>
          </span>
        ))}
      </h1>
      <p className="hero-hint" aria-hidden="true">
        <span className="desk">{t.hintMouse}</span>
        <span className="touch">{t.hintTouch}</span> ✦
      </p>
    </section>
  )
}
