import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { GET as getInteractions } from '@/app/api/interactions/route'
import { interactionExportColumns } from '@/lib/interaction-export-columns'
import { interactionText } from '@/lib/interaction-display'
import { formatJalaliDateTime, parseStoredDate } from '@/lib/persian-date'
import { makeWorkbook } from '@/lib/xlsx'

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(100)).min(1).max(50000),
  columns: z.array(z.enum(interactionExportColumns.map(column => column.key))).min(1).max(interactionExportColumns.length),
})
const typeLabels: Record<string, string> = { CALL: 'تماس', NOTE: 'یادداشت', SYSTEM: 'رویداد خودکار' }
type Person = { first_name: string; last_name: string }
type Interaction = {
  id: string
  lead: Person & { phone_number: string }
  agent: Person
  interaction_type: string
  content: string
  createdAt: string
  next_followup_date: string | null
}

export async function POST(request: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'ستون‌ها یا تعداد تعاملات نامعتبر است' }, { status: 400 })
    const response = await getInteractions(request)
    if (!response.ok) return response

    const { ids, columns: keys } = parsed.data
    const selected = new Set(ids)
    const columns = interactionExportColumns.filter(column => keys.includes(column.key))
    const interactions: Interaction[] = await response.json()
    const rows = interactions.filter(item => selected.has(item.id)).map(item => {
      const followup = parseStoredDate(item.next_followup_date)
      const values = {
        lead: (item.lead.first_name + ' ' + item.lead.last_name).trim(),
        phone: item.lead.phone_number,
        agent: (item.agent.first_name + ' ' + item.agent.last_name).trim(),
        type: typeLabels[item.interaction_type] ?? item.interaction_type,
        content: interactionText(item),
        created: formatJalaliDateTime(item.createdAt),
        followup: followup ? formatJalaliDateTime(followup) : '',
      }
      return columns.map(column => values[column.key])
    })

    return new NextResponse(new Uint8Array(makeWorkbook([{ name: 'تعاملات', columns, rows }])), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="amin-crm-interactions.xlsx"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Interactions Excel error:', error)
    return NextResponse.json({ error: 'ساخت فایل اکسل انجام نشد' }, { status: 500 })
  }
}
