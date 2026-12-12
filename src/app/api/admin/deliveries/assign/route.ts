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

    const result = await payload.update({
      collection: 'orders',
      where: { id: { in: orderIds } },
      data: { deliveryRoute: body.deliveryRouteId ?? null },
      overrideAccess: false,
      user,
    })

    return NextResponse.json({ updated: result.docs.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to assign orders'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
