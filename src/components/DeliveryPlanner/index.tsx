'use client'

import dynamic from 'next/dynamic'
import React, { useEffect, useMemo, useState } from 'react'

import './index.scss'

import type { MapBasePoint, MapOrder } from './DeliveryMap'

const DeliveryMap = dynamic(() => import('./DeliveryMap'), {
  loading: () => <p>Loading map…</p>,
  ssr: false,
})

const baseClass = 'delivery-planner'

type CampaignOption = {
  id: number
  name: string
  season?: string | null
  active?: boolean | null
}

type BoardCustomer = {
  id: number
  name: string
  address: string
  address2: string | null
  city: string
  state: string | null
  zip: string
  phoneNumber: string
  latitude: number | null
  longitude: number | null
  geocodeStatus: 'pending' | 'success' | 'failed'
}

type BoardOrderItem = { productName: string; count: number }

type BoardOrder = {
  id: number
  delivered: boolean
  deliveryInstructions: string | null
  deliveryRoute: number | null
  stopOrder: number
  totalProductCount: number
  items: BoardOrderItem[]
  scout: { id: number; displayName: string } | null
  customer: BoardCustomer | null
}

type BoardDriver = {
  id: number
  name: string
  phone: string
  capacity: number
  mapPreference: 'apple' | 'google' | 'waze'
}

type BoardRoute = {
  id: number
  name: string
  color: string | null
  status: 'planning' | 'ready' | 'completed'
  shareToken: string
  driver: BoardDriver | null
}

type BoardData = {
  orders: BoardOrder[]
  routes: BoardRoute[]
  drivers: BoardDriver[]
  excludedCount: number
}

type BaseLocation = {
  baseLabel: string | null
  baseAddress: string | null
  baseLatitude: number | null
  baseLongitude: number | null
}

type GeocodeResult = {
  geocoded: number
  failed: number
  failedAddresses: { id: number | string; address: string }[]
  message?: string
}

type AutoPlanResult = {
  routesCreated: number
  ordersAssigned: number
  unassignedOrderIds: number[]
  message?: string
}

const UNASSIGNED_COLOR = '#9ca3af'
// Deliberately darker than UNASSIGNED_COLOR (used elsewhere as a muted
// fallback, e.g. a route card's color dot) so an unassigned stop's pin
// stands out more on the map, not less.
const UNASSIGNED_PIN_COLOR = '#000000'

function itemsSummary(items: BoardOrderItem[]) {
  return items.map((item) => `${item.productName} x${item.count}`).join(', ')
}

const DeliveryPlanner: React.FC = () => {
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([])
  const [campaignId, setCampaignId] = useState<number | null>(null)

  const [board, setBoard] = useState<BoardData>({ orders: [], routes: [], drivers: [], excludedCount: 0 })
  const [boardLoading, setBoardLoading] = useState(false)
  const [boardError, setBoardError] = useState<string | null>(null)

  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set())
  const [assigningRouteId, setAssigningRouteId] = useState<number | null>(null)
  const [reorderingRouteId, setReorderingRouteId] = useState<number | null>(null)

  // Reordering edits a route's stop order locally — up/down and typed
  // positions only touch this draft — until "Save order" sends the whole
  // batch at once, instead of committing each move to the server as it
  // happens.
  const [draftOrderIds, setDraftOrderIds] = useState<Record<number, number[]>>({})

  const [newRouteName, setNewRouteName] = useState('')
  const [newRouteDriverId, setNewRouteDriverId] = useState('')
  const [creatingRoute, setCreatingRoute] = useState(false)

  const [geocoding, setGeocoding] = useState(false)
  const [geocodeResult, setGeocodeResult] = useState<GeocodeResult | null>(null)

  const [autoPlanning, setAutoPlanning] = useState(false)
  const [autoPlanResult, setAutoPlanResult] = useState<AutoPlanResult | null>(null)

  const [resetting, setResetting] = useState(false)

  const [copiedRouteId, setCopiedRouteId] = useState<number | null>(null)
  const [copyLinkErrorRouteId, setCopyLinkErrorRouteId] = useState<number | null>(null)
  const [hideDelivered, setHideDelivered] = useState(false)
  const [updatingStatusRouteId, setUpdatingStatusRouteId] = useState<number | null>(null)
  const [archivingRouteId, setArchivingRouteId] = useState<number | null>(null)
  const [unassignedSearch, setUnassignedSearch] = useState('')
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const [baseLocation, setBaseLocation] = useState<BaseLocation | null>(null)
  const [baseLabelInput, setBaseLabelInput] = useState('Base of operations')
  const [baseAddressInput, setBaseAddressInput] = useState('')
  const [baseLatInput, setBaseLatInput] = useState('')
  const [baseLngInput, setBaseLngInput] = useState('')
  const [savingBaseLocation, setSavingBaseLocation] = useState(false)
  const [baseLocationError, setBaseLocationError] = useState<string | null>(null)

  useEffect(() => {
    const loadBaseLocation = async () => {
      const response = await fetch('/api/admin/deliveries/base-location', {
        credentials: 'include',
      })
      const payload = (await response.json()) as BaseLocation & { message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to load base location')
      }

      setBaseLocation(payload)
      setBaseLabelInput(payload.baseLabel || 'Base of operations')
      setBaseAddressInput(payload.baseAddress || '')
      setBaseLatInput(payload.baseLatitude != null ? String(payload.baseLatitude) : '')
      setBaseLngInput(payload.baseLongitude != null ? String(payload.baseLongitude) : '')
    }

    loadBaseLocation().catch((error) => {
      setBaseLocationError(error instanceof Error ? error.message : 'Unable to load base location')
    })
  }, [])

  const handleSaveBaseLocation = async () => {
    if (!baseAddressInput.trim()) return

    setSavingBaseLocation(true)
    setBaseLocationError(null)

    // Optional manual override — the free geocoder doesn't have every
    // address (e.g. one past the end of its range data for a long road),
    // so coordinates looked up elsewhere (like Google Maps) can be pasted
    // in directly instead.
    const latitude = baseLatInput.trim() ? Number(baseLatInput) : undefined
    const longitude = baseLngInput.trim() ? Number(baseLngInput) : undefined

    try {
      const response = await fetch('/api/admin/deliveries/base-location', {
        body: JSON.stringify({ label: baseLabelInput, address: baseAddressInput, latitude, longitude }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as BaseLocation & { message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to save base location')
      }

      setBaseLocation(payload)
      setBaseLatInput(payload.baseLatitude != null ? String(payload.baseLatitude) : '')
      setBaseLngInput(payload.baseLongitude != null ? String(payload.baseLongitude) : '')
    } catch (error) {
      setBaseLocationError(error instanceof Error ? error.message : 'Unable to save base location')
    } finally {
      setSavingBaseLocation(false)
    }
  }

  useEffect(() => {
    const loadCampaigns = async () => {
      const response = await fetch('/api/campaigns?limit=100&sort=-saleStartDate', {
        credentials: 'include',
      })
      const payload = (await response.json()) as { docs?: CampaignOption[]; message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to load campaigns')
      }

      const docs = payload.docs || []
      setCampaigns(docs)

      if (docs.length > 0) {
        const active = docs.find((campaign) => campaign.active)
        setCampaignId(active?.id ?? docs[0].id)
      }
    }

    loadCampaigns().catch((error) => {
      setBoardError(error instanceof Error ? error.message : 'Unable to load campaigns')
    })
  }, [])

  const loadBoard = async (id: number) => {
    setBoardLoading(true)
    setBoardError(null)

    try {
      const response = await fetch(`/api/admin/deliveries/board-data?campaignId=${id}`, {
        credentials: 'include',
      })
      const payload = (await response.json()) as BoardData & { message?: string }

      if (!response.ok) {
        throw new Error((payload as { message?: string }).message || 'Unable to load deliveries')
      }

      setBoard(payload)
      setSelectedOrderIds(new Set())
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to load deliveries')
    } finally {
      setBoardLoading(false)
    }
  }

  useEffect(() => {
    if (campaignId) {
      loadBoard(campaignId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId])

  const routeColorById = useMemo(() => {
    const map = new Map<number, string>()
    board.routes.forEach((route) => map.set(route.id, route.color || UNASSIGNED_COLOR))
    return map
  }, [board.routes])

  const unassignedOrders = useMemo(
    () =>
      board.orders
        .filter((order) => order.deliveryRoute == null)
        .sort((a, b) => (a.customer?.zip || '').localeCompare(b.customer?.zip || '')),
    [board.orders],
  )

  const filteredUnassignedOrders = useMemo(() => {
    const query = unassignedSearch.trim().toLowerCase()
    if (!query) return unassignedOrders

    return unassignedOrders.filter((order) => {
      const customer = order.customer
      if (!customer) return false
      const haystack = `${customer.name} ${customer.address} ${customer.city} ${customer.zip}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [unassignedOrders, unassignedSearch])

  const allFilteredSelected =
    filteredUnassignedOrders.length > 0 &&
    filteredUnassignedOrders.every((order) => selectedOrderIds.has(order.id))

  const toggleSelectAllFiltered = () => {
    setSelectedOrderIds((previous) => {
      if (allFilteredSelected) {
        const next = new Set(previous)
        filteredUnassignedOrders.forEach((order) => next.delete(order.id))
        return next
      }

      const next = new Set(previous)
      filteredUnassignedOrders.forEach((order) => next.add(order.id))
      return next
    })
  }

  const ordersByRoute = useMemo(() => {
    const map = new Map<number, BoardOrder[]>()
    for (const order of board.orders) {
      if (order.deliveryRoute == null) continue
      const list = map.get(order.deliveryRoute) || []
      list.push(order)
      map.set(order.deliveryRoute, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.stopOrder - b.stopOrder)
    }
    return map
  }, [board.orders])

  const orderById = useMemo(() => {
    const map = new Map<number, BoardOrder>()
    for (const order of board.orders) {
      map.set(order.id, order)
    }
    return map
  }, [board.orders])

  // The order shown while editing: the pending draft reorder for a route
  // if there is one, reconciled against the server's current stops (so a
  // stop that got assigned/unassigned/archived mid-edit doesn't vanish or
  // get stuck), otherwise just the server's order.
  const displayOrdersByRoute = useMemo(() => {
    const map = new Map<number, BoardOrder[]>()

    for (const [routeId, orders] of ordersByRoute.entries()) {
      const draft = draftOrderIds[routeId]

      if (!draft) {
        map.set(routeId, orders)
        continue
      }

      const serverIds = orders.map((order) => order.id)
      const serverIdSet = new Set(serverIds)
      const reconciled = draft.filter((id) => serverIdSet.has(id))

      for (const id of serverIds) {
        if (!reconciled.includes(id)) reconciled.push(id)
      }

      map.set(
        routeId,
        reconciled
          .map((id) => orderById.get(id))
          .filter((order): order is BoardOrder => Boolean(order)),
      )
    }

    return map
  }, [ordersByRoute, draftOrderIds, orderById])

  // Position of each order within its route's stop order, so the map can
  // show "which stop is this" instead of just an unordered colored dot.
  const stopNumberByOrderId = useMemo(() => {
    const map = new Map<number, number>()
    for (const list of displayOrdersByRoute.values()) {
      list.forEach((order, index) => map.set(order.id, index + 1))
    }
    return map
  }, [ordersByRoute])

  const mapOrders: MapOrder[] = useMemo(
    () =>
      board.orders
        .filter(
          (order) =>
            order.customer &&
            typeof order.customer.latitude === 'number' &&
            typeof order.customer.longitude === 'number' &&
            (!hideDelivered || !order.delivered),
        )
        .map((order) => ({
          id: order.id,
          customerName: order.customer!.name,
          address: order.customer!.address,
          city: order.customer!.city,
          zip: order.customer!.zip,
          lat: order.customer!.latitude as number,
          lng: order.customer!.longitude as number,
          color:
            order.deliveryRoute != null
              ? routeColorById.get(order.deliveryRoute) || UNASSIGNED_COLOR
              : UNASSIGNED_PIN_COLOR,
          routeId: order.deliveryRoute ?? null,
          stopNumber: stopNumberByOrderId.get(order.id) ?? null,
          units: order.totalProductCount,
          selected: selectedOrderIds.has(order.id),
          delivered: order.delivered,
          itemsSummary: itemsSummary(order.items),
        })),
    [board.orders, routeColorById, selectedOrderIds, hideDelivered, stopNumberByOrderId],
  )

  const basePoint: MapBasePoint | null = useMemo(() => {
    if (baseLocation?.baseLatitude == null || baseLocation?.baseLongitude == null) return null

    return {
      label: baseLocation.baseLabel || 'Base of operations',
      lat: baseLocation.baseLatitude,
      lng: baseLocation.baseLongitude,
    }
  }, [baseLocation])

  const handleAreaSelect = (orderIds: number[]) => {
    setSelectedOrderIds(new Set(orderIds))
  }

  // So the selection bar can show how many bags are selected, not just how
  // many orders — that's the number that actually matters for fitting a
  // selection onto a route within its capacity.
  const selectedBagCount = useMemo(
    () =>
      board.orders.reduce(
        (sum, order) => (selectedOrderIds.has(order.id) ? sum + order.totalProductCount : sum),
        0,
      ),
    [board.orders, selectedOrderIds],
  )

  const toggleOrder = (orderId: number) => {
    setSelectedOrderIds((previous) => {
      const next = new Set(previous)
      if (next.has(orderId)) {
        next.delete(orderId)
      } else {
        next.add(orderId)
      }
      return next
    })
  }

  const handleAssign = async (routeId: number | null, orderIds?: number[]) => {
    const idsToAssign = orderIds ?? Array.from(selectedOrderIds)
    if (idsToAssign.length === 0 || !campaignId) return

    setAssigningRouteId(routeId)
    setActionMessage(null)

    try {
      const response = await fetch('/api/admin/deliveries/assign', {
        body: JSON.stringify({
          orderIds: idsToAssign,
          deliveryRouteId: routeId,
        }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to assign orders')
      }

      const count = idsToAssign.length
      setActionMessage(
        routeId == null
          ? `Unassigned ${count} order${count === 1 ? '' : 's'}.`
          : `Assigned ${count} order${count === 1 ? '' : 's'}.`,
      )
      setTimeout(() => setActionMessage(null), 4000)
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to assign orders')
    } finally {
      setAssigningRouteId(null)
    }
  }

  // Sends a route's whole stop order in one request. Returns whether it
  // succeeded, so a caller holding a pending draft only clears it once the
  // server has actually confirmed the save.
  const submitReorder = async (routeId: number, orderedOrderIds: number[]): Promise<boolean> => {
    if (!campaignId) return false

    setReorderingRouteId(routeId)
    setBoardError(null)

    try {
      const response = await fetch('/api/admin/deliveries/reorder', {
        body: JSON.stringify({ orderedOrderIds }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to reorder stops')
      }

      await loadBoard(campaignId)
      return true
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to reorder stops')
      return false
    } finally {
      setReorderingRouteId(null)
    }
  }

  // Up/down and typed positions only edit this route's pending draft — see
  // draftOrderIds — nothing reaches the server until "Save order".
  const handleReorder = (routeId: number, orderId: number, direction: 'up' | 'down') => {
    const currentIds = (displayOrdersByRoute.get(routeId) || []).map((order) => order.id)
    const index = currentIds.indexOf(orderId)
    const swapWith = direction === 'up' ? index - 1 : index + 1

    if (index === -1 || swapWith < 0 || swapWith >= currentIds.length) return

    const next = [...currentIds]
    ;[next[index], next[swapWith]] = [next[swapWith], next[index]]

    setDraftOrderIds((previous) => ({ ...previous, [routeId]: next }))
  }

  // Lets a stop jump straight to a typed position instead of nudging one
  // spot at a time — handy for moving a stop several places in one go.
  // Also draft-only; see handleReorder.
  const handleMoveToPosition = (routeId: number, orderId: number, targetPosition: number) => {
    const currentIds = (displayOrdersByRoute.get(routeId) || []).map((order) => order.id)
    const fromIndex = currentIds.indexOf(orderId)

    if (fromIndex === -1 || Number.isNaN(targetPosition)) return

    const toIndex = Math.min(Math.max(Math.trunc(targetPosition) - 1, 0), currentIds.length - 1)

    if (toIndex === fromIndex) return

    const next = [...currentIds]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)

    setDraftOrderIds((previous) => ({ ...previous, [routeId]: next }))
  }

  const handleSaveOrder = async (routeId: number) => {
    const orderedOrderIds = draftOrderIds[routeId]
    if (!orderedOrderIds) return

    const succeeded = await submitReorder(routeId, orderedOrderIds)
    if (!succeeded) return

    setDraftOrderIds((previous) => {
      const next = { ...previous }
      delete next[routeId]
      return next
    })
  }

  const handleDiscardOrder = (routeId: number) => {
    setDraftOrderIds((previous) => {
      const next = { ...previous }
      delete next[routeId]
      return next
    })
  }

  const handleCreateRoute = async () => {
    if (!newRouteName.trim() || !campaignId) return

    setCreatingRoute(true)

    try {
      const response = await fetch('/api/delivery-routes', {
        body: JSON.stringify({
          name: newRouteName.trim(),
          campaign: campaignId,
          driver: newRouteDriverId ? Number(newRouteDriverId) : undefined,
        }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { message?: string; errors?: { message: string }[] }

      if (!response.ok) {
        throw new Error(payload.errors?.[0]?.message || payload.message || 'Unable to create route')
      }

      setNewRouteName('')
      setNewRouteDriverId('')
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to create route')
    } finally {
      setCreatingRoute(false)
    }
  }

  const handleGeocode = async () => {
    if (!campaignId) return

    setGeocoding(true)
    setGeocodeResult(null)

    try {
      const response = await fetch('/api/admin/geocode-customers', {
        body: JSON.stringify({ campaignId }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as GeocodeResult

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to geocode customers')
      }

      setGeocodeResult(payload)
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to geocode customers')
    } finally {
      setGeocoding(false)
    }
  }

  const handleAutoPlan = async () => {
    if (!campaignId) return

    setAutoPlanning(true)
    setAutoPlanResult(null)

    try {
      const response = await fetch('/api/admin/deliveries/auto-plan', {
        body: JSON.stringify({ campaignId }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as AutoPlanResult

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to auto-plan routes')
      }

      setAutoPlanResult(payload)
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to auto-plan routes')
    } finally {
      setAutoPlanning(false)
    }
  }

  const handleResetDeliveries = async () => {
    if (!campaignId) return

    const confirmed = window.confirm(
      'Reset every order in this campaign back to unassigned, not delivered, and not archived? Routes stay in place, but all stop assignments and delivery progress are cleared. This cannot be undone.',
    )
    if (!confirmed) return

    setResetting(true)
    setBoardError(null)
    setActionMessage(null)

    try {
      const response = await fetch('/api/admin/deliveries/reset', {
        body: JSON.stringify({ campaignId }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { reset?: number; message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to reset deliveries')
      }

      setActionMessage(`Reset ${payload.reset ?? 0} orders.`)
      setSelectedOrderIds(new Set())
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to reset deliveries')
    } finally {
      setResetting(false)
    }
  }

  const handleStatusChange = async (routeId: number, status: BoardRoute['status']) => {
    if (!campaignId) return

    setUpdatingStatusRouteId(routeId)

    try {
      const response = await fetch('/api/admin/deliveries/route-status', {
        body: JSON.stringify({ routeId, status }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to update route status')
      }

      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to update route status')
    } finally {
      setUpdatingStatusRouteId(null)
    }
  }

  const handleCopyLink = async (route: BoardRoute) => {
    const url = `${window.location.origin}/deliveries/${route.shareToken}`

    try {
      await navigator.clipboard.writeText(url)
      setCopiedRouteId(route.id)
      setCopyLinkErrorRouteId(null)
      setTimeout(() => setCopiedRouteId(null), 2000)
    } catch {
      setCopyLinkErrorRouteId(route.id)
      setTimeout(() => setCopyLinkErrorRouteId(null), 4000)
    }
  }

  const handleArchiveDelivered = async (routeId: number) => {
    if (!campaignId) return

    setArchivingRouteId(routeId)
    setBoardError(null)

    try {
      const response = await fetch('/api/admin/deliveries/archive', {
        body: JSON.stringify({ routeId }),
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const payload = (await response.json()) as { archived?: number; message?: string }

      if (!response.ok) {
        throw new Error(payload.message || 'Unable to archive delivered orders')
      }

      setActionMessage(
        `Archived ${payload.archived ?? 0} delivered order${payload.archived === 1 ? '' : 's'}.`,
      )
      setTimeout(() => setActionMessage(null), 4000)
      await loadBoard(campaignId)
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : 'Unable to archive delivered orders')
    } finally {
      setArchivingRouteId(null)
    }
  }

  const ungeocodedCount = board.orders.filter(
    (order) => order.customer && order.customer.geocodeStatus !== 'success',
  ).length

  return (
    <main className={baseClass}>
      <h1>Delivery Route Planner</h1>
      <p>
        Group orders by area, assign them to a driver&apos;s route without overloading their
        trailer, and get each driver a shareable link with everything they need to deliver.
      </p>

      <div className={`${baseClass}__base-location`}>
        <h2>Base of operations</h2>
        <p>
          {baseLocation?.baseLatitude != null && baseLocation?.baseLongitude != null
            ? `Marked on the map at ${baseLocation.baseAddress}.`
            : "Not set yet — add an address so it shows on the map while you're planning."}
        </p>
        <label>
          <span>Label</span>
          <input
            onChange={(event) => setBaseLabelInput(event.target.value)}
            placeholder="Base of operations"
            type="text"
            value={baseLabelInput}
          />
        </label>
        <label>
          <span>Address</span>
          <input
            onChange={(event) => setBaseAddressInput(event.target.value)}
            placeholder="123 Main St, Anytown, ST 12345"
            type="text"
            value={baseAddressInput}
          />
        </label>
        <label>
          <span>Latitude (optional)</span>
          <input
            onChange={(event) => setBaseLatInput(event.target.value)}
            placeholder="leave blank to geocode the address"
            step="any"
            type="number"
            value={baseLatInput}
          />
        </label>
        <label>
          <span>Longitude (optional)</span>
          <input
            onChange={(event) => setBaseLngInput(event.target.value)}
            placeholder="leave blank to geocode the address"
            step="any"
            type="number"
            value={baseLngInput}
          />
        </label>
        <button
          disabled={savingBaseLocation || !baseAddressInput.trim()}
          onClick={handleSaveBaseLocation}
          type="button"
        >
          {savingBaseLocation ? 'Saving…' : 'Save base location'}
        </button>
        {baseLocationError && (
          <p className={`${baseClass}__base-location-error`}>
            {baseLocationError} If you know the coordinates (e.g. from a right-click on Google
            Maps), enter them above instead of relying on the address lookup.
          </p>
        )}
      </div>

      <div className={`${baseClass}__toolbar`}>
        <label>
          <span>Campaign</span>
          <select
            onChange={(event) => setCampaignId(Number(event.target.value))}
            value={campaignId ?? ''}
          >
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name}
                {campaign.season ? ` (${campaign.season})` : ''}
              </option>
            ))}
          </select>
        </label>

        <button disabled={geocoding || !campaignId} onClick={handleGeocode} type="button">
          {geocoding ? 'Geocoding…' : `Geocode addresses${ungeocodedCount ? ` (${ungeocodedCount})` : ''}`}
        </button>

        <button disabled={autoPlanning || !campaignId} onClick={handleAutoPlan} type="button">
          {autoPlanning ? 'Auto-planning…' : 'Auto-plan remaining'}
        </button>

        <button
          className={`${baseClass}__reset-button`}
          disabled={resetting || !campaignId}
          onClick={handleResetDeliveries}
          title="Unassigns, un-delivers, and un-archives every order in this campaign. Routes stay in place."
          type="button"
        >
          {resetting ? 'Resetting…' : 'Reset all deliveries'}
        </button>

        <label className={`${baseClass}__hide-delivered`}>
          <input
            checked={hideDelivered}
            onChange={(event) => setHideDelivered(event.target.checked)}
            type="checkbox"
          />
          <span>Hide delivered stops on map</span>
        </label>
      </div>

      {board.excludedCount > 0 && (
        <p className={`${baseClass}__excluded-note`}>
          {board.excludedCount} address{board.excludedCount === 1 ? '' : 'es'} marked &ldquo;not
          delivered&rdquo; {board.excludedCount === 1 ? 'is' : 'are'} hidden from the map and
          unavailable for routing.
        </p>
      )}

      {geocodeResult && (
        <div className={`${baseClass}__geocode-result`}>
          Geocoded {geocodeResult.geocoded}, failed {geocodeResult.failed}.
          {geocodeResult.failedAddresses.length > 0 && (
            <ul>
              {geocodeResult.failedAddresses.map((failure) => (
                <li key={failure.id}>
                  <a href={`/admin/collections/customers/${failure.id}`} rel="noreferrer" target="_blank">
                    {failure.address}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {autoPlanResult && (
        <div className={`${baseClass}__geocode-result`}>
          {autoPlanResult.message ||
            `Created ${autoPlanResult.routesCreated} route${
              autoPlanResult.routesCreated === 1 ? '' : 's'
            }, assigned ${autoPlanResult.ordersAssigned} order${
              autoPlanResult.ordersAssigned === 1 ? '' : 's'
            }.`}
          {autoPlanResult.unassignedOrderIds.length > 0 && (
            <p>
              {autoPlanResult.unassignedOrderIds.length} order
              {autoPlanResult.unassignedOrderIds.length === 1 ? '' : 's'} couldn&apos;t be placed
              (not geocoded, or no driver had room) — assign {autoPlanResult.unassignedOrderIds.length === 1 ? 'it' : 'them'}{' '}
              manually below.
            </p>
          )}
        </div>
      )}

      {boardError && <div className={`${baseClass}__error`}>{boardError}</div>}
      {actionMessage && <div className={`${baseClass}__action-message`}>{actionMessage}</div>}
      {boardLoading && <p>Loading…</p>}

      <div className={`${baseClass}__body`}>
        <div className={`${baseClass}__map-column`}>
          <DeliveryMap
            basePoint={basePoint}
            fitKey={campaignId}
            onAreaSelect={handleAreaSelect}
            onToggleOrder={toggleOrder}
            orders={mapOrders}
          />

          <h2>
            Unassigned orders ({filteredUnassignedOrders.length}
            {unassignedSearch.trim() ? ` of ${unassignedOrders.length}` : ''})
          </h2>

          <div className={`${baseClass}__unassigned-controls`}>
            <input
              onChange={(event) => setUnassignedSearch(event.target.value)}
              placeholder="Search name, address, or zip…"
              type="text"
              value={unassignedSearch}
            />
            <label>
              <input
                checked={allFilteredSelected}
                disabled={filteredUnassignedOrders.length === 0}
                onChange={toggleSelectAllFiltered}
                type="checkbox"
              />
              Select all{unassignedSearch.trim() ? ' shown' : ''}
            </label>
          </div>

          <ul className={`${baseClass}__order-list`}>
            {filteredUnassignedOrders.map((order) => (
              <li key={order.id}>
                <label>
                  <input
                    checked={selectedOrderIds.has(order.id)}
                    onChange={() => toggleOrder(order.id)}
                    type="checkbox"
                  />
                  <strong>{order.customer?.name || 'Unknown customer'}</strong>{' '}
                  {order.customer ? `${order.customer.address}, ${order.customer.city} ${order.customer.zip}` : ''}
                  {order.customer?.geocodeStatus !== 'success' && (
                    <span className={`${baseClass}__badge`}> not geocoded</span>
                  )}
                  <br />
                  <span>{itemsSummary(order.items)}</span>
                </label>
              </li>
            ))}
            {filteredUnassignedOrders.length === 0 && unassignedOrders.length > 0 && (
              <li>No unassigned orders match &ldquo;{unassignedSearch}&rdquo;.</li>
            )}
          </ul>
        </div>

        <div className={`${baseClass}__routes-column`}>
          <div className={`${baseClass}__new-route`}>
            <h2>New delivery</h2>
            <label>
              <span>Name</span>
              <input
                onChange={(event) => setNewRouteName(event.target.value)}
                placeholder="Route 1 – Oakwood"
                type="text"
                value={newRouteName}
              />
            </label>
            <label>
              <span>Driver (optional)</span>
              <select
                onChange={(event) => setNewRouteDriverId(event.target.value)}
                value={newRouteDriverId}
              >
                <option value="">No driver yet</option>
                {board.drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} (capacity {driver.capacity})
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={creatingRoute || !newRouteName.trim()}
              onClick={handleCreateRoute}
              type="button"
            >
              {creatingRoute ? 'Creating…' : '+ New Delivery'}
            </button>
          </div>

          {selectedOrderIds.size > 0 && (
            <div className={`${baseClass}__selection-bar`}>
              {selectedOrderIds.size} order{selectedOrderIds.size === 1 ? '' : 's'} selected —{' '}
              {selectedBagCount} bag{selectedBagCount === 1 ? '' : 's'}
              <button onClick={() => handleAssign(null)} type="button">
                Unassign
              </button>
            </div>
          )}

          {board.routes.map((route) => {
            const routeOrders = ordersByRoute.get(route.id) || []
            const displayOrders = displayOrdersByRoute.get(route.id) || []
            const hasPendingReorder = draftOrderIds[route.id] != null
            const totalUnits = routeOrders.reduce((sum, order) => sum + order.totalProductCount, 0)
            const deliveredCount = routeOrders.filter((order) => order.delivered).length
            const capacity = route.driver?.capacity ?? null
            const percent = capacity ? Math.min(100, Math.round((totalUnits / capacity) * 100)) : null
            const overCapacity = capacity != null && totalUnits > capacity

            return (
              <div className={`${baseClass}__route-card`} key={route.id}>
                <div className={`${baseClass}__route-header`}>
                  <span
                    className={`${baseClass}__color-dot`}
                    style={{ backgroundColor: route.color || UNASSIGNED_COLOR }}
                  />
                  <strong>{route.name}</strong>
                  <select
                    aria-label={`Status for ${route.name}`}
                    className={`${baseClass}__status`}
                    disabled={updatingStatusRouteId === route.id}
                    onChange={(event) =>
                      handleStatusChange(route.id, event.target.value as BoardRoute['status'])
                    }
                    value={route.status}
                  >
                    <option value="planning">Planning</option>
                    <option value="ready">Ready</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <p>
                  {route.driver
                    ? `${route.driver.name} · ${route.driver.phone}`
                    : 'No driver assigned yet'}
                </p>

                <p>
                  {routeOrders.length} stop{routeOrders.length === 1 ? '' : 's'} · {totalUnits} unit
                  {totalUnits === 1 ? '' : 's'}
                  {capacity != null ? ` of ${capacity} capacity` : ''}
                  {overCapacity && (
                    <span className={`${baseClass}__over-badge`}>
                      {' '}
                      over by {totalUnits - (capacity as number)}
                    </span>
                  )}
                </p>

                {percent != null && (
                  <div className={`${baseClass}__capacity-bar`}>
                    <div
                      className={`${baseClass}__capacity-bar-fill${overCapacity ? ' is-over' : ''}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                )}

                <div className={`${baseClass}__route-actions`}>
                  <button
                    disabled={selectedOrderIds.size === 0 || assigningRouteId === route.id}
                    onClick={() => handleAssign(route.id)}
                    type="button"
                  >
                    {assigningRouteId === route.id
                      ? 'Assigning…'
                      : `Assign selected here (${selectedOrderIds.size} orders, ${selectedBagCount} bags)`}
                  </button>
                  <button onClick={() => handleCopyLink(route)} type="button">
                    {copiedRouteId === route.id
                      ? 'Link copied!'
                      : copyLinkErrorRouteId === route.id
                        ? "Couldn't copy — try again"
                        : 'Copy driver link'}
                  </button>
                  <button
                    disabled={deliveredCount === 0 || archivingRouteId === route.id}
                    onClick={() => handleArchiveDelivered(route.id)}
                    title="Hides delivered stops from this route and the driver link, so it stays clean for the next run — they aren't deleted"
                    type="button"
                  >
                    {archivingRouteId === route.id
                      ? 'Archiving…'
                      : `Archive delivered (${deliveredCount})`}
                  </button>
                </div>

                {hasPendingReorder && (
                  <div className={`${baseClass}__pending-reorder`}>
                    Order changed, not saved yet.
                    <button
                      disabled={reorderingRouteId === route.id}
                      onClick={() => handleSaveOrder(route.id)}
                      type="button"
                    >
                      {reorderingRouteId === route.id ? 'Saving…' : 'Save order'}
                    </button>
                    <button
                      disabled={reorderingRouteId === route.id}
                      onClick={() => handleDiscardOrder(route.id)}
                      type="button"
                    >
                      Discard
                    </button>
                  </div>
                )}

                {displayOrders.length > 0 && (
                  <ul className={`${baseClass}__order-list`}>
                    {displayOrders.map((order, index) => (
                      <li key={order.id}>
                        <input
                          aria-label={`Position of ${order.customer?.name || 'this stop'} (1 to ${displayOrders.length})`}
                          className={`${baseClass}__stop-number`}
                          defaultValue={index + 1}
                          disabled={reorderingRouteId === route.id}
                          key={`${order.id}-${index}`}
                          max={displayOrders.length}
                          min={1}
                          onBlur={(event) =>
                            handleMoveToPosition(route.id, order.id, Number(event.target.value))
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.currentTarget.blur()
                            }
                          }}
                          type="number"
                        />{' '}
                        <strong>{order.customer?.name || 'Unknown customer'}</strong>{' '}
                        {order.customer
                          ? `${order.customer.address}, ${order.customer.city} ${order.customer.zip}`
                          : ''}
                        {order.delivered && (
                          <span className={`${baseClass}__delivered-badge`}>✓ Delivered</span>
                        )}
                        <br />
                        <span>{itemsSummary(order.items)}</span>
                        <div className={`${baseClass}__stop-actions`}>
                          <button
                            aria-label={`Move ${order.customer?.name || 'this stop'} up`}
                            disabled={index === 0 || reorderingRouteId === route.id}
                            onClick={() => handleReorder(route.id, order.id, 'up')}
                            type="button"
                          >
                            ↑
                          </button>
                          <button
                            aria-label={`Move ${order.customer?.name || 'this stop'} down`}
                            disabled={index === displayOrders.length - 1 || reorderingRouteId === route.id}
                            onClick={() => handleReorder(route.id, order.id, 'down')}
                            type="button"
                          >
                            ↓
                          </button>
                          <button onClick={() => handleAssign(null, [order.id])} type="button">
                            Unassign
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </main>
  )
}

export default DeliveryPlanner
