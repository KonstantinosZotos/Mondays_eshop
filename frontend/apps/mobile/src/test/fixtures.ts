import type { Menu, Store } from '@mondays/api'

export const store: Store = {
  slug: 'mondays-tavros',
  name: "Monday's Tavros",
  address: 'Agiou Georgiou 1, Tavros',
  phone: '+302100000000',
  latitude: 37.96,
  longitude: 23.69,
  offers_pickup: true,
  offers_delivery: true,
  delivery_fee: '0.00',
  min_order_for_delivery: '0.00',
  status: 'open',
  next_opening_at: null,
  paused_until: null,
  opening_hours: [],
}

export const menu: Menu = {
  store: 'mondays-tavros',
  currency: 'EUR',
  categories: [
    {
      slug: 'coffee',
      name: 'Coffee',
      image: null,
      products: [
        {
          id: 1,
          name: 'Freddo espresso',
          description: 'Cold and creamy.',
          image: null,
          price: '2.30',
          is_available: true,
          modifier_groups: [],
        },
        {
          id: 2,
          name: 'Cappuccino',
          description: '',
          image: null,
          price: '2.60',
          is_available: false,
          modifier_groups: [],
        },
      ],
    },
  ],
}

export const user = {
  id: 1,
  display: 'Maria',
  email: 'maria@example.com',
  has_usable_password: true,
}

export const home = {
  id: 7,
  label: 'Home',
  street: 'Ermou',
  street_number: '10',
  floor: '2',
  doorbell_name: 'Papadopoulou',
  city: 'Athina',
  postal_code: '105 63',
  notes: '',
  latitude: 37.9757,
  longitude: 23.7339,
  is_default: true,
}

/** The store as /stores/nearby/ and /stores/delivery-check/ return it. */
export const storeNearby = { ...store, distance_m: 850 }

/** A Freddo with a required size, optional extras and a nested syrup flavour. */
export const freddo = {
  id: 37,
  name: 'Freddo espresso',
  description: '',
  image: null,
  price: '2.30',
  is_available: true,
  modifier_groups: [
    {
      id: 5,
      name: 'Size',
      min_choices: 1,
      max_choices: 1,
      modifiers: [
        {
          id: 13,
          name: 'Double',
          price: '0.00',
          is_default: false,
          is_available: true,
          groups: [],
        },
        {
          id: 14,
          name: 'XLarge',
          price: '1.00',
          is_default: false,
          is_available: true,
          groups: [],
        },
      ],
    },
    {
      id: 6,
      name: 'Extras',
      min_choices: 0,
      max_choices: 2,
      modifiers: [
        {
          id: 20,
          name: 'Oat milk',
          price: '0.50',
          is_default: false,
          is_available: true,
          groups: [],
        },
        { id: 22, name: 'Cream', price: '0.40', is_default: false, is_available: true, groups: [] },
        {
          id: 21,
          name: 'Syrup',
          price: '0.30',
          is_default: false,
          is_available: true,
          groups: [
            {
              id: 9,
              name: 'Flavour',
              min_choices: 1,
              max_choices: 1,
              modifiers: [
                { id: 30, name: 'Caramel', price: '0.00', is_default: true, is_available: true },
                { id: 31, name: 'Vanilla', price: '0.00', is_default: false, is_available: true },
              ],
            },
          ],
        },
      ],
    },
  ],
}

export const menuWithOptions = {
  ...menu,
  categories: [{ slug: 'coffee', name: 'Coffee', image: null, products: [freddo] }],
}

export const profile = {
  email: 'maria@example.com',
  first_name: 'Maria',
  last_name: 'P',
  phone: '+306912345678',
  preferred_language: 'en' as const,
  marketing_opt_in: false,
  date_joined: '2026-12-01T10:00:00Z',
}

/** A priced cart (POST /orders/quote/) with nothing in the way of checking out. */
export function quoteFor(total = '2.30') {
  return {
    currency: 'EUR',
    lines: [
      {
        index: 0,
        product_id: 37,
        quantity: 1,
        name: 'Freddo espresso',
        unit_price: total,
        total,
        error_code: null,
        error_message: null,
      },
    ],
    subtotal: total,
    discounts: [],
    discount_total: '0.00',
    delivery_fee: '0.00',
    total,
    min_order_for_delivery: '0.00',
    amount_to_minimum: '0.00',
    coupon_error: null,
    points: null,
    stamp_cards: [],
    problems: [],
    can_checkout: true,
  }
}

export const order = {
  public_id: 'b5f0e2a4-order',
  number: '100042',
  status: 'accepted',
  fulfilment: 'delivery',
  store: {
    slug: 'mondays-tavros',
    name: "Monday's Tavros",
    address: 'Agiou Georgiou 1',
    phone: '+302100000000',
  },
  customer_name: 'Maria P',
  delivery_street: 'Ermou',
  delivery_street_number: '10',
  delivery_floor: '2',
  delivery_doorbell_name: 'Papadopoulou',
  delivery_city: 'Athina',
  customer_notes: '',
  placed_at: '2026-12-09T10:00:00Z',
  accept_by: '2026-12-09T10:10:00Z',
  accepted_at: '2026-12-09T10:02:00Z',
  estimated_at: '2026-12-09T10:30:00Z',
  rejection_reason: '',
  currency: 'EUR',
  subtotal: '2.30',
  discount_total: '0.00',
  delivery_fee: '0.00',
  total: '2.30',
  payment_method: 'cash',
  items: [
    {
      product_id: 37,
      product_name: 'Freddo espresso',
      quantity: 1,
      unit_price: '2.30',
      line_total: '2.30',
      notes: '',
      modifiers: [],
    },
  ],
  discounts: [],
  events: [
    {
      event_type: 'placed',
      to_status: 'pending',
      estimated_at: null,
      created_at: '2026-12-09T10:00:00Z',
    },
    {
      event_type: 'status_changed',
      to_status: 'accepted',
      estimated_at: null,
      created_at: '2026-12-09T10:02:00Z',
    },
  ],
  can_cancel: false,
  points_earned: 0,
  stamps_earned: 0,
}
