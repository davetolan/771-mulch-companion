import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

export async function GET(request: Request) {
  const payload = await getPayload({ config })

  try {
    const { user } = await payload.auth({
      headers: new Headers(request.headers),
    })

    if (!user?.roles?.includes('admin')) {
      return NextResponse.json({ message: 'Admin access required' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const campaignId = Number(searchParams.get('campaignId'))

    if (!campaignId) {
      return NextResponse.json({ message: 'Campaign is required' }, { status: 400 })
    }

    const [ordersResult, routesResult, driversResult] = await Promise.all([
      payload.find({
        collection: 'orders',
        depth: 1,
        limit: 0,
        sort: 'stopOrder',
        where: {
          and: [
            { campaign: { equals: campaignId } },
            { type: { equals: 'product_order' } },
            { archived: { not_equals: true } },
          ],
        },
      }),
      payload.find({
        collection: 'delivery-routes',
        depth: 1,
        limit: 0,
        where: { campaign: { equals: campaignId } },
      }),
      payload.find({
        collection: 'drivers',
        depth: 0,
        limit: 0,
        where: { active: { equals: true } },
      }),
    ])

    const eligibleOrders = ordersResult.docs.filter((order) => {
      const customer = typeof order.customer === 'object' ? order.customer : null
      return !customer?.excludeFromDelivery
    })

    const orders = eligibleOrders.map((order) => {
      const customer = typeof order.customer === 'object' ? order.customer : null
      const scout = typeof order.scout === 'object' ? order.scout : null
      const deliveryRoute =
        typeof order.deliveryRoute === 'object' && order.deliveryRoute !== null
          ? order.deliveryRoute.id
          : order.deliveryRoute

      return {
        id: order.id,
        delivered: Boolean(order.delivered),
        deliveryInstructions: order.deliveryInstructions ?? null,
        deliveryRoute: deliveryRoute ?? null,
        stopOrder: order.stopOrder ?? 0,
        totalProductCount: order.totalProductCount ?? 0,
        items: (order.items ?? []).map((item) => ({
          productName:
            typeof item.product === 'object' && item.product !== null
              ? item.product.name
              : item.rallyUpProductName || 'Product',
          count: item.count,
        })),
        scout: scout ? { id: scout.id, displayName: scout.displayName } : null,
        customer: customer
          ? {
              id: customer.id,
              name: customer.name,
              address: customer.address,
              address2: customer.address2 ?? null,
              city: customer.city,
              state: customer.state ?? null,
              zip: customer.zip,
              phoneNumber: customer.phoneNumber,
              latitude: customer.latitude ?? null,
              longitude: customer.longitude ?? null,
              geocodeStatus: customer.geocodeStatus ?? 'pending',
            }
          : null,
      }
    })

    const routes = routesResult.docs.map((route) => {
      const driver = typeof route.driver === 'object' ? route.driver : null

      return {
        id: route.id,
        name: route.name,
        color: route.color ?? null,
        status: route.status,
        shareToken: route.shareToken,
        driver: driver
          ? {
              id: driver.id,
              capacity: driver.capacity,
              mapPreference: driver.mapPreference ?? 'apple',
              name: driver.name,
              phone: driver.phone,
            }
          : null,
      }
    })

    const drivers = driversResult.docs.map((driver) => ({
      id: driver.id,
      capacity: driver.capacity,
      mapPreference: driver.mapPreference ?? 'apple',
      name: driver.name,
      phone: driver.phone,
    }))

    const excludedCount = ordersResult.docs.length - eligibleOrders.length

    return NextResponse.json({ orders, routes, drivers, excludedCount })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load delivery board data'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
