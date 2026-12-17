import { getPayload } from 'payload'
import Link from 'next/link'
import config from '@/payload.config'

import { Button } from '@/components/ui/button'
import { ScoutDashboard } from '@/components/ScoutDashboard'
import { requireScoutAuthContext } from '@/lib/serverAuth'

const summarizePreviousOrder = (
  items:
    | {
        count: number
        id?: string | null
        product: number | { name: string }
      }[]
    | null
    | undefined,
) => {
  return (items || [])
    .map((item) => {
      const productName =
        typeof item.product === 'object' && item.product !== null && 'name' in item.product
          ? String(item.product.name)
          : 'Product'

      return `${productName} x${item.count}`
    })
    .join(', ')
}

export default async function DashboardPage() {
  const payload = await getPayload({ config })
  const { scout, user } = await requireScoutAuthContext(payload)

  try {
    // Get the active campaign
    const activeCampaign = await payload.find({
      collection: 'campaigns',
      where: {
        active: {
          equals: true,
        },
      },
      limit: 1,
    })

    const currentCampaign = activeCampaign.docs[0] || null

    const previousCampaignResult = currentCampaign
      ? await payload.find({
          collection: 'campaigns',
          where: {
            and: [
              {
                id: {
                  not_equals: currentCampaign.id,
                },
              },
              {
                saleEndDate: {
                  less_than: currentCampaign.saleStartDate,
                },
              },
            ],
          },
          sort: '-saleEndDate',
          limit: 1,
        })
      : { docs: [] }

    const previousCampaign = previousCampaignResult.docs[0] || null

    const emailTemplateResult = await payload.find({
      collection: 'email-templates',
      where: {
        and: [
          {
            active: {
              equals: true,
            },
          },
          {
            purpose: {
              equals: 'previous-campaign-outreach',
            },
          },
        ],
      },
      sort: '-updatedAt',
      limit: 1,
    })

    const emailTemplate = emailTemplateResult.docs[0] || null

    const existingDraftResult =
      currentCampaign && previousCampaign
        ? await payload.find({
            collection: 'scout-email-campaigns',
            depth: 0,
            limit: 1,
            where: {
              and: [
                {
                  scout: {
                    equals: scout.id,
                  },
                },
                {
                  currentCampaign: {
                    equals: currentCampaign.id,
                  },
                },
                {
                  previousCampaign: {
                    equals: previousCampaign.id,
                  },
                },
              ],
            },
          })
        : { docs: [] }

    const existingDraft = existingDraftResult.docs[0] || null

    const previousCampaignOrders =
      previousCampaign
        ? await payload.find({
            collection: 'orders',
            depth: 1,
            limit: 200,
            where: {
              and: [
                {
                  campaign: {
                    equals: previousCampaign.id,
                  },
                },
                {
                  scout: {
                    equals: scout.id,
                  },
                },
              ],
            },
          })
        : { docs: [] }

    const previousCampaignCustomers = Array.from(
      new Map(
        previousCampaignOrders.docs.flatMap((order) => {
          const customer = order.customer

          if (
            typeof customer !== 'object' ||
            customer === null ||
            typeof customer.id !== 'number' ||
            typeof customer.email !== 'string' ||
            customer.email.length === 0 ||
            typeof customer.name !== 'string'
          ) {
            return []
          }

          return [
            [
              customer.id,
              {
                email: customer.email,
                id: customer.id,
                name: customer.name,
                previousOrder: summarizePreviousOrder(order.items),
              },
            ] as const,
          ]
        }),
      ).values(),
    )

    const outreachDraft =
      currentCampaign && previousCampaign
        ? {
            // A scout's own saved draft — once they've edited and saved
            // one — must win over the admin's default template, or every
            // edit appears to vanish on the next page load even though it
            // saved correctly.
            bodyTemplate:
              existingDraft?.bodyTemplate ||
              emailTemplate?.body ||
              'Hi {{customerFirstName}},\n\nThank you for supporting {{previousCampaignName}}. I would love your support again for {{campaignName}}.\n\nYour previous order: {{previousOrder}}\n\nOrder here: {{fundraisingUrl}}\nOrders close on {{saleEndDate}}.\n\nThank you!\n{{scoutName}}',
            currentCampaignId: currentCampaign.id,
            id: existingDraft?.id ?? null,
            previousCampaignId: previousCampaign.id,
            subjectTemplate:
              existingDraft?.subjectTemplate ||
              emailTemplate?.subject ||
              'Support {{scoutName}} in {{campaignName}}',
          }
        : null

    return (
      <ScoutDashboard
        scout={scout}
        campaign={currentCampaign}
        outreachDraft={outreachDraft}
        previousCampaign={previousCampaign}
        previousCampaignCustomers={previousCampaignCustomers}
        user={user}
      />
    )
  } catch (error) {
    // A signed-in scout who hits a data error here was never signed out —
    // sending them to /admin/login (the wrong login page for a non-admin)
    // only made it look like they'd been logged out with no explanation.
    console.error('Dashboard error:', error)
    return (
      <div className="container py-28">
        <div className="prose max-w-none">
          <h1 style={{ marginBottom: 0 }}>Something went wrong</h1>
          <p className="mb-4">
            We couldn&apos;t load your dashboard. Try refreshing the page — if it keeps
            happening, let your troop leader know.
          </p>
        </div>
        <Button asChild variant="default">
          <Link href="/dashboard">Try again</Link>
        </Button>
      </div>
    )
  }
}
