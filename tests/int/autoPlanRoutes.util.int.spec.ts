import { describe, it, expect } from 'vitest'
import { sweepClusterOrders } from '@/utilities/autoPlanRoutes'

describe('sweepClusterOrders', () => {
  it('splits orders across drivers without exceeding any driver’s capacity', () => {
    const orders = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      // Spread stops around a circle so the sweep has real angular variety
      lat: 30 + Math.sin((index / 12) * Math.PI * 2) * 0.1,
      lng: -97 + Math.cos((index / 12) * Math.PI * 2) * 0.1,
      units: 10,
    }))

    const drivers = [
      { driverId: 1, capacity: 40 },
      { driverId: 2, capacity: 40 },
      { driverId: 3, capacity: 40 },
    ]

    const { assignments, unassignedOrderIds } = sweepClusterOrders(orders, drivers)

    expect(unassignedOrderIds).toEqual([])

    const assignedOrderIds = assignments.flatMap((assignment) => assignment.orderIds)
    expect(new Set(assignedOrderIds).size).toBe(orders.length)

    for (const assignment of assignments) {
      const driver = drivers.find((candidate) => candidate.driverId === assignment.driverId)!
      const totalUnits = assignment.orderIds.length * 10
      expect(totalUnits).toBeLessThanOrEqual(driver.capacity)
    }
  })

  it('leaves orders unassigned when total capacity is insufficient', () => {
    const orders = [
      { id: 1, lat: 30, lng: -97, units: 50 },
      { id: 2, lat: 30.01, lng: -97.01, units: 50 },
    ]
    const drivers = [{ driverId: 1, capacity: 40 }]

    const { assignments, unassignedOrderIds } = sweepClusterOrders(orders, drivers)

    expect(new Set(unassignedOrderIds)).toEqual(new Set([1, 2]))
    expect(assignments).toEqual([])
  })

  it('returns everything unassigned when there are no drivers', () => {
    const orders = [{ id: 1, lat: 30, lng: -97, units: 5 }]

    const { assignments, unassignedOrderIds } = sweepClusterOrders(orders, [])

    expect(assignments).toEqual([])
    expect(unassignedOrderIds).toEqual([1])
  })
})
