import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

export async function POST(request: Request) {
  const payload = await getPayload({ config })

  try {
    const { user } = await payload.auth({
      headers: new Headers(request.headers),
    })

    if (!user?.roles?.includes('admin')) {
      return NextResponse.json({ message: 'Admin access required' }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      orderIds?: number[]
      deliveryRouteId?: number | null
    }

    const orderIds = Array.isArray(body.orderIds)
      ? body.orderIds.filter((id): id is number => typeof id === 'number')
      : []

    if (orderIds.length === 0) {
      return NextResponse.json({ message: 'orderIds is required' }, { status: 400 })
    }

    const deliveryRouteId = body.deliveryRouteId ?? null

    if (deliveryRouteId == null) {
      const result = await payload.update({
        collection: 'orders',
        where: { id: { in: orderIds } },
        data: { deliveryRoute: null },
        overrideAccess: false,
        user,
      })

      return NextResponse.json({ updated: result.docs.length })
    }

    // Append after whatever's already on this route instead of bulk-setting
    // deliveryRoute alone, which would leave every newly assigned order tied
    // at stopOrder's default of 0.
    const existingStops = await payload.find({
      collection: 'orders',
      depth: 0,
      limit: 0,
      where: { deliveryRoute: { equals: deliveryRouteId } },
    })

    let nextStopOrder = existingStops.docs.reduce(
      (max, order) => Math.max(max, order.stopOrder ?? 0),
      -1,
    ) + 1

    for (const orderId of orderIds) {
      await payload.update({
        id: orderId,
        collection: 'orders',
        data: { deliveryRoute: deliveryRouteId, stopOrder: nextStopOrder },
        overrideAccess: false,
        user,
      })
      nextStopOrder += 1
    }

    return NextResponse.json({ updated: orderIds.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to assign orders'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
