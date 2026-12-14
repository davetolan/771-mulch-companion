import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

const VALID_STATUSES = ['planning', 'ready', 'completed'] as const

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
      routeId?: number
      status?: string
    }

    const routeId = Number(body.routeId)
    const isValidStatus = VALID_STATUSES.includes(body.status as (typeof VALID_STATUSES)[number])

    if (!routeId || !isValidStatus) {
      return NextResponse.json(
        { message: 'routeId and a valid status are required' },
        { status: 400 },
      )
    }

    await payload.update({
      id: routeId,
      collection: 'delivery-routes',
      data: { status: body.status as (typeof VALID_STATUSES)[number] },
      overrideAccess: false,
      user,
    })

    return NextResponse.json({ updated: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update route status'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
