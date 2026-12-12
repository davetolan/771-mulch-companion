export type PlannableOrder = {
  id: number
  lat: number
  lng: number
  units: number
}

export type AvailableDriver = {
  driverId: number
  capacity: number
}

export type RouteAssignment = {
  driverId: number
  orderIds: number[]
}

export type AutoPlanResult = {
  assignments: RouteAssignment[]
  unassignedOrderIds: number[]
}

// Classic "sweep" heuristic for capacity-constrained vehicle routing: sort
// stops by angle around the centroid of all stops, then walk that sweep
// filling one driver's capacity at a time. Since the sweep order is angular,
// each driver ends up with a contiguous geographic wedge rather than
// scattered stops — a simple, explainable stand-in for full route
// optimization (not a shortest-path/TSP solver).
export function sweepClusterOrders(
  orders: PlannableOrder[],
  drivers: AvailableDriver[],
): AutoPlanResult {
  if (orders.length === 0 || drivers.length === 0) {
    return { assignments: [], unassignedOrderIds: orders.map((order) => order.id) }
  }

  const centerLat = orders.reduce((sum, order) => sum + order.lat, 0) / orders.length
  const centerLng = orders.reduce((sum, order) => sum + order.lng, 0) / orders.length
  const latRad = (centerLat * Math.PI) / 180

  const sortedOrders = [...orders].sort((a, b) => {
    const angleA = Math.atan2((a.lng - centerLng) * Math.cos(latRad), a.lat - centerLat)
    const angleB = Math.atan2((b.lng - centerLng) * Math.cos(latRad), b.lat - centerLat)
    return angleA - angleB
  })

  // Biggest trailers take the biggest wedges first
  const sortedDrivers = [...drivers].sort((a, b) => b.capacity - a.capacity)

  const assignments: RouteAssignment[] = sortedDrivers.map((driver) => ({
    driverId: driver.driverId,
    orderIds: [],
  }))
  const remainingCapacity = new Map(sortedDrivers.map((driver) => [driver.driverId, driver.capacity]))
  const unassignedOrderIds: number[] = []

  // No backtracking once we move past a driver (standard for the sweep
  // heuristic) — any capacity left on a skipped driver is abandoned in
  // favor of keeping each driver's stops a contiguous geographic wedge.
  let driverIndex = 0

  for (const order of sortedOrders) {
    while (
      driverIndex < sortedDrivers.length &&
      (remainingCapacity.get(sortedDrivers[driverIndex].driverId) ?? 0) < order.units
    ) {
      driverIndex += 1
    }

    if (driverIndex >= sortedDrivers.length) {
      unassignedOrderIds.push(order.id)
      continue
    }

    const driver = sortedDrivers[driverIndex]
    const capacityLeft = remainingCapacity.get(driver.driverId) ?? 0

    assignments[driverIndex].orderIds.push(order.id)
    remainingCapacity.set(driver.driverId, capacityLeft - order.units)
  }

  return {
    assignments: assignments.filter((assignment) => assignment.orderIds.length > 0),
    unassignedOrderIds,
  }
}
