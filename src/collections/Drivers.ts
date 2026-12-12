import type { CollectionConfig } from 'payload'

import { adminOnly } from '@/access/scoutAccess'

export const Drivers: CollectionConfig = {
  slug: 'drivers',
  access: {
    admin: adminOnly,
    create: adminOnly,
    delete: adminOnly,
    read: adminOnly,
    update: adminOnly,
  },
  admin: {
    defaultColumns: ['name', 'phone', 'capacity', 'active'],
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'phone',
      type: 'text',
      required: true,
    },
    {
      name: 'capacity',
      type: 'number',
      required: true,
      min: 1,
      admin: {
        description: 'Max total product units this driver’s crew/trailer can carry',
        step: 1,
      },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description: 'Inactive drivers will not appear when assigning new delivery routes',
      },
    },
    {
      name: 'mapPreference',
      type: 'select',
      defaultValue: 'apple',
      options: [
        { label: 'Apple Maps', value: 'apple' },
        { label: 'Google Maps', value: 'google' },
        { label: 'Waze', value: 'waze' },
      ],
      admin: {
        description: 'Which map app this driver’s stop links should open in',
      },
    },
  ],
  timestamps: true,
}
