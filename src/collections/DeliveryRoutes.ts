import type { CollectionConfig } from 'payload'

import { adminOnly } from '@/access/scoutAccess'

// Cycled through for new routes so pins/cards stay visually distinct
const COLOR_PALETTE = [
  '#2563eb', // blue
  '#dc2626', // red
  '#16a34a', // green
  '#d97706', // amber
  '#9333ea', // purple
  '#0891b2', // cyan
  '#db2777', // pink
  '#65a30d', // lime
]

export const DeliveryRoutes: CollectionConfig = {
  slug: 'delivery-routes',
  access: {
    admin: adminOnly,
    create: adminOnly,
    delete: adminOnly,
    read: adminOnly,
    update: adminOnly,
  },
  admin: {
    defaultColumns: ['name', 'campaign', 'driver', 'status'],
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'campaign',
      type: 'relationship',
      relationTo: 'campaigns',
      required: true,
      index: true,
    },
    {
      name: 'driver',
      type: 'relationship',
      relationTo: 'drivers',
      required: false,
      admin: {
        description: 'Optional — a route can be created before a driver is picked',
      },
    },
    {
      name: 'color',
      type: 'text',
      admin: {
        description: 'Hex color used for this route’s map pins and cards',
      },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'planning',
      required: true,
      options: [
        { label: 'Planning', value: 'planning' },
        { label: 'Ready', value: 'ready' },
        { label: 'Completed', value: 'completed' },
      ],
    },
    {
      name: 'shareToken',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description: 'Auto-generated link token used for the no-login driver view',
        readOnly: true,
      },
    },
    {
      name: 'notes',
      type: 'textarea',
    },
  ],
  timestamps: true,
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === 'create') {
          if (!data.shareToken) {
            data.shareToken = crypto.randomUUID()
          }

          if (!data.color) {
            const existingCount = await req.payload.count({
              collection: 'delivery-routes',
              where: data.campaign
                ? { campaign: { equals: data.campaign } }
                : undefined,
            })

            data.color = COLOR_PALETTE[existingCount.totalDocs % COLOR_PALETTE.length]
          }
        }

        return data
      },
    ],
  },
}
