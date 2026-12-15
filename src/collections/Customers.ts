import type { CollectionConfig } from 'payload'

import { adminOnly } from '@/access/scoutAccess'
import { adminOrScoutSelf } from '@/access/scoutAccess'

export const Customers: CollectionConfig = {
  slug: 'customers',
  access: {
    admin: adminOnly,
    create: adminOrScoutSelf, // Allow scouts to create customers
    delete: adminOrScoutSelf,
    read: adminOrScoutSelf,
    update: adminOrScoutSelf,
  },
  admin: {
    defaultColumns: ['name', 'email', 'phoneNumber', 'city', 'scout'],
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'rallyUpDonorId',
      type: 'text',
      index: true,
      admin: {
        description: 'External RallyUp donor ID from the latest import',
      },
    },
    {
      name: 'address',
      type: 'text',
      required: true,
    },
    {
      name: 'address2',
      type: 'text',
      required: false,
    },
    {
      name: 'address3',
      type: 'text',
      required: false,
    },
    {
      name: 'city',
      type: 'text',
      required: true,
    },
    {
      name: 'zip',
      type: 'text',
      required: true,
    },
    {
      name: 'state',
      type: 'text',
      required: false,
    },
    {
      name: 'country',
      type: 'text',
      required: false,
    },
    {
      name: 'phoneNumber',
      type: 'text',
      required: true,
    },
    {
      name: 'email',
      type: 'email',
      required: true,
    },
    {
      name: 'scout',
      type: 'relationship',
      relationTo: 'scouts',
      required: false,
      admin: {
        description:
          'Legacy scout assignment. RallyUp imports assign scout credit on orders instead.',
      },
    },
    {
      name: 'latitude',
      type: 'number',
      admin: {
        description: 'Geocoded latitude, used for the delivery route planner map',
      },
    },
    {
      name: 'longitude',
      type: 'number',
      admin: {
        description: 'Geocoded longitude, used for the delivery route planner map',
      },
    },
    {
      name: 'geocodeStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Success', value: 'success' },
        { label: 'Failed', value: 'failed' },
      ],
      admin: {
        description: 'Result of the last geocoding attempt for this address',
      },
    },
    {
      name: 'geocodedAt',
      type: 'date',
      admin: {
        description: 'When this address was last geocoded',
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'excludeFromDelivery',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'This address won’t receive a delivery (e.g. pickup, cancelled, out of area). Hides it from the delivery planner map and keeps it from being assigned to a route.',
      },
    },
  ],
  timestamps: true,
}
