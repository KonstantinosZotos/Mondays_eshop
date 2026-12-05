import type { GalleryPhoto } from '@mondays/api'
import { useCallback, useEffect, useRef, useState } from 'react'

import { PageHero } from '../components/PageHero'
import { getLenis } from '../effects/motion'
import { gallery } from '../content/gallery'
import { fill } from '../content/home'
import { loadGallery } from '../lib/data.server'
import { type Lang, langOfRequest } from '../lib/paths'
import { pageMeta } from '../lib/seo'
import { usePageMotion } from '../lib/usePageMotion'
import type { Route } from './+types/gallery'

export async function loader({ request }: Route.LoaderArgs) {
  const lang = langOfRequest(request)
  return { lang, photos: await loadGallery(lang) }
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = gallery[loaderData.lang]
  return pageMeta({ title: t.title, description: t.description, pathname: location.pathname })
}

export default function GalleryPage({ loaderData }: Route.ComponentProps) {
  const { lang, photos } = loaderData
  const t = gallery[lang]
  const root = useRef<HTMLElement>(null)
  usePageMotion(root)
  const [open, setOpen] = useState<number | null>(null)

  return (
    <main ref={root}>
      <PageHero label={t.label} title={t.heroTitle} intro={t.intro} />
      <section className="gallery-grid" data-theme="cream">
        {photos.map((photo, i) => (
          <button
            type="button"
            key={photo.id}
            onClick={() => setOpen(i)}
            aria-label={fill(photo.video ? t.openVideo : t.open, {
              alt: photo.alt || String(i + 1),
            })}
          >
            {photo.video && <PlayBadge />}
            <img
              src={photo.thumbnail ?? photo.image ?? ''}
              alt={photo.alt}
              width={photo.width}
              height={photo.height}
              loading={i < 6 ? 'eager' : 'lazy'}
            />
          </button>
        ))}
      </section>
      {open !== null && (
        <Lightbox
          photos={photos}
          index={open}
          onChange={setOpen}
          onClose={() => setOpen(null)}
          lang={lang}
        />
      )}
    </main>
  )
}

/** The round ▶ on items that are videos. Drawn, so it looks the same on every phone. */
function PlayBadge() {
  return (
    <span className="gallery-play" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22">
        <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
      </svg>
    </span>
  )
}

/**
 * A photo opened large: arrows (and the keyboard's arrow keys) go through
 * the photos, Escape or the × closes it. A native <dialog>, so focus stays in
 * it and screen readers announce it. A video plays with the photo as its
 * cover; `key` makes the browser start the next one from the beginning.
 */
function Lightbox({
  photos,
  index,
  onChange,
  onClose,
  lang,
}: {
  photos: GalleryPhoto[]
  index: number
  onChange: (index: number) => void
  onClose: () => void
  lang: Lang
}) {
  const t = gallery[lang]
  const dialog = useRef<HTMLDialogElement>(null)
  const photo = photos[index]
  const go = useCallback(
    (step: number) => onChange((index + step + photos.length) % photos.length),
    [index, photos.length, onChange],
  )

  useEffect(() => {
    dialog.current?.showModal()
    getLenis()?.stop() // the page behind stays still
    return () => getLenis()?.start()
  }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLVideoElement) return // there the arrows skip through the video
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()} // a click outside the photo
      aria-label={photo.alt || undefined}
    >
      <figure>
        {photo.video ? (
          <video
            key={photo.id}
            src={photo.video}
            poster={photo.image ?? undefined}
            width={photo.width}
            height={photo.height}
            aria-label={photo.alt || undefined}
            controls
            autoPlay
            playsInline
          />
        ) : (
          <img src={photo.image ?? ''} alt={photo.alt} width={photo.width} height={photo.height} />
        )}
        <figcaption>
          <span>{photo.alt}</span>
          <span>{fill(t.counter, { n: index + 1, total: photos.length })}</span>
        </figcaption>
      </figure>
      <button type="button" className="lightbox-close" onClick={onClose} aria-label={t.close}>
        ×
      </button>
      <button
        type="button"
        className="lightbox-prev"
        onClick={() => go(-1)}
        aria-label={t.previous}
      >
        ←
      </button>
      <button type="button" className="lightbox-next" onClick={() => go(1)} aria-label={t.next}>
        →
      </button>
    </dialog>
  )
}
