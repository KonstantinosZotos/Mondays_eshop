/** Test data shaped exactly like the API's answers (checked by TypeScript). */
import type { Menu, MenuProduct, Store } from '@mondays/api'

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
  opening_hours: [],
}
