import type { components } from '@mondays/api'

import type { Fulfilment } from '../stores/orderSetup'

export type PaymentMethod = components['schemas']['PaymentMethodEnum']

/** Which payment methods each way of ordering offers (same rule as the backend). */
export const PAYMENT_METHODS: Record<Fulfilment, PaymentMethod[]> = {
  delivery: ['cash', 'card_on_delivery'],
  pickup: ['pay_at_store'],
}
