/**
 * Cloudflare Turnstile: checks in the background that a person is using the
 * page, and gives a token the server confirms with Cloudflare when the order
 * is placed (backend apps/orders/protection.py). Usually invisible; it shows a
 * box only when Cloudflare wants the visitor to tick it.
 *
 * The site key (public) comes from VITE_TURNSTILE_SITE_KEY; without it there
 * is no check (development), and the server then doesn't ask for one either.
 * Turnstile sets no tracking cookies, so it needs no cookie consent.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export const TURNSTILE_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render: (element: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptLoading: Promise<TurnstileApi> | null = null

/** Loads Cloudflare's script once, however many times the widget appears. */
function loadTurnstile(): Promise<TurnstileApi> {
  scriptLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error()))
    script.onerror = () => {
      scriptLoading = null // try again next time
      reject(new Error('Turnstile could not be loaded'))
    }
    document.head.appendChild(script)
  })
  return scriptLoading
}

/** reset(): get a new token. A token works only once, so after every attempt. */
export interface TurnstileHandle {
  reset: () => void
}

export const Turnstile = forwardRef<
  TurnstileHandle,
  { onToken: (token: string) => void; language: string }
>(function Turnstile({ onToken, language }, ref) {
  const container = useRef<HTMLDivElement>(null)
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current('')
      if (widget.current) widget.current.api.reset(widget.current.id)
    },
  }))

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let cancelled = false
    loadTurnstile()
      .then((api) => {
        if (cancelled || !container.current) return
        const id = api.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language,
          size: 'flexible',
          appearance: 'interaction-only', // only shown if the visitor must tick it
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': () => onTokenRef.current(''),
        })
        widget.current = { api, id }
      })
      .catch(() => onTokenRef.current(''))
    return () => {
      cancelled = true
      if (widget.current) widget.current.api.remove(widget.current.id)
      widget.current = null
    }
  }, [language])

  if (!TURNSTILE_SITE_KEY) return null
  return <div ref={container} className="mt-3" />
})
