/**
 * Data from our API, read while the pages are built (".server": React Router
 * keeps this file out of the code sent to browsers). Set API_URL to the API
 * the build reads from; the default is Django on this computer.
 *
 * If the API can't be reached the build stops with an error, instead of
 * publishing pages with missing stores or prices. (CI, which has no API
 * running, builds with SITE_SAMPLE_DATA=1: see sampleData.server.ts.)
 */
import {
  createApiClient,
  type GalleryPhoto,
  type LoyaltyInfo,
  type Menu,
  type MenuProduct,
  type Store,
  unwrap,
} from '@mondays/api'

import type { Lang } from './paths'
import { sampleGallery, sampleLoyalty, samplePopular, sampleStores } from './sampleData.server'

const API_URL = (process.env.API_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const SAMPLE = process.env.SITE_SAMPLE_DATA === '1'

function api(lang: Lang) {
  return createApiClient({ baseUrl: API_URL, getLanguage: () => lang })
}

export async function loadStores(lang: Lang): Promise<Store[]> {
  if (SAMPLE) return sampleStores(lang)
  return unwrap(await api(lang).GET('/api/v1/stores/'))
}

/** The gallery's photos, chosen and ordered by HQ in admin. */
export async function loadGallery(lang: Lang): Promise<GalleryPhoto[]> {
  if (SAMPLE) return sampleGallery()
  return unwrap(await api(lang).GET('/api/v1/website/gallery/'))
}

export async function loadLoyalty(lang: Lang): Promise<LoyaltyInfo> {
  if (SAMPLE) return sampleLoyalty()
  return unwrap(await api(lang).GET('/api/v1/loyalty/program/'))
}

/** Every store's menu, the one with the most products first. */
async function menusBiggestFirst(lang: Lang, stores: Store[]): Promise<Menu[]> {
  const menus = await Promise.all(
    stores.map(async (store) =>
      unwrap(
        await api(lang).GET('/api/v1/stores/{slug}/menu/', {
          params: { path: { slug: store.slug } },
        }),
      ),
    ),
  )
  const count = (menu: Menu) => menu.categories.reduce((sum, c) => sum + c.products.length, 0)
  return menus.sort((a, b) => count(b) - count(a))
}

export interface PopularProduct extends MenuProduct {
  category: string
}

/**
 * The favourites: the products HQ picked in admin (Website → Home page
 * favourites), in that order, with the price of the biggest menu that has
 * them. Products without a photo are left out, since the cards need one.
 * When HQ picked none, the best sellers of a few categories (each category
 * lists its best sellers first).
 */
export async function loadPopular(lang: Lang, stores: Store[]): Promise<PopularProduct[]> {
  if (SAMPLE) return samplePopular()
  const [featured, menus] = await Promise.all([
    api(lang).GET('/api/v1/website/featured/').then(unwrap),
    menusBiggestFirst(lang, stores),
  ])
  if (featured.products.length) {
    const found = new Map<number, PopularProduct>()
    for (const menu of menus) {
      for (const category of menu.categories) {
        for (const product of category.products) {
          if (!found.has(product.id)) found.set(product.id, { ...product, category: category.name })
        }
      }
    }
    return featured.products.flatMap((id) => {
      const product = found.get(id)
      return product?.image ? [product] : []
    })
  }

  const picks: Record<string, number> = { kafes: 2, ximoi: 2, giaourti: 1, sandwiches: 2, bares: 1 }
  return (menus[0]?.categories ?? []).flatMap((category) =>
    category.products
      .filter((product) => product.is_available && product.image)
      .slice(0, picks[category.slug] ?? 0)
      .map((product) => ({ ...product, category: category.name })),
  )
}
