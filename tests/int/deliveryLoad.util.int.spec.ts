import { describe, it, expect } from 'vitest'
import { aggregateProductCounts } from '@/utilities/deliveryLoad'
import type { Order } from '@/payload-types'

function fakeOrder(items: { product: number | { id: number; name: string }; count: number }[]) {
  return { items } as unknown as Order
}

describe('aggregateProductCounts', () => {
  it('sums item counts grouped by product across multiple orders', () => {
    const orders = [
      fakeOrder([
        { product: { id: 1, name: 'Black Mulch' }, count: 5 },
        { product: { id: 2, name: 'Cedar Mulch' }, count: 2 },
      ]),
      fakeOrder([{ product: { id: 1, name: 'Black Mulch' }, count: 3 }]),
    ]

    const summary = aggregateProductCounts(orders)

    expect(summary.totalUnits).toBe(10)
    expect(summary.products).toEqual(
      expect.arrayContaining([
        { productId: 1, productName: 'Black Mulch', total: 8 },
        { productId: 2, productName: 'Cedar Mulch', total: 2 },
      ]),
    )
  })

  it('falls back to a plain id when the product is not populated', () => {
    const orders = [fakeOrder([{ product: 7, count: 4 }])]

    const summary = aggregateProductCounts(orders)

    expect(summary.totalUnits).toBe(4)
    expect(summary.products).toEqual([{ productId: 7, productName: 'Product', total: 4 }])
  })

  it('returns an empty summary for orders with no items', () => {
    const summary = aggregateProductCounts([fakeOrder([]), { items: null } as unknown as Order])

    expect(summary.totalUnits).toBe(0)
    expect(summary.products).toEqual([])
  })
})
