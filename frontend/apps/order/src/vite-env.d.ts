/// <reference types="vite/client" />

// Settings read from .env.local (see .env.example).
interface ImportMetaEnv {
  readonly VITE_GA_ID?: string
  readonly VITE_GOOGLE_ADS_ID?: string
  readonly VITE_GOOGLE_MAPS_API_KEY?: string
  readonly VITE_SITE_URL?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
}
