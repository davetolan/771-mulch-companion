import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'
import { geocodeAddress } from '@/utilities/geocodeAddress'

export async function GET(request: Request) {
  const payload = await getPayload({ config })

  try {
    const { user } = await payload.auth({
      headers: new Headers(request.headers),
    })

    if (!user?.roles?.includes('admin')) {
      return NextResponse.json({ message: 'Admin access required' }, { status: 403 })
    }

    const settings = await payload.findGlobal({ slug: 'delivery-settings' })

    return NextResponse.json({
      baseLabel: settings.baseLabel ?? null,
      baseAddress: settings.baseAddress ?? null,
      baseLatitude: settings.baseLatitude ?? null,
      baseLongitude: settings.baseLongitude ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load base location'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}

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
      label?: string
      address?: string
    }

    const address = body.address?.trim()

    if (!address) {
      return NextResponse.json({ message: 'An address is required' }, { status: 400 })
    }

    const geocoded = await geocodeAddress({ address, city: '', zip: '' })

    if (!geocoded) {
      return NextResponse.json(
        { message: 'Could not find that address — try adding city and state' },
        { status: 422 },
      )
    }

    const updated = await payload.updateGlobal({
      slug: 'delivery-settings',
      data: {
        baseLabel: body.label?.trim() || 'Base of operations',
        baseAddress: address,
        baseLatitude: geocoded.lat,
        baseLongitude: geocoded.lng,
      },
      overrideAccess: false,
      user,
    })

    return NextResponse.json({
      baseLabel: updated.baseLabel ?? null,
      baseAddress: updated.baseAddress ?? null,
      baseLatitude: updated.baseLatitude ?? null,
      baseLongitude: updated.baseLongitude ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to save base location'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
