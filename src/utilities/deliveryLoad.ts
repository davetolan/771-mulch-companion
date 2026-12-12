import type { Order, Product } from '@/payload-types'

export type ProductCount = {
  productId: number | string
  productName: string
  total: number
}

export type LoadSummary = {
  products: ProductCount[]
  totalUnits: number
}

function resolveProduct(product: number | Product) {
  if (typeof product === 'object' && product !== null) {
    return { id: product.id, name: product.name }
  }

  return { id: product, name: 'Product' }
}

// Sums items[].count across a set of orders, grouped by product — used both
// for the planning board's live per-route totals and the driver's load list.
export function aggregateProductCounts(orders: Order[]): LoadSummary {
  const totals = new Map<string, ProductCount>()
  let totalUnits = 0

  for (const order of orders) {
    if (!Array.isArray(order.items)) continue

    for (const item of order.items) {
      if (!item?.product || typeof item.count !== 'number') continue

      const { id, name } = resolveProduct(item.product)
      const key = String(id)
      const existing = totals.get(key)

      if (existing) {
        existing.total += item.count
      } else {
        totals.set(key, { productId: id, productName: name, total: item.count })
      }

      totalUnits += item.count
    }
  }

  return {
    products: Array.from(totals.values()).sort((a, b) =>
      a.productName.localeCompare(b.productName),
    ),
    totalUnits,
  }
}
