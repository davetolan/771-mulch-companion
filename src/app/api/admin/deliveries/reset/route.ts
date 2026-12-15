import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

// Clears every order's delivery state for a campaign back to "just
// loaded" — unassigned, not delivered, not archived — so the planner
// can be exercised again from scratch without re-seeding orders.
// Routes themselves (and their driver/share links) are left in place,
// since the point is to redo the assign/deliver/archive cycle on the
// same routes, not to recreate them.
export async function POST(request: Request) {
  const payload = await getPayload({ config })

  try {
    const { user } = await payload.auth({
      headers: new Headers(request.headers),
    })

    if (!user?.roles?.includes('admin')) {
      return NextResponse.json({ message: 'Admin access required' }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as { campaignId?: number }
    const campaignId = Number(body.campaignId)

    if (!campaignId) {
      return NextResponse.json({ message: 'campaignId is required' }, { status: 400 })
    }

    const result = await payload.update({
      collection: 'orders',
      where: { campaign: { equals: campaignId } },
      data: {
        deliveryRoute: null,
        stopOrder: 0,
        delivered: false,
        archived: false,
      },
      overrideAccess: false,
      user,
    })

    return NextResponse.json({ reset: result.docs.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reset deliveries'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
