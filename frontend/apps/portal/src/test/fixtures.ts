import type { PortalOrder, PortalStore, Stock } from '@mondays/api'

export const store: PortalStore = {
  slug: 'kallithea',
  name: "Monday's Καλλιθέα",
  address: 'Σιβιτανίδου 16',
  phone: '+302109519775',
  status: 'open',
  paused_until: null,
  offers_pickup: true,
  offers_delivery: true,
  default_pickup_minutes: 15,
  default_delivery_minutes: 35,
  auto_accept: false,
  sends_to_xqpos: false,
}

export const pendingOrder: PortalOrder = {
  public_id: '11111111-0000-4000-8000-000000000001',
  number: '100245',
  status: 'pending',
  fulfilment: 'delivery',
  customer_name: 'Μαρία Π',
  customer_phone: '+306912345678',
  delivery_street: 'Ερμού',
  delivery_street_number: '10',
  delivery_floor: '2',
  delivery_doorbell_name: 'Παπαδοπούλου',
  delivery_city: 'Αθήνα',
  delivery_postal_code: '10563',
  delivery_notes: '',
  customer_notes: 'Χωρίς πάγο',
  placed_at: '2026-12-07T10:00:00Z',
  accept_by: '2026-12-07T10:10:00Z',
  accepted_at: null,
  estimated_at: null,
  rejection_reason: '',
  subtotal: '3.40',
  discount_total: '0.00',
  delivery_fee: '0.00',
  total: '3.40',
  payment_method: 'cash',
  items: [
    {
      product_id: 1,
      product_name: 'Φρέντο Εσπρέσο',
      quantity: 1,
      unit_price: '3.40',
      line_total: '3.40',
      notes: 'Διπλό καλαμάκι',
      modifiers: [
        {
          modifier_id: 202,
          group_name: 'Γάλα',
          modifier_name: 'Γάλα βρώμης',
          price: '0.40',
          children: [],
        },
        {
          modifier_id: 302,
          group_name: 'Έξτρα',
          modifier_name: 'Σιρόπι',
          price: '0.00',
          children: [
            { modifier_id: 401, group_name: 'Γεύση', modifier_name: 'Καραμέλα', price: '0.00' },
          ],
        },
      ],
    },
  ],
  discounts: [],
  actions: ['accept', 'reject', 'cancel'],
  pos: null,
  auto_accepted: false,
}

export const acceptedOrder: PortalOrder = {
  ...pendingOrder,
  status: 'accepted',
  accepted_at: '2026-12-07T10:02:00Z',
  estimated_at: '2026-12-07T10:37:00Z',
  actions: ['out_for_delivery', 'cancel', 'estimate'],
}

export const stock: Stock = {
  products: [
    {
      name: 'Καφέδες',
      items: [
        { id: 1, name: 'Φρέντο Εσπρέσο', out_of_stock: false, unavailable_until: null },
        {
          id: 2,
          name: 'Cappuccino',
          out_of_stock: true,
          unavailable_until: '2026-12-07T19:00:00Z',
        },
        { id: 3, name: 'Flat white', out_of_stock: true, unavailable_until: null }, // until reactivated
      ],
    },
  ],
  modifiers: [
    {
      name: 'Milk (coffees)',
      items: [{ id: 9, name: 'Γάλα βρώμης', out_of_stock: false, unavailable_until: null }],
    },
  ],
  closes_at: '2026-12-07T21:00:00Z',
}
