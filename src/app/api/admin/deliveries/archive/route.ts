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

    const body = (await request.json().catch(() => ({}))) as { routeId?: number }
    const routeId = Number(body.routeId)

    if (!routeId) {
      return NextResponse.json({ message: 'routeId is required' }, { status: 400 })
    }

    const result = await payload.update({
      collection: 'orders',
      where: {
        and: [
          { deliveryRoute: { equals: routeId } },
          { delivered: { equals: true } },
          { archived: { not_equals: true } },
        ],
      },
      data: { archived: true },
      overrideAccess: false,
      user,
    })

    return NextResponse.json({ archived: result.docs.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to archive delivered orders'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
