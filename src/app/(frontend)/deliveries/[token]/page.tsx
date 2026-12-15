import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { DeliveryStopList } from '@/components/DeliveryStopList'
import type { Stop } from '@/components/DeliveryStopList'
import { aggregateProductCounts } from '@/utilities/deliveryLoad'
import type { Order } from '@/payload-types'

type Args = {
  params: Promise<{ token: string }>
}

function buildMapUrl(
  address: string,
  address2: string | null,
  city: string,
  state: string | null,
  zip: string,
  mapPreference: 'apple' | 'google' | 'waze',
) {
  const line = [address, address2].filter(Boolean).join(' ')
  const fullAddress = [line, city, state, zip].filter(Boolean).join(', ')
  const query = encodeURIComponent(fullAddress)

  switch (mapPreference) {
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${query}`
    case 'waze':
      return `https://waze.com/ul?q=${query}&navigate=yes`
    default:
      return `https://maps.apple.com/?daddr=${query}`
  }
}

export default async function DeliveryRoutePage({ params }: Args) {
  const { token } = await params
  const payload = await getPayload({ config })

  const routeResult = await payload.find({
    collection: 'delivery-routes',
    depth: 1,
    limit: 1,
    where: { shareToken: { equals: token } },
  })

  const route = routeResult.docs[0]

  if (!route) {
    notFound()
  }

  const ordersResult = await payload.find({
    collection: 'orders',
    depth: 1,
    limit: 0,
    sort: 'stopOrder',
    where: {
      and: [{ deliveryRoute: { equals: route.id } }, { archived: { not_equals: true } }],
    },
  })

  const orders = ordersResult.docs as Order[]
  const load = aggregateProductCounts(orders)
  const driver = typeof route.driver === 'object' ? route.driver : null
  const mapPreference = driver?.mapPreference ?? 'apple'

  const stops: Stop[] = orders.flatMap((order, index) => {
    const customer = typeof order.customer === 'object' ? order.customer : null
    if (!customer) return []

    const itemsSummary = (order.items || [])
      .map((item) => {
        const productName =
          typeof item.product === 'object' && item.product !== null
            ? item.product.name
            : item.rallyUpProductName || 'Product'
        return `${productName} x${item.count}`
      })
      .join(', ')

    return [
      {
        address: `${customer.address}${customer.address2 ? ` ${customer.address2}` : ''}, ${customer.city}, ${customer.state || ''} ${customer.zip}`,
        customerName: customer.name,
        deliveryInstructions: order.deliveryInstructions ?? null,
        initialDelivered: Boolean(order.delivered),
        itemsSummary,
        mapUrl: buildMapUrl(
          customer.address,
          customer.address2 ?? null,
          customer.city,
          customer.state ?? null,
          customer.zip,
          mapPreference,
        ),
        orderId: order.id,
        phone: customer.phoneNumber,
        stopNumber: index + 1,
      },
    ]
  })

  return (
    <main style={{ margin: '0 auto', maxWidth: 640, padding: '1.5rem' }}>
      <style>{`
        .delivery-stop { border: 1px solid #d1d5db; border-radius: 8px; margin-bottom: 0.75rem; padding: 0.75rem; }
        .delivery-stop--delivered { background: #f0fdf4; border-color: #86efac; }
        .delivery-stop__header { align-items: center; display: flex; justify-content: space-between; }
        .delivery-stop__checkbox { align-items: center; display: flex; gap: 0.35rem; }
        .delivery-stop__instructions { color: #6b7280; font-style: italic; }
        .delivery-stop__save-error { color: #b91c1c; }
        .delivery-stop__save-error button { background: none; border: none; color: #b91c1c; cursor: pointer; font: inherit; padding: 0; text-decoration: underline; }
        .delivery-stop-list__progress { color: #374151; font-weight: 600; }
      `}</style>
      <h1>{route.name}</h1>
      {driver && (
        <p>
          Driver: {driver.name} ({driver.phone})
        </p>
      )}

      <section>
        <h2>Load to bring</h2>
        <ul>
          {load.products.map((product) => (
            <li key={product.productId}>
              {product.productName}: {product.total}
            </li>
          ))}
        </ul>
        <p>Total units: {load.totalUnits}</p>
      </section>

      <section>
        <h2>
          Stops ({stops.length})
        </h2>
        <DeliveryStopList stops={stops} token={token} />
      </section>
    </main>
  )
}
