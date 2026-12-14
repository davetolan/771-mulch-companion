'use client'

import { useState } from 'react'

import { DeliveryStopCard } from '@/components/DeliveryStopCard'

export type Stop = {
  orderId: number
  stopNumber: number
  initialDelivered: boolean
  customerName: string
  address: string
  phone: string
  deliveryInstructions: string | null
  itemsSummary: string
  mapUrl: string
}

export function DeliveryStopList({ stops, token }: { stops: Stop[]; token: string }) {
  const [deliveredIds, setDeliveredIds] = useState<Set<number>>(
    () => new Set(stops.filter((stop) => stop.initialDelivered).map((stop) => stop.orderId)),
  )

  const handleDeliveredChange = (orderId: number, delivered: boolean) => {
    setDeliveredIds((previous) => {
      const next = new Set(previous)
      if (delivered) {
        next.add(orderId)
      } else {
        next.delete(orderId)
      }
      return next
    })
  }

  return (
    <>
      <p className="delivery-stop-list__progress">
        {deliveredIds.size} of {stops.length} delivered
      </p>
      {stops.map((stop) => (
        <DeliveryStopCard
          address={stop.address}
          customerName={stop.customerName}
          delivered={deliveredIds.has(stop.orderId)}
          deliveryInstructions={stop.deliveryInstructions}
          itemsSummary={stop.itemsSummary}
          key={stop.orderId}
          mapUrl={stop.mapUrl}
          onDeliveredChange={(delivered) => handleDeliveredChange(stop.orderId, delivered)}
          orderId={stop.orderId}
          phone={stop.phone}
          stopNumber={stop.stopNumber}
          token={token}
        />
      ))}
    </>
  )
}
