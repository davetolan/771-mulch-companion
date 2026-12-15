import type { GlobalConfig } from 'payload'

import { adminOnly } from '@/access/scoutAccess'

export const DeliverySettings: GlobalConfig = {
  slug: 'delivery-settings',
  access: {
    read: adminOnly,
    update: adminOnly,
  },
  admin: {
    description: 'Shown as a marker on the delivery route planner map',
  },
  fields: [
    {
      name: 'baseLabel',
      type: 'text',
      defaultValue: 'Base of operations',
    },
    {
      name: 'baseAddress',
      type: 'text',
      admin: {
        description: 'Geocoded to place the marker — kept for reference, not shown on the map',
      },
    },
    {
      name: 'baseLatitude',
      type: 'number',
    },
    {
      name: 'baseLongitude',
      type: 'number',
    },
  ],
}
