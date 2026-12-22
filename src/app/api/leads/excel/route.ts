import { stages } from '@/lib/journey'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { filteredLeads } from '@/lib/lead-filters'
import { leadExportColumns } from '@/lib/lead-export-columns'
import { SALES_DEPARTMENT_LABELS } from '@/lib/crm-roles'
import { makeWorkbook } from '@/lib/xlsx'
import { GET as getAnalytics } from '@/app/api/analytics/route'

const statuses: Record<string, string> = {
  NEW: 'جدید', CONTACTED: 'تماس گرفته شده', IN_PROGRESS: 'در حال پیگیری', CONVERTED: 'تبدیل شده',
}
const sources: Record<string, string> = {
  website: 'وب‌سایت', manual: 'دستی', campaign: 'کمپین', referral: 'معرفی', instagram: 'اینستاگرام',
}
const dateFormat = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran' })

export async function GET(request: NextRequest) {
  try {
    const session = await getSession(request)
    if (!session) return NextResponse.json({ error: 'ابتدا وارد حساب شوید' }, { status: 401 })
    if (session.user.role === 'STUDENT') return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 403 })

    const params = request.nextUrl.searchParams
    const keys = params.getAll('column')
    const columns = leadExportColumns.filter(col => keys.includes(col.key))
    const includeSummary = params.get('summary') === '1'
    if (keys.length !== columns.length || (!columns.length && !includeSummary)) {
      return NextResponse.json({ error: 'حداقل یک ستون یا خلاصه گزارش را انتخاب کنید' }, { status: 400 })
    }

    const sheets: Parameters<typeof makeWorkbook>[0] = []
    if (columns.length) {
      const leads = await db.lead.findMany({
        where: filteredLeads(session.user, params),
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 50001,
        select: {
          first_name: keys.includes("first_name"),
          last_name: keys.includes("last_name"),
          phone_number: keys.includes("phone_number"),
          department: keys.includes("department"),
          status: keys.includes("status"),
          source: keys.includes("source"),
          createdAt: keys.includes("created"),
          occupation: keys.includes("occupation"),
          business_module: keys.includes("business_module"),
          workshop: keys.includes("workshop"),
          workshop_stage: keys.includes("workshop_stage"),
          notes: keys.includes("notes"),
          created_by_name: keys.includes("creator"),
          assigned_to: keys.includes("agent") ? { select: { first_name: true, last_name: true } } : false,
          target_course: keys.includes("course") ? { select: { title: true } } : false,
          _count: keys.includes("interactions") ? { select: { interactions: true } } : false,
        },
      })
      if (leads.length > 50000) {
        return NextResponse.json({ error: 'حداکثر ۵۰٬۰۰۰ لید در هر فایل مجاز است. نتایج را فیلتر کنید.' }, { status: 422 })
      }

      const rows = leads.map(lead => {
        const values = {
          first_name: lead.first_name,
          last_name: lead.last_name,
          phone_number: lead.phone_number,
          department: SALES_DEPARTMENT_LABELS[lead.department ?? ''] ?? lead.department,
          status: statuses[lead.status] ?? lead.status,
          source: sources[lead.source] ?? lead.source,
          creator: lead.created_by_name || 'نامشخص',
          agent: lead.assigned_to ? lead.assigned_to.first_name + ' ' + lead.assigned_to.last_name : null,
          course: lead.target_course?.title ?? null,
          interactions: lead._count?.interactions ?? null,
          created: lead.createdAt ? dateFormat.format(lead.createdAt) : null,
          occupation: lead.occupation, business_module: lead.business_module,
          workshop: lead.workshop, workshop_stage: stages[lead.workshop_stage],
          notes: lead.notes,
        }
        return columns.map(column => values[column.key])
      })
      sheets.push({ name: 'لیدها', columns, rows })
    }

    if (includeSummary) {
      const result = await getAnalytics(request)
      if (!result.ok) return result
      const data = await result.json()
      sheets.unshift({
        name: 'خلاصه گزارش',
        columns: [{ label: 'شاخص', width: 34 }, { label: 'مقدار', width: 24 }],
        rows: [
          ['کل لیدها', data.leadFunnel.total],
          ['لیدهای جدید', data.leadFunnel.new],
          ['تماس گرفته شده', data.leadFunnel.contacted],
          ['در حال پیگیری', data.leadFunnel.inProgress],
          ['تبدیل شده', data.leadFunnel.converted],
          ['نرخ تبدیل', data.leadFunnel.conversionRate + '%'],
          ['تعاملات', data.interactionDistribution.total],
          ['ثبت‌نام‌ها', data.paymentSummary.total],
          ['درآمد وصول‌شده (تومان)', data.totalRevenue],
        ],
      })
      sheets.push({
        name: 'عملکرد کارشناسان',
        columns: [{ label: 'کارشناس', width: 29 }, { label: 'لیدهای واگذار شده', width: 23 }, { label: 'تبدیل شده', width: 18 }, { label: 'نرخ تبدیل', width: 17 }, { label: 'تعاملات', width: 17 }],
        rows: data.agentPerformance.map((agent: { name: string; totalAssigned: number; converted: number; conversionRate: string; interactionsCount: number }) =>
          [agent.name, agent.totalAssigned, agent.converted, agent.conversionRate + '%', agent.interactionsCount]),
      }, {
        name: 'عملکرد دوره‌ها',
        columns: [{ label: 'دوره', width: 36 }, { label: 'تعداد لیدها', width: 18 }, { label: 'ثبت‌نام', width: 17 }, { label: 'درآمد (تومان)', width: 23 }],
        rows: data.courseAnalytics.map((course: { title: string; leadCount: number; enrollmentCount: number; revenue: number }) =>
          [course.title, course.leadCount, course.enrollmentCount, course.revenue]),
      }, {
        name: 'منابع لید',
        columns: [{ label: 'منبع', width: 24 }, { label: 'تعداد لیدها', width: 18 }, { label: 'تبدیل شده', width: 18 }, { label: 'نرخ تبدیل', width: 18 }],
        rows: Object.entries(data.sourceEffectiveness as Record<string, { total: number; converted: number; rate: string }>).map(([source, item]) =>
          [sources[source] ?? source, item.total, item.converted, item.rate + '%']),
      })
    }

    return new NextResponse(new Uint8Array(makeWorkbook(sheets)), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="amin-crm-' + (includeSummary ? 'report' : 'leads') + '.xlsx"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Excel export error:', error)
    return NextResponse.json({ error: 'ساخت فایل اکسل انجام نشد' }, { status: 500 })
  }
}
