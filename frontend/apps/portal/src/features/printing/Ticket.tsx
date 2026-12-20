/**
 * The kitchen ticket, laid out for 80 mm thermal paper (72 mm printable).
 * Black on white, large order number, everything the kitchen and the courier
 * need, nothing decorative.
 */
import type { PortalOrder } from '@mondays/api'
import { formatPrice, formatTime, toCents } from '@mondays/web'

import { T } from '../../texts'

const money = (price: string) => formatPrice(toCents(price), 'EUR', 'el')

export function Ticket({ order, storeName }: { order: PortalOrder; storeName: string }) {
  const isDelivery = order.fulfilment === 'delivery'
  return (
    <div
      style={{
        width: '72mm',
        padding: '2mm',
        fontFamily: 'Arial, sans-serif',
        fontSize: '11pt',
        color: '#000',
        overflowWrap: 'anywhere', // a long word without spaces breaks instead of running off the paper
      }}
    >
      <p style={{ textAlign: 'center', margin: 0 }}>{storeName}</p>
      <p style={{ textAlign: 'center', fontSize: '22pt', fontWeight: 'bold', margin: '1mm 0' }}>
        #{order.number}
      </p>
      <p style={{ textAlign: 'center', fontSize: '14pt', fontWeight: 'bold', margin: 0 }}>
        {isDelivery ? T.delivery : T.pickup}
      </p>
      {order.estimated_at && (
        <p style={{ textAlign: 'center', fontSize: '13pt', fontWeight: 'bold', margin: 0 }}>
          {isDelivery
            ? T.arrivesAt(formatTime(order.estimated_at, 'el'))
            : T.readyAt(formatTime(order.estimated_at, 'el'))}
        </p>
      )}
      <p style={{ textAlign: 'center', margin: '0 0 2mm' }}>
        {T.placedAt(formatTime(order.placed_at, 'el'))}
      </p>
      <hr style={{ border: 0, borderTop: '1px dashed #000' }} />

      <p style={{ margin: '1mm 0', fontWeight: 'bold' }}>{order.customer_name}</p>
      <p style={{ margin: 0 }}>{order.customer_phone}</p>
      {isDelivery && (
        <>
          <p style={{ margin: '1mm 0 0', fontWeight: 'bold' }}>
            {order.delivery_street} {order.delivery_street_number}, {order.delivery_city}
          </p>
          <p style={{ margin: 0 }}>
            {T.floor(order.delivery_floor)} · {order.delivery_doorbell_name}
          </p>
          {order.delivery_notes && (
            <p style={{ margin: 0 }}>
              {T.courierNotes}: {order.delivery_notes}
            </p>
          )}
        </>
      )}
      <hr style={{ border: 0, borderTop: '1px dashed #000' }} />

      {order.items.map((item, index) => (
        <div key={index} style={{ margin: '1.5mm 0' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontWeight: 'bold',
              fontSize: '12pt',
            }}
          >
            <span>
              {item.quantity} × {item.product_name}
            </span>
            <span>{money(item.line_total)}</span>
          </div>
          {item.modifiers.map((modifier, i) => (
            <div key={i} style={{ paddingLeft: '4mm' }}>
              – {modifier.modifier_name}
              {modifier.children.map((child) => ` (${child.modifier_name})`).join('')}
            </div>
          ))}
          {item.notes && (
            <div style={{ paddingLeft: '4mm', fontWeight: 'bold' }}>
              {T.notes}: {item.notes}
            </div>
          )}
        </div>
      ))}
      {order.customer_notes && (
        <p
          style={{ margin: '2mm 0', padding: '1mm', border: '1px solid #000', fontWeight: 'bold' }}
        >
          {T.notes}: {order.customer_notes}
        </p>
      )}
      <hr style={{ border: 0, borderTop: '1px dashed #000' }} />
      {order.discounts.map((discount) => (
        <div
          key={`${discount.source}-${discount.description}`}
          style={{ display: 'flex', justifyContent: 'space-between' }}
        >
          <span>
            {discount.source === 'coupon'
              ? T.coupon(discount.code)
              : discount.source === 'points'
                ? T.points
                : discount.description}
          </span>
          <span>−{money(discount.amount)}</span>
        </div>
      ))}
      {isDelivery && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{T.deliveryFee}</span>
          <span>{money(order.delivery_fee)}</span>
        </div>
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontWeight: 'bold',
          fontSize: '14pt',
        }}
      >
        <span>{T.total}</span>
        <span>{money(order.total)}</span>
      </div>
      <p style={{ margin: '1mm 0 4mm', textAlign: 'center' }}>{T.payment[order.payment_method]}</p>
    </div>
  )
}
