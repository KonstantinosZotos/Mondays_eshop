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
