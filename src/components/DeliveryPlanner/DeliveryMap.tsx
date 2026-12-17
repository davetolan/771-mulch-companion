'use client'

import 'leaflet/dist/leaflet.css'

import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'

// How close (in on-screen pixels) a click has to land to the first point of
// an in-progress shape to count as "close the shape" rather than "add
// another point" — a fixed pixel radius rather than a distance in meters,
// since it should feel the same regardless of zoom level.
const CLOSE_SHAPE_PIXEL_RADIUS = 12

export type MapOrder = {
  id: number
  customerName: string
  address: string
  city: string
  zip: string
  lat: number
  lng: number
  units: number
  color: string
  selected: boolean
  delivered: boolean
  itemsSummary: string
  routeId: number | null
  // This order's position in its route's stop order (1-based), or null if
  // it isn't on a route yet — shown on the pin and used to draw the route's
  // path, so it's visible on the map which stop comes before/after which.
  stopNumber: number | null
}

export type MapBasePoint = {
  label: string
  lat: number
  lng: number
}

const DELIVERED_COLOR = '#9ca3af'
const BASE_MARKER_COLOR = '#111827'

type LatLngTuple = [number, number]

const CONTINENTAL_US_CENTER: LatLngTuple = [39.8283, -98.5795]

const UNFIT = Symbol('unfit')

// Guards against a bad lat/lng (out of range, or non-finite) ever reaching
// Leaflet's bounds math — fitBounds/setView can spin effectively forever
// trying to fit a degenerate bounding box, freezing the tab.
function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
}

function FitBounds({ points, fitKey }: { points: LatLngTuple[]; fitKey: number | string | null }) {
  const map = useMap()
  // Fit once per campaign (or whatever fitKey identifies), the first time its
  // points become available, then leave the user's zoom/pan alone — without
  // this, every board reload (toggling delivered, reassigning, reordering)
  // would reset the view even though the campaign hasn't changed.
  const lastFitKeyRef = useRef<number | string | null | typeof UNFIT>(UNFIT)

  useEffect(() => {
    if (points.length === 0) return
    if (lastFitKeyRef.current === fitKey) return

    lastFitKeyRef.current = fitKey

    if (points.length === 1) {
      map.setView(points[0], 13)
      return
    }

    map.fitBounds(points, { padding: [32, 32] })
  }, [map, fitKey, points])

  return null
}

// Standard ray-casting point-in-polygon test — fine for a small, hand-drawn
// area like this (no need to account for geodesic curvature).
function isPointInPolygon(point: LatLngTuple, polygon: LatLngTuple[]): boolean {
  const [x, y] = point
  let inside = false

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersects) inside = !inside
  }

  return inside
}

function DrawControl({
  active,
  drawPoints,
  onAddPoint,
  onClose,
}: {
  active: boolean
  drawPoints: LatLngTuple[]
  onAddPoint: (point: LatLngTuple) => void
  onClose: () => void
}) {
  const map = useMap()

  useEffect(() => {
    if (active) {
      map.doubleClickZoom.disable()
    } else {
      map.doubleClickZoom.enable()
    }
  }, [active, map])

  useMapEvents({
    click(event) {
      if (!active) return

      // Clicking back on (near) the first point closes the shape, instead
      // of requiring a separate "Finish shape" click once you're done.
      if (drawPoints.length >= 3) {
        const clickPixel = map.latLngToContainerPoint(event.latlng)
        const firstPixel = map.latLngToContainerPoint(drawPoints[0])
        if (clickPixel.distanceTo(firstPixel) <= CLOSE_SHAPE_PIXEL_RADIUS) {
          onClose()
          return
        }
      }

      onAddPoint([event.latlng.lat, event.latlng.lng])
    },
  })

  return null
}

function makeIcon(
  color: string,
  selected: boolean,
  delivered: boolean,
  stopNumber: number | null,
  units: number,
) {
  // A stop already on a route shows its position in that route; one that
  // isn't yet shows its bag count instead, so it's visible while deciding
  // how to build a route (e.g. with the draw-area tool) without having to
  // open each pin's popup.
  const label = stopNumber != null ? String(stopNumber) : units > 0 ? String(units) : null
  const hasLabel = label != null
  const size = selected ? (hasLabel ? 26 : 22) : hasLabel ? 20 : 16

  if (delivered) {
    return L.divIcon({
      className: '',
      html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:${DELIVERED_COLOR};border:2px solid ${
        selected ? '#111827' : '#ffffff'
      };box-shadow:0 0 0 1px rgba(0,0,0,0.25);color:#ffffff;font-size:${Math.round(size * 0.65)}px;line-height:1;">✓</span>`,
      iconAnchor: [size / 2, size / 2],
      iconSize: [size, size],
    })
  }

  if (hasLabel) {
    return L.divIcon({
      className: '',
      html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid ${
        selected ? '#111827' : '#ffffff'
      };box-shadow:0 0 0 1px rgba(0,0,0,0.25);color:#ffffff;font-size:${Math.round(size * 0.55)}px;line-height:1;font-weight:600;">${label}</span>`,
      iconAnchor: [size / 2, size / 2],
      iconSize: [size, size],
    })
  }

  return L.divIcon({
    className: '',
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid ${
      selected ? '#111827' : '#ffffff'
    };box-shadow:0 0 0 1px rgba(0,0,0,0.25);"></span>`,
    iconAnchor: [size / 2, size / 2],
    iconSize: [size, size],
  })
}

// Square + house glyph, distinct from the round order pins, so it reads as
// "home base" rather than another stop at a glance.
function makeBaseIcon() {
  const size = 28

  return L.divIcon({
    className: '',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:6px;background:${BASE_MARKER_COLOR};border:2px solid #ffffff;box-shadow:0 0 0 1px rgba(0,0,0,0.35);color:#ffffff;font-size:${Math.round(size * 0.6)}px;line-height:1;">⌂</span>`,
    iconAnchor: [size / 2, size / 2],
    iconSize: [size, size],
  })
}

export default function DeliveryMap({
  orders,
  onToggleOrder,
  onAreaSelect,
  fitKey,
  basePoint,
}: {
  orders: MapOrder[]
  onToggleOrder: (orderId: number) => void
  onAreaSelect: (orderIds: number[]) => void
  // Identifies the dataset currently shown (e.g. the selected campaign) —
  // the map fits to its points once, then ignores further data updates.
  fitKey: number | string | null
  basePoint: MapBasePoint | null
}) {
  const [drawing, setDrawing] = useState(false)
  const [drawPoints, setDrawPoints] = useState<LatLngTuple[]>([])
  const [closedShape, setClosedShape] = useState<LatLngTuple[] | null>(null)
  const [areaSummary, setAreaSummary] = useState<{ count: number; units: number } | null>(null)

  // A base point outside the valid coordinate range (e.g. a mistyped
  // latitude/longitude) must never reach Leaflet — see isValidLatLng.
  const safeBasePoint = basePoint && isValidLatLng(basePoint.lat, basePoint.lng) ? basePoint : null

  const points = useMemo<LatLngTuple[]>(() => {
    const orderPoints = orders
      .filter((order) => isValidLatLng(order.lat, order.lng))
      .map<LatLngTuple>((order) => [order.lat, order.lng])
    return safeBasePoint ? [...orderPoints, [safeBasePoint.lat, safeBasePoint.lng]] : orderPoints
  }, [orders, safeBasePoint])

  // One path per route, connecting its stops in order, so a bad ordering
  // (a zigzag instead of a sensible loop) is visible at a glance.
  const routePaths = useMemo(() => {
    const byRoute = new Map<number, { color: string; stops: Array<{ position: LatLngTuple; stopNumber: number }> }>()

    for (const order of orders) {
      if (order.routeId == null || order.stopNumber == null) continue
      if (!isValidLatLng(order.lat, order.lng)) continue

      const entry = byRoute.get(order.routeId) ?? { color: order.color, stops: [] }
      entry.stops.push({ position: [order.lat, order.lng], stopNumber: order.stopNumber })
      byRoute.set(order.routeId, entry)
    }

    return Array.from(byRoute.entries()).map(([routeId, entry]) => ({
      routeId,
      color: entry.color,
      positions: entry.stops
        .sort((a, b) => a.stopNumber - b.stopNumber)
        .map((stop) => stop.position),
    }))
  }, [orders])

  const startDrawing = () => {
    setDrawing(true)
    setDrawPoints([])
    setClosedShape(null)
    setAreaSummary(null)
  }

  const cancelDrawing = () => {
    setDrawing(false)
    setDrawPoints([])
  }

  const undoLastPoint = () => {
    setDrawPoints((previous) => previous.slice(0, -1))
  }

  const clearShape = () => {
    setDrawing(false)
    setDrawPoints([])
    setClosedShape(null)
    setAreaSummary(null)
  }

  const finishDrawing = () => {
    if (drawPoints.length < 3) return

    const shape = drawPoints
    setClosedShape(shape)
    setDrawing(false)
    setDrawPoints([])

    const matched = orders.filter((order) => isPointInPolygon([order.lat, order.lng], shape))
    setAreaSummary({
      count: matched.length,
      units: matched.reduce((sum, order) => sum + order.units, 0),
    })
    onAreaSelect(matched.map((order) => order.id))
  }

  return (
    <div className="delivery-planner__map-wrapper">
      <MapContainer
        center={points[0] ?? CONTINENTAL_US_CENTER}
        scrollWheelZoom
        style={{ height: '480px', width: '100%' }}
        zoom={points.length ? 12 : 4}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds fitKey={fitKey} points={points} />
        <DrawControl
          active={drawing}
          drawPoints={drawPoints}
          onAddPoint={(point) => setDrawPoints((prev) => [...prev, point])}
          onClose={finishDrawing}
        />

        {drawPoints.length > 0 && (
          <Polyline
            pathOptions={{ color: '#2563eb', dashArray: '6 6' }}
            // Previews the implied closing edge back to the first point,
            // once there are enough points for it to mean anything.
            positions={drawPoints.length >= 3 ? [...drawPoints, drawPoints[0]] : drawPoints}
          />
        )}
        {drawing &&
          drawPoints.map((point, index) => (
            <CircleMarker
              center={point}
              // The first point is drawn larger and filled solid, as a
              // visual cue that clicking back on it closes the shape.
              key={index}
              pathOptions={{
                color: '#2563eb',
                fillColor: index === 0 ? '#2563eb' : '#ffffff',
                fillOpacity: 1,
                weight: 2,
              }}
              radius={index === 0 ? 7 : 5}
            />
          ))}
        {closedShape && (
          <Polygon
            pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 0.12 }}
            positions={closedShape}
          />
        )}

        {routePaths.map((path) => (
          <Polyline
            key={path.routeId}
            pathOptions={{ color: path.color, opacity: 0.6, weight: 3 }}
            positions={path.positions}
          />
        ))}

        {safeBasePoint && (
          <Marker icon={makeBaseIcon()} position={[safeBasePoint.lat, safeBasePoint.lng]} zIndexOffset={1000}>
            <Popup>
              <strong>{safeBasePoint.label}</strong>
            </Popup>
          </Marker>
        )}

        {orders.filter((order) => isValidLatLng(order.lat, order.lng)).map((order) => (
          <Marker
            eventHandlers={{ click: () => onToggleOrder(order.id) }}
            icon={makeIcon(order.color, order.selected, order.delivered, order.stopNumber, order.units)}
            key={order.id}
            position={[order.lat, order.lng]}
          >
            <Popup>
              <strong>
                {order.stopNumber != null && `Stop ${order.stopNumber} · `}
                {order.customerName}
              </strong>
              {order.delivered && ' ✓ Delivered'}
              <br />
              {order.address}, {order.city} {order.zip}
              <br />
              {order.itemsSummary}
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div className="delivery-planner__map-draw">
        {!drawing && !closedShape && (
          <button onClick={startDrawing} type="button">
            Draw area
          </button>
        )}

        {drawing && (
          <>
            <span>
              Click the map to outline an area, then click the first point again to close it (
              {drawPoints.length} point{drawPoints.length === 1 ? '' : 's'})
            </span>
            <button disabled={drawPoints.length === 0} onClick={undoLastPoint} type="button">
              Undo last point
            </button>
            <button disabled={drawPoints.length < 3} onClick={finishDrawing} type="button">
              Finish shape
            </button>
            <button onClick={cancelDrawing} type="button">
              Cancel
            </button>
          </>
        )}

        {!drawing && areaSummary && (
          <>
            <span>
              {areaSummary.count} order{areaSummary.count === 1 ? '' : 's'}, {areaSummary.units} bag
              {areaSummary.units === 1 ? '' : 's'} in this area — selected below
            </span>
            <button onClick={clearShape} type="button">
              Clear shape
            </button>
          </>
        )}
      </div>
    </div>
  )
}
