import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

type RouteParams = { params: Promise<{ token: string; orderId: string }> }

// Public endpoint used by the no-login driver view: the route's shareToken
// is the only credential, so we verify the order actually belongs to that
// route before touching it. No `user`/overrideAccess is passed to the
// Local API call below on purpose — the token check above is this
// endpoint's entire access-control story.
export async function PATCH(request: Request, { params }: RouteParams) {
  const payload = await getPayload({ config })

  try {
    const { token, orderId } = await params
    const orderIdNumber = Number(orderId)

    if (!token || !orderIdNumber) {
      return NextResponse.json({ message: 'Invalid request' }, { status: 400 })
    }

    const routeResult = await payload.find({
      collection: 'delivery-routes',
      depth: 0,
      limit: 1,
      where: { shareToken: { equals: token } },
    })

    const route = routeResult.docs[0]

    if (!route) {
      return NextResponse.json({ message: 'Delivery route not found' }, { status: 404 })
    }

    const order = await payload.findByID({
      collection: 'orders',
      id: orderIdNumber,
      depth: 0,
    })

    const orderRouteId =
      typeof order.deliveryRoute === 'object' && order.deliveryRoute !== null
        ? order.deliveryRoute.id
        : order.deliveryRoute

    if (orderRouteId !== route.id) {
      return NextResponse.json({ message: 'Order not found on this route' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as { delivered?: boolean }

    const updated = await payload.update({
      collection: 'orders',
      id: orderIdNumber,
      data: { delivered: Boolean(body.delivered) },
    })

    return NextResponse.json({ delivered: updated.delivered })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update order'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
