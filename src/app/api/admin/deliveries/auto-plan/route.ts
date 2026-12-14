import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'
import { sweepClusterOrders, type PlannableOrder } from '@/utilities/autoPlanRoutes'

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

    // Drivers already used on a route for this campaign are left alone so
    // auto-plan never disturbs routes someone has already built by hand.
    const existingRoutes = await payload.find({
      collection: 'delivery-routes',
      depth: 0,
      limit: 0,
      where: { campaign: { equals: campaignId } },
    })

    // A driver whose only routes are already "completed" is free again —
    // only an active (planning/ready) route keeps them off the auto-plan.
    const usedDriverIds = new Set(
      existingRoutes.docs
        .filter((route) => route.status !== 'completed')
        .map((route) => (typeof route.driver === 'object' ? route.driver?.id : route.driver))
        .filter((id): id is number => typeof id === 'number'),
    )

    const driversResult = await payload.find({
      collection: 'drivers',
      depth: 0,
      limit: 0,
      where: { active: { equals: true } },
    })

    const availableDrivers = driversResult.docs.filter((driver) => !usedDriverIds.has(driver.id))

    if (availableDrivers.length === 0) {
      return NextResponse.json({
        message: 'No available drivers — every active driver already has a route for this campaign',
        routesCreated: 0,
        ordersAssigned: 0,
        unassignedOrderIds: [],
      })
    }

    const ordersResult = await payload.find({
      collection: 'orders',
      depth: 1,
      limit: 0,
      where: {
        and: [
          { campaign: { equals: campaignId } },
          { type: { equals: 'product_order' } },
          { deliveryRoute: { exists: false } },
        ],
      },
    })

    const plannableOrders: PlannableOrder[] = []
    const skippedUngeocoded: number[] = []

    for (const order of ordersResult.docs) {
      const customer = typeof order.customer === 'object' ? order.customer : null
      const lat = customer?.latitude
      const lng = customer?.longitude

      if (typeof lat !== 'number' || typeof lng !== 'number') {
        skippedUngeocoded.push(order.id)
        continue
      }

      plannableOrders.push({
        id: order.id,
        lat,
        lng,
        units: order.totalProductCount ?? 0,
      })
    }

    if (plannableOrders.length === 0) {
      return NextResponse.json({
        message: 'No geocoded, unassigned orders to plan — run geocoding first',
        routesCreated: 0,
        ordersAssigned: 0,
        unassignedOrderIds: skippedUngeocoded,
      })
    }

    const { assignments, unassignedOrderIds } = sweepClusterOrders(
      plannableOrders,
      availableDrivers.map((driver) => ({ driverId: driver.id, capacity: driver.capacity })),
    )

    let ordersAssigned = 0

    for (const assignment of assignments) {
      const driver = availableDrivers.find((candidate) => candidate.id === assignment.driverId)
      if (!driver) continue

      const newRoute = await payload.create({
        collection: 'delivery-routes',
        data: {
          name: `Auto Route – ${driver.name}`,
          campaign: campaignId,
          driver: driver.id,
          status: 'planning',
        },
        overrideAccess: false,
        user,
      })

      // One update per stop (not a bulk update) so each keeps its position in
      // the sweep order instead of all landing on the same stopOrder.
      for (let index = 0; index < assignment.orderIds.length; index += 1) {
        await payload.update({
          id: assignment.orderIds[index],
          collection: 'orders',
          data: { deliveryRoute: newRoute.id, stopOrder: index },
          overrideAccess: false,
          user,
        })
      }

      ordersAssigned += assignment.orderIds.length
    }

    return NextResponse.json({
      routesCreated: assignments.length,
      ordersAssigned,
      unassignedOrderIds: [...unassignedOrderIds, ...skippedUngeocoded],
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to auto-plan routes'
    payload.logger.error({ err: error, message })
    return NextResponse.json({ message }, { status: 500 })
  }
}
