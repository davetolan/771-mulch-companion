'use client'

import { useState } from 'react'

export function DeliveryStopCard({
  token,
  orderId,
  stopNumber,
  delivered,
  onDeliveredChange,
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
  delivered: boolean
  onDeliveredChange: (delivered: boolean) => void
  customerName: string
  address: string
  phone: string
  deliveryInstructions: string | null
  itemsSummary: string
  mapUrl: string
}) {
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)

  const handleToggle = async () => {
    const next = !delivered
    onDeliveredChange(next)
    setSaving(true)
    setSaveError(false)

    try {
      const response = await fetch(`/api/deliveries/${token}/orders/${orderId}`, {
        body: JSON.stringify({ delivered: next }),
        headers: { 'Content-Type': 'application/json' },
        method: 'PATCH',
      })

      if (!response.ok) {
        // Revert on failure so the UI reflects what's actually saved, and
        // say so — a silent revert leaves the driver unsure if it saved
        onDeliveredChange(!next)
        setSaveError(true)
      }
    } catch {
      onDeliveredChange(!next)
      setSaveError(true)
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
      {saveError && (
        <p className="delivery-stop__save-error">
          Couldn&apos;t save — check your connection and{' '}
          <button onClick={handleToggle} type="button">
            try again
          </button>
          .
        </p>
      )}
      <a href={mapUrl} rel="noopener noreferrer" target="_blank">
        {address}
      </a>
      <p>
        <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
      </p>
      <p>{itemsSummary}</p>
      {deliveryInstructions && <p className="delivery-stop__instructions">{deliveryInstructions}</p>}
    </div>
  )
}
