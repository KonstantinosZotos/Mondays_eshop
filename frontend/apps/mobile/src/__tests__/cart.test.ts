import {
  cartCount,
  cartReducer,
  cartSubtotal,
  EMPTY_CART,
  MAX_QUANTITY,
  type NewCartLine,
} from '../features/cart/cart'

const freddo = (choices = [{ modifier_id: 13, children: [] }]): NewCartLine => ({
  productId: 37,
  name: 'Freddo espresso',
  summary: 'Double',
  choices,
  unitPrice: 230,
  quantity: 1,
})

const add = (cart = EMPTY_CART, line = freddo(), storeSlug = 'mondays-tavros') =>
  cartReducer(cart, { type: 'add', storeSlug, currency: 'EUR', line })

describe('the cart', () => {
  it('adds up the same product with the same options', () => {
    const cart = add(add())
    expect(cart.lines).toHaveLength(1)
    expect(cart.lines[0]?.quantity).toBe(2)
  })

  it('keeps other options on their own line', () => {
    const cart = add(add(), freddo([{ modifier_id: 14, children: [] }]))
    expect(cart.lines).toHaveLength(2)
    expect(cartCount(cart.lines)).toBe(2)
    expect(cartSubtotal(cart.lines)).toBe(460)
  })

  it('never goes above the maximum quantity', () => {
    const big = { ...freddo(), quantity: 90 }
    expect(add(add(EMPTY_CART, big), big).lines[0]?.quantity).toBe(MAX_QUANTITY)
  })

  it('removes a line when its quantity reaches zero', () => {
    const cart = add()
    const key = cart.lines[0]!.key
    expect(cartReducer(cart, { type: 'setQuantity', key, quantity: 0 }).lines).toEqual([])
  })

  it('belongs to one store: adding from another store starts over', () => {
    const cart = add(add(), freddo(), 'mondays-kallithea')
    expect(cart.storeSlug).toBe('mondays-kallithea')
    expect(cart.lines).toHaveLength(1)
  })

  it('follows the customer to another store, keeping its lines', () => {
    const cart = cartReducer(add(), { type: 'moveToStore', storeSlug: 'mondays-kallithea' })
    expect(cart.storeSlug).toBe('mondays-kallithea')
    expect(cart.lines).toHaveLength(1)
  })

  it('is replaced by the lines of an order to repeat', () => {
    const cart = cartReducer(add(), {
      type: 'replace',
      storeSlug: 'mondays-kallithea',
      currency: 'EUR',
      lines: [
        freddo([{ modifier_id: 14, children: [] }]),
        freddo([{ modifier_id: 14, children: [] }]),
      ],
    })
    expect(cart.storeSlug).toBe('mondays-kallithea')
    expect(cart.lines).toHaveLength(1) // the same line twice adds up
    expect(cart.lines[0]?.quantity).toBe(2)
  })
})
