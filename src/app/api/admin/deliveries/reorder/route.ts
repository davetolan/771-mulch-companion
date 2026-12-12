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

    const body = (await request.json().catch(() => ({}))) as { orderedOrderIds?: number[] }
    const orderedOrderIds = Array.isArray(body.orderedOrderIds) ? body.orderedOrderIds : []

    if (orderedOrderIds.length === 0) {
      return NextResponse.json({ message: 'orderedOrderIds is required' }, { status: 400 })
    }

    // One update per stop, in sequence, so each gets its own position —
    // a single bulk update can only set the same value on every match.
    for (let index = 0; index < orderedOrderIds.length; index += 1) {
      await payload.update({
        id: orderedOrderIds[index],
        collection: 'orders',
        data: { stopOrder: index },
        overrideAccess: false,
        user,
      })
    }

    return NextResponse.json({ reordered: orderedOrderIds.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reorder stops'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
