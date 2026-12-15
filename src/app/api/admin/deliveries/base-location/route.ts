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
      latitude?: number
      longitude?: number
    }

    const address = body.address?.trim()

    if (!address) {
      return NextResponse.json({ message: 'An address is required' }, { status: 400 })
    }

    // Lets an address that the free geocoder can't find (e.g. one past the
    // end of its address-range data for that street) still be set, by
    // pasting in coordinates looked up elsewhere instead of geocoding here.
    const hasManualCoordinates =
      typeof body.latitude === 'number' &&
      Number.isFinite(body.latitude) &&
      typeof body.longitude === 'number' &&
      Number.isFinite(body.longitude)

    if (hasManualCoordinates && (Math.abs(body.latitude as number) > 90 || Math.abs(body.longitude as number) > 180)) {
      return NextResponse.json(
        {
          message: 'Latitude must be between -90 and 90, and longitude between -180 and 180',
        },
        { status: 400 },
      )
    }

    const coordinates = hasManualCoordinates
      ? { lat: body.latitude as number, lng: body.longitude as number }
      : await geocodeAddress({ address, city: '', zip: '' })

    if (!coordinates) {
      return NextResponse.json(
        {
          message:
            'Could not find that address — try adding city and state, or enter its latitude/longitude directly',
        },
        { status: 422 },
      )
    }

    const updated = await payload.updateGlobal({
      slug: 'delivery-settings',
      data: {
        baseLabel: body.label?.trim() || 'Base of operations',
        baseAddress: address,
        baseLatitude: coordinates.lat,
        baseLongitude: coordinates.lng,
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
