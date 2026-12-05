/**
 * Sample data for building the site without our API: CI sets
 * SITE_SAMPLE_DATA=1 to check that every page still builds. Never used for a
 * real build: without the flag, the build reads the API or stops.
 */
import type { GalleryPhoto, LoyaltyInfo, Store } from '@mondays/api'

import type { PopularProduct } from './data.server'
import type { Lang } from './paths'

const hours = Array.from({ length: 7 }, (_, weekday) => ({
  weekday: weekday as Store['opening_hours'][number]['weekday'],
  opens_at: '07:00:00',
  closes_at: '21:00:00',
}))

export function sampleStores(lang: Lang): Store[] {
  const names = lang === 'el' ? ['Καλλιθέα', 'Ταύρος'] : ['Kallithea', 'Tavros']
  return names.map((name, i) => ({
    slug: `sample-${i + 1}`,
    name: `Monday's ${name}`,
    address: 'Σιβιτανίδου 16, Καλλιθέα 176 76',
    phone: '+302109519775',
    latitude: 37.95,
    longitude: 23.7,
    offers_pickup: true,
    offers_delivery: true,
    delivery_fee: '0.00',
    min_order_for_delivery: '0.00',
    status: 'open',
    next_opening_at: null,
    paused_until: null,
    opening_hours: hours,
  }))
}

export function samplePopular(): PopularProduct[] {
  return [
    {
      id: 1,
      name: 'Freddo espresso',
      description: '',
      image: null,
      price: '2.30',
      is_available: true,
      modifier_groups: [],
      category: 'Coffee',
    },
  ]
}

export function sampleLoyalty(): LoyaltyInfo {
  return {
    program: null,
    stamp_cards: [
      {
        name: 'Card',
        stamps_required: 6,
        stamps_per_item: 1,
        earn_with: ['Coffee'],
        rewards: ['Coffee'],
      },
    ],
  }
}

export function sampleGallery(): GalleryPhoto[] {
  return [
    { id: 1, image: null, thumbnail: null, video: null, width: 1600, height: 2000, alt: 'Sample' },
  ]
}
