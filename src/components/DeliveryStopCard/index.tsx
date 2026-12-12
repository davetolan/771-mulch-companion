'use client'

import { useState } from 'react'

export function DeliveryStopCard({
  token,
  orderId,
  stopNumber,
  initialDelivered,
  customerName,
  address,
  phone,
  deliveryInstructions,
  itemsSummary,
  mapUrl,
}: {
  token: string
  orderId: number
  stopNumber: number
  initialDelivered: boolean
  customerName: string
  address: string
  phone: string
  deliveryInstructions: string | null
  itemsSummary: string
  mapUrl: string
}) {
  const [delivered, setDelivered] = useState(initialDelivered)
  const [saving, setSaving] = useState(false)

  const handleToggle = async () => {
    const next = !delivered
    setDelivered(next)
    setSaving(true)

    try {
      const response = await fetch(`/api/deliveries/${token}/orders/${orderId}`, {
        body: JSON.stringify({ delivered: next }),
        headers: { 'Content-Type': 'application/json' },
        method: 'PATCH',
      })

      if (!response.ok) {
        // Revert on failure so the UI reflects what's actually saved
        setDelivered(!next)
      }
    } catch {
      setDelivered(!next)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`delivery-stop${delivered ? ' delivery-stop--delivered' : ''}`}>
      <div className="delivery-stop__header">
        <strong>
          {stopNumber}. {customerName}
        </strong>
        <label className="delivery-stop__checkbox">
          <input checked={delivered} disabled={saving} onChange={handleToggle} type="checkbox" />
          Delivered
        </label>
      </div>
      <a href={mapUrl} rel="noopener noreferrer" target="_blank">
        {address}
      </a>
      <p>{phone}</p>
      <p>{itemsSummary}</p>
      {deliveryInstructions && <p className="delivery-stop__instructions">{deliveryInstructions}</p>}
    </div>
  )
}
