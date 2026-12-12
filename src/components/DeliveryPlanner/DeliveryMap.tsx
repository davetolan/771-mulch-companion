'use client'

import 'leaflet/dist/leaflet.css'

import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'

export type MapOrder = {
  id: number
  customerName: string
  address: string
  city: string
  zip: string
  lat: number
  lng: number
  color: string
  selected: boolean
  itemsSummary: string
}

const CONTINENTAL_US_CENTER: [number, number] = [39.8283, -98.5795]

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()

  useEffect(() => {
    if (points.length === 0) return

    if (points.length === 1) {
      map.setView(points[0], 13)
      return
    }

    map.fitBounds(points, { padding: [32, 32] })
  }, [map, points])

  return null
}

function makeIcon(color: string, selected: boolean) {
  const size = selected ? 22 : 16

  return L.divIcon({
    className: '',
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid ${
      selected ? '#111827' : '#ffffff'
    };box-shadow:0 0 0 1px rgba(0,0,0,0.25);"></span>`,
    iconAnchor: [size / 2, size / 2],
    iconSize: [size, size],
  })
}

export default function DeliveryMap({
  orders,
  onToggleOrder,
}: {
  orders: MapOrder[]
  onToggleOrder: (orderId: number) => void
}) {
  const points = useMemo<[number, number][]>(
    () => orders.map((order) => [order.lat, order.lng]),
    [orders],
  )

  return (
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
      <FitBounds points={points} />
      {orders.map((order) => (
        <Marker
          eventHandlers={{ click: () => onToggleOrder(order.id) }}
          icon={makeIcon(order.color, order.selected)}
          key={order.id}
          position={[order.lat, order.lng]}
        >
          <Popup>
            <strong>{order.customerName}</strong>
            <br />
            {order.address}, {order.city} {order.zip}
            <br />
            {order.itemsSummary}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  )
}
