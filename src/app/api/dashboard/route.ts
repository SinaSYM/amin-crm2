import { leadScope, projectTeam } from '@/lib/crm-scope'
import { getScopedStudentIds } from '@/lib/crm-students'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { LeadStatus, PaymentStatus } from '@prisma/client'
import { getSession } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (session.userRole === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = request.nextUrl
    const exporting = searchParams.get('format') === 'xlsx'
    const detailScope = { lead: leadScope(session.user) }
    const startDateStr = searchParams.get('startDate')
    const endDateStr = searchParams.get('endDate')
    const endExclusive = endDateStr ? new Date(new Date(endDateStr).getTime() + (endDateStr.includes('T') ? 1 : 86400000)) : undefined

    // Build date filter
    const dateFilter: Record<string, unknown> = {}
    if (startDateStr || endDateStr) {
      dateFilter.createdAt = {
        ...(startDateStr && { gte: new Date(startDateStr) }),
        ...(endExclusive && { lt: endExclusive }),
      }
    }

    // Enrollment date filter (uses enrollment_date field)
    const enrollmentDateFilter: Record<string, unknown> = {}
    if (startDateStr || endDateStr) {
      enrollmentDateFilter.enrollment_date = {
        ...(startDateStr && { gte: new Date(startDateStr) }),
        ...(endExclusive && { lt: endExclusive }),
      }
    }

    // Follow-up date filter (uses next_followup_date for follow-ups within date range)
    const followupDateFilter: Record<string, unknown> = {}
    if (startDateStr || endDateStr) {
      followupDateFilter.next_followup_date = {
        ...(startDateStr && { gte: new Date(startDateStr) }),
        ...(endExclusive && { lt: endExclusive }),
      }
    }

    const hasDateFilter = !!(startDateStr || endDateStr)

    // Load current user profile for department filtering
    const userProfile = await db.user.findUnique({
      where: { id: session.userId },
      select: { department: true },
    })

    if ((session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') && !userProfile?.department) {
      return NextResponse.json({ error: 'Manager department is required' }, { status: 403 })
    }

    const leadWhere: Record<string, any> = {}
    const interactionWhere: Record<string, any> = {}
    const enrollmentWhere: Record<string, any> = {}
    const agentWhere: Record<string, any> = { is_active: true }
    const courseWhere: Record<string, any> = {}
    const userWhere: Record<string, any> = {}

    if (
      session.userRole === 'ADMIN' ||
      session.userRole === 'FINANCIAL_OFFICER' ||
      session.userRole === 'EDUCATION_OFFICER' ||
      session.userRole === 'MENTOR'
    ) {
      // Org-wide officer roles: sees everything (same as ADMIN across the rest of the app)
    } else if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
      const scope = leadScope(session.user)
      Object.assign(leadWhere, scope)
      interactionWhere.lead = scope
      enrollmentWhere.course = { department: userProfile!.department! }
      agentWhere.department = userProfile!.department
      if (session.userRole === 'SALES_MANAGER') {
        Object.assign(agentWhere, projectTeam(session.user))
        enrollmentWhere.student_id = { in: await getScopedStudentIds(session.user) }
      }
      courseWhere.department = userProfile!.department
      userWhere.department = userProfile!.department
      if (session.userRole === 'SALES_MANAGER') Object.assign(userWhere, projectTeam(session.user))
    } else {
      // SALES_AGENT sees only their own assigned leads
      leadWhere.assigned_to_id = session.userId
      interactionWhere.lead = { assigned_to_id: session.userId }
      enrollmentWhere.student_id = { in: await getScopedStudentIds(session.user) }
      agentWhere.id = session.userId
      if (userProfile?.department) {
        courseWhere.department = userProfile.department
      }
      userWhere.id = session.userId
    }

    // Total counts — apply date filter and role/department filters
    const [
      totalLeads,
      newLeads,
      contactedLeads,
      inProgressLeads,
      convertedLeads,
      totalUsers,
      totalCourses,
      totalEnrollments,
      totalInteractions,
      paidEnrollments,
      installmentEnrollments,
    ] = await Promise.all([
      db.lead.count({ where: { ...dateFilter, ...leadWhere } }),
      db.lead.count({ where: { ...dateFilter, ...leadWhere, status: LeadStatus.NEW } }),
      db.lead.count({ where: { ...dateFilter, ...leadWhere, status: LeadStatus.CONTACTED } }),
      db.lead.count({ where: { ...dateFilter, ...leadWhere, status: LeadStatus.IN_PROGRESS } }),
      db.lead.count({ where: { ...dateFilter, ...leadWhere, status: LeadStatus.CONVERTED } }),
      db.user.count({ where: userWhere }),
      db.course.count({ where: courseWhere }),
      db.enrollment.count({ where: { ...(hasDateFilter ? enrollmentDateFilter : {}), ...enrollmentWhere } }),
      db.interaction.count({ where: { ...dateFilter, ...interactionWhere } }),
      db.enrollment.count({ where: { ...(hasDateFilter ? enrollmentDateFilter : {}), ...enrollmentWhere, payment_status: PaymentStatus.PAID } }),
      db.enrollment.count({ where: { ...(hasDateFilter ? enrollmentDateFilter : {}), ...enrollmentWhere, payment_status: PaymentStatus.INSTALLMENT } }),
    ])

    // Conversion rate
    const conversionRate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(1) : '0'

    // Leads by source
    const leadsRaw = await db.lead.findMany({
      where: { ...dateFilter, ...leadWhere },
      select: { source: true, createdAt: true },
    })
    const enrollmentDates = await db.enrollment.findMany({
      where: { ...(hasDateFilter ? enrollmentDateFilter : {}), ...enrollmentWhere },
      select: { enrollment_date: true },
    })
    const leadsBySource: Record<string, number> = {}
    for (const lead of leadsRaw) {
      leadsBySource[lead.source] = (leadsBySource[lead.source] || 0) + 1
    }

    // Recent leads (last 5)
    const recentLeads = await db.lead.findMany({
      where: { ...dateFilter, ...leadWhere },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        assigned_to: {
          select: { id: true, first_name: true, last_name: true, role: true },
        },
        target_course: {
          select: { id: true, title: true },
        },
      },
    })

    // Upcoming follow-ups (next 7) — also include those missed during the
    // last week so agents see (and recover) overdue follow-ups.
    const upcomingFollowupsWhere: Record<string, unknown> = {
      next_followup_date: {
        gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      },
      ...interactionWhere,
    }


    const upcomingFollowups = await db.interaction.findMany({
      where: exporting ? { next_followup_date: { not: null }, ...followupDateFilter, ...detailScope } : upcomingFollowupsWhere,
      take: exporting ? 50001 : 7,
      orderBy: { next_followup_date: 'asc' },
      include: {
        lead: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            phone_number: true,
            status: true,
          },
        },
        agent: {
          select: { id: true, first_name: true, last_name: true },
        },
      },
    })

    // Lead status distribution
    const leadStatusDistribution = [
      { status: 'NEW', count: newLeads },
      { status: 'CONTACTED', count: contactedLeads },
      { status: 'IN_PROGRESS', count: inProgressLeads },
      { status: 'CONVERTED', count: convertedLeads },
    ]

    // Recent activity (last 10 interactions across all types)
    const recentActivity = await db.interaction.findMany({
      where: { ...dateFilter, ...(exporting ? detailScope : interactionWhere) },
      take: exporting ? 50001 : 10,
      orderBy: { createdAt: 'desc' },
      include: {
        lead: {
          select: { id: true, first_name: true, last_name: true, status: true },
        },
        agent: {
          select: { id: true, first_name: true, last_name: true },
        },
      },
    })

    // Leads per agent
    const agents = await db.user.findMany({
      where: { role: { in: ['SALES_AGENT', 'SALES_MANAGER'] }, ...agentWhere },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        role: true,
        _count: {
          select: {
            assignedLeads: {
              where: { ...dateFilter, ...leadWhere },
            },
            interactions: {
              where: { ...dateFilter, ...interactionWhere },
            },
          },
        },
      },
    })

    const leadsPerAgent = agents.map((agent) => ({
      id: agent.id,
      name: `${agent.first_name} ${agent.last_name}`,
      role: agent.role,
      leadsCount: agent._count.assignedLeads,
      interactionsCount: agent._count.interactions,
    }))

    // Enrollments per course
    const courses = await db.course.findMany({
      where: { ...courseWhere, is_active: true },
      select: {
        id: true,
        title: true,
        price: true,
      },
    })

    const courseIds = courses.map((c) => c.id)
    const [leadCountsByCourse, enrollmentCountsByCourse] = await Promise.all([
      db.lead.groupBy({
        by: ['target_course_id'],
        where: { ...dateFilter, ...leadWhere, target_course_id: { in: courseIds } },
        _count: { _all: true },
      }),
      db.enrollment.groupBy({
        by: ['course_id'],
        where: { ...(hasDateFilter ? enrollmentDateFilter : {}), ...enrollmentWhere, course_id: { in: courseIds } },
        _count: { _all: true },
      }),
    ])

    const leadCountByCourseId = new Map(leadCountsByCourse.map((g) => [g.target_course_id, g._count._all]))
    const enrollmentCountByCourseId = new Map(enrollmentCountsByCourse.map((g) => [g.course_id, g._count._all]))

    const enrollmentsPerCourse = courses.map((course) => {
      const lCount = leadCountByCourseId.get(course.id) ?? 0
      const eCount = enrollmentCountByCourseId.get(course.id) ?? 0

      return {
        id: course.id,
        title: course.title,
        price: course.price,
        enrollmentsCount: eCount,
        leadsCount: lCount,
        revenue: eCount * course.price,
      }
    })

    // Total revenue estimate
    const totalRevenue = enrollmentsPerCourse.reduce((sum, c) => sum + c.revenue, 0)

    // Payment status distribution
    const paymentDistribution = [
      { status: 'PAID', count: paidEnrollments },
      { status: 'INSTALLMENT', count: installmentEnrollments },
    ]

    if (exporting) {
      if (recentActivity.length > 50000 || upcomingFollowups.length > 50000) return NextResponse.json({error:'برای دریافت جزئیات تعاملات بازه کوتاه‌تری انتخاب کنید.'},{status:422})
      const { makeWorkbook } = await import('@/lib/xlsx')
      const sheets: Parameters<typeof makeWorkbook>[0] = []
      const add = (name: string, labels: string[], rows: (string | number | null)[][]) =>
        sheets.push({name, columns: labels.map(label => ({label, width: label === 'شرح' ? 55 : 26})), rows})
      const date = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short' })
      const labels: Record<string,string> = {NEW:'جدید',CONTACTED:'تماس گرفته شده',IN_PROGRESS:'در حال پیگیری',CONVERTED:'تبدیل شده',website:'وب‌سایت',manual:'دستی',referral:'معرفی',campaign:'کمپین',instagram:'اینستاگرام'}
      add('خلاصه عملکرد',['شاخص','مقدار'],[
        ['از',startDateStr ? date.format(new Date(startDateStr)) : 'ابتدا'],
        ['تا',endDateStr ? date.format(new Date(endDateStr)) : 'اکنون'],
        ['کل لیدها',totalLeads],['تبدیل شده',convertedLeads],['نرخ تبدیل',conversionRate+'٪'],
        ['ثبت‌نام',totalEnrollments],['تعاملات',totalInteractions],['درآمد تخمینی (تومان)',totalRevenue],
        ['پرداخت کامل',paidEnrollments],['اقساطی',installmentEnrollments],
        ['کاربران (کل)',totalUsers],['دوره‌ها (کل)',totalCourses]
      ])
      const daily = new Map<string,number[]>()
      const dayKey = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'})
      function countDay(d: Date, index:number) {
        const key = dayKey.format(d)
        const counts = daily.get(key) ?? [0,0]
        counts[index]++
        daily.set(key,counts)
      }
      leadsRaw.forEach(l => countDay(l.createdAt,0))
      enrollmentDates.forEach(e => countDay(e.enrollment_date,1))
      add('روند روزانه',['تاریخ','لید','ثبت‌نام'],Array.from(daily.keys()).sort().map(key=>[date.format(new Date(key)),...daily.get(key)!]))
      add('وضعیت لیدها',['وضعیت','تعداد'],leadStatusDistribution.map(s=>[labels[s.status] ?? s.status,s.count]))
      add('منابع',['منبع','تعداد'],Object.entries(leadsBySource).map(([k,v])=>[labels[k] ?? k,v]))
      add('کارشناسان',['نام','لیدهای تخصیص‌یافته','تعاملات'],leadsPerAgent.map(a=>[a.name,a.leadsCount,a.interactionsCount]))
      add('دوره‌ها',['دوره','لید','ثبت‌نام','درآمد تخمینی (تومان)'],enrollmentsPerCourse.map(c=>[c.title,c.leadsCount,c.enrollmentsCount,c.revenue]))
      const leads = await db.lead.findMany({
        where:{...dateFilter,...leadScope(session.user)},orderBy:{createdAt:'desc'},take:50001,
        select:{first_name:true,last_name:true,phone_number:true,created_by_name:true,createdAt:true,status:true,source:true,
          assigned_to:{select:{first_name:true,last_name:true}},target_course:{select:{title:true}}}
      })
      if(leads.length>50000) return NextResponse.json({error:'بازه را به کمتر از ۵۰ هزار لید محدود کنید.'},{status:422})
      add('لیدها',['نام','نام خانوادگی','شماره تماس','ثبت‌کننده','کارشناس فعلی','منبع','وضعیت','دوره','تاریخ ثبت'],
        leads.map(l=>[l.first_name,l.last_name,l.phone_number,l.created_by_name || 'نامشخص',
          l.assigned_to ? l.assigned_to.first_name+' '+l.assigned_to.last_name : 'بدون کارشناس',
          labels[l.source] ?? l.source,labels[l.status] ?? l.status,l.target_course?.title ?? null,date.format(l.createdAt)]))
      add('تعاملات',['لید','کارشناس','تاریخ','نوع تعامل','شرح'],recentActivity.map(f=>[
        f.lead.first_name+' '+f.lead.last_name,f.agent.first_name+' '+f.agent.last_name,
        date.format(f.createdAt),f.interaction_type,f.content]))
      add('پیگیری‌ها',['لید','کارشناس','موعد پیگیری','شرح'],upcomingFollowups.map(f=>[
        f.lead.first_name+' '+f.lead.last_name,f.agent.first_name+' '+f.agent.last_name,
        f.next_followup_date ? date.format(f.next_followup_date) : null,f.content]))
      return new NextResponse(new Uint8Array(makeWorkbook(sheets)),{headers:{
        'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':'attachment; filename="amin-dashboard.xlsx"','Cache-Control':'private, no-store'
      }})
    }

    return NextResponse.json({
      totalLeads,
      newLeads,
      contactedLeads,
      inProgressLeads,
      convertedLeads,
      totalUsers,
      totalCourses,
      totalEnrollments,
      totalInteractions,
      conversionRate,
      totalRevenue,
      leadsBySource,
      trendDates: {
        leads: leadsRaw.map((lead) => lead.createdAt),
        enrollments: enrollmentDates.map((enrollment) => enrollment.enrollment_date),
      },
      recentLeads,
      upcomingFollowups,
      leadStatusDistribution,
      recentActivity,
      leadsPerAgent,
      enrollmentsPerCourse,
      paymentDistribution,
      dateFilter: hasDateFilter ? { startDate: startDateStr, endDate: endDateStr } : null,
    })
  } catch (error) {
    console.error('Dashboard error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch dashboard data' },
      { status: 500 }
    )
  }
}
