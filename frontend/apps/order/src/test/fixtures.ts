/** Test data shaped exactly like the API's answers (checked by TypeScript). */
import type {
  CheckoutQuote,
  components,
  Menu,
  MenuProduct,
  Order,
  Store,
  StoreWithDistance,
} from '@mondays/api'

export const freddo: MenuProduct = {
  id: 1,
  name: 'Freddo Espresso',
  description: 'Double espresso over ice',
  image: null,
  price: '3.00',
  is_available: true,
  modifier_groups: [
    {
      id: 10,
      name: 'Sugar',
      min_choices: 1,
      max_choices: 1,
      modifiers: [
        {
          id: 101,
          name: 'No sugar',
          price: '0.00',
          is_default: true,
          is_available: true,
          groups: [],
        },
        {
          id: 102,
          name: 'Medium',
          price: '0.00',
          is_default: false,
          is_available: true,
          groups: [],
        },
      ],
    },
    {
      id: 20,
      name: 'Milk',
      min_choices: 0,
      max_choices: 1,
      modifiers: [
        {
          id: 201,
          name: 'Fresh milk',
          price: '0.00',
          is_default: false,
          is_available: true,
          groups: [],
        },
        {
          id: 202,
          name: 'Oat milk',
          price: '0.40',
          is_default: false,
          is_available: false,
          groups: [],
        },
      ],
    },
    {
      id: 30,
      name: 'Extras',
      min_choices: 0,
      max_choices: 2,
      modifiers: [
        {
          id: 301,
          name: 'Extra shot',
          price: '0.50',
          is_default: false,
          is_available: true,
          groups: [],
        },
        {
          id: 302,
          name: 'Syrup',
          price: '0.30',
          is_default: false,
          is_available: true,
          groups: [
            {
              id: 40,
              name: 'Syrup flavour',
              min_choices: 1,
              max_choices: 1,
              modifiers: [
                { id: 401, name: 'Caramel', price: '0.00', is_default: false, is_available: true },
                { id: 402, name: 'Vanilla', price: '0.00', is_default: false, is_available: true },
              ],
            },
          ],
        },
        {
          id: 303,
          name: 'Cream',
          price: '0.40',
          is_default: false,
          is_available: true,
          groups: [],
        },
      ],
    },
  ],
}

export const brownie: MenuProduct = {
  id: 2,
  name: 'Brownie',
  description: '',
  image: null,
  price: '2.80',
  is_available: false,
  modifier_groups: [],
}

export const menu: Menu = {
  store: 'syntagma',
  currency: 'EUR',
  categories: [
    { slug: 'coffee', name: 'Coffee', image: null, products: [freddo] },
    { slug: 'sweets', name: 'Sweets', image: null, products: [brownie] },
  ],
}

export const store: Store = {
  slug: 'syntagma',
  name: "Monday's Syntagma",
  address: 'Ermou 1',
  phone: '+302100000000',
  latitude: 37.9757,
  longitude: 23.7339,
  offers_pickup: true,
  offers_delivery: true,
  delivery_fee: '1.50',
  min_order_for_delivery: '8.00',
  status: 'open',
  next_opening_at: null,
  paused_until: null,
  opening_hours: [],
}

export const otherStore: StoreWithDistance = {
  ...store,
  slug: 'piraeus',
  name: "Monday's Piraeus",
  address: 'Akti 5',
  distance_m: 2300,
}

type CartQuote = components['schemas']['CartQuote']
type QuotedLine = components['schemas']['QuotedLine']

/** A quote as the server would send it, for lines given as [total or error message]. */
export function quoteFor(
  lines: Array<{ total: string } | { error: string }>,
  overrides: Partial<CartQuote> = {},
): CartQuote {
  const quoted: QuotedLine[] = lines.map((line, index) => ({
    index,
    product_id: freddo.id,
    quantity: 1,
    name: 'error' in line ? null : freddo.name,
    unit_price: 'error' in line ? null : line.total,
    total: 'error' in line ? null : line.total,
    error_code: 'error' in line ? 'product_unavailable' : null,
    error_message: 'error' in line ? line.error : null,
  }))
  return {
    currency: 'EUR',
    lines: quoted,
    subtotal: '3.00',
    delivery_fee: '0.00',
    total: '3.00',
    min_order_for_delivery: '0.00',
    amount_to_minimum: '0.00',
    problems: [],
    can_checkout: true,
    ...overrides,
  }
}

/** The checkout page's quote: a cart quote plus discounts (none unless given). */
export function checkoutQuoteFor(
  lines: Array<{ total: string } | { error: string }>,
  overrides: Partial<CheckoutQuote> = {},
): CheckoutQuote {
  return {
    ...quoteFor(lines),
    discounts: [],
    discount_total: '0.00',
    coupon_error: null,
    points: null, // no active program unless a test says so
    stamp_cards: [],
    ...overrides,
  }
}

export const placedOrder: Order = {
  public_id: '3f2b8c1e-0000-4000-8000-000000000001',
  number: '100245',
  status: 'pending',
  fulfilment: 'delivery',
  store: { slug: store.slug, name: store.name, address: store.address, phone: store.phone },
  customer_name: 'Maria P',
  delivery_street: 'Ermou',
  delivery_street_number: '10',
  delivery_floor: '2',
  delivery_doorbell_name: 'Papadopoulou',
  delivery_city: 'Athina',
  customer_notes: '',
  placed_at: '2026-12-07T10:00:00Z',
  accept_by: '2026-12-07T10:10:00Z',
  accepted_at: null,
  estimated_at: null,
  rejection_reason: '',
  currency: 'EUR',
  subtotal: '9.00',
  discount_total: '0.00',
  delivery_fee: '1.50',
  total: '10.50',
  payment_method: 'cash',
  items: [
    {
      product_id: freddo.id,
      product_name: 'Freddo Espresso',
      quantity: 3,
      unit_price: '3.00',
      line_total: '9.00',
      notes: '',
      modifiers: [
        {
          modifier_id: 102,
          group_name: 'Sugar',
          modifier_name: 'Medium',
          price: '0.00',
          children: [],
        },
      ],
    },
  ],
  discounts: [],
  events: [
    {
      event_type: 'placed',
      to_status: 'pending',
      estimated_at: null,
      created_at: '2026-12-07T10:00:00Z',
    },
  ],
  can_cancel: true,
  points_earned: 0,
  stamps_earned: 0,
}
