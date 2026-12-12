import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'
import { geocodeAddressesWithConcurrency } from '@/utilities/geocodeAddress'
import type { Customer } from '@/payload-types'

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
      return NextResponse.json({ message: 'Campaign is required' }, { status: 400 })
    }

    const orders = await payload.find({
      collection: 'orders',
      depth: 0,
      limit: 0,
      where: {
        campaign: { equals: campaignId },
      },
      select: { customer: true },
    })

    const customerIds = Array.from(
      new Set(
        orders.docs
          .map((order) =>
            typeof order.customer === 'object' && order.customer !== null
              ? order.customer.id
              : order.customer,
          )
          .filter((id): id is number => typeof id === 'number'),
      ),
    )

    if (customerIds.length === 0) {
      return NextResponse.json({ geocoded: 0, failed: 0, failedAddresses: [] })
    }

    const customersToGeocode = await payload.find({
      collection: 'customers',
      depth: 0,
      limit: 0,
      where: {
        and: [
          { id: { in: customerIds } },
          { geocodeStatus: { not_equals: 'success' } },
        ],
      },
    })

    let geocoded = 0
    let failed = 0
    const failedAddresses: { id: number | string; address: string }[] = []

    await geocodeAddressesWithConcurrency<Customer>(
      customersToGeocode.docs,
      (customer) => ({
        address: customer.address,
        address2: customer.address2,
        city: customer.city,
        state: customer.state,
        zip: customer.zip,
      }),
      async (customer, result) => {
        if (result) {
          geocoded += 1
          await payload.update({
            collection: 'customers',
            id: customer.id,
            data: {
              latitude: result.lat,
              longitude: result.lng,
              geocodeStatus: 'success',
              geocodedAt: new Date().toISOString(),
            },
            overrideAccess: false,
            user,
          })
        } else {
          failed += 1
          failedAddresses.push({
            id: customer.id,
            address: [customer.address, customer.city, customer.state, customer.zip]
              .filter(Boolean)
              .join(', '),
          })
          await payload.update({
            collection: 'customers',
            id: customer.id,
            data: {
              geocodeStatus: 'failed',
              geocodedAt: new Date().toISOString(),
            },
            overrideAccess: false,
            user,
          })
        }
      },
    )

    return NextResponse.json({ geocoded, failed, failedAddresses })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to geocode customers'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
