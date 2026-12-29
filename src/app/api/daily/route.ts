import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { leadScope, projectTeam } from '@/lib/crm-scope'
export async function GET(req: NextRequest) {
    const session = await getSession(req)
    if (!session || session.user.role === 'STUDENT') return new NextResponse(null, { status: 403 })
    const u = session.user,
        day = req.nextUrl.searchParams.get('day') || ''
    const start = new Date(day + 'T00:00:00+03:30')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+start))
        return new NextResponse(null, { status: 400 })
    const createdAt = { gte: start, lt: new Date(+start + 7 * 86400000) }
    const members = await db.user.findMany({
        where:
            u.role === 'ADMIN'
                ? { role: { not: 'STUDENT' } }
                : u.role === 'DEPT_MANAGER' && u.department
                  ? { department: u.department, role: { not: 'STUDENT' } }
                  : u.role === 'SALES_MANAGER'
                    ? { OR: [{ id: u.id }, projectTeam(u)] }
                    : { id: u.id },
        select: { id: true, first_name: true, last_name: true },
        orderBy: { last_name: 'asc' },
    })
    const ids = { in: members.map((x) => x.id) },
        scope = leadScope(u)
    const name = { id: true, first_name: true, last_name: true }
    const [leads, actions, tasks] = await Promise.all([
        db.lead.findMany({
            where: { createdAt, created_by_id: ids },
            select: { id: true, createdAt: true, created_by_id: true },
        }),
        db.interaction.findMany({
            where: { createdAt, agent_id: ids },
            select: { createdAt: true, agent_id: true, interaction_type: true, content: true, lead_id: true },
        }),
        db.task.findMany({
            where: { updatedAt: createdAt, agent_id: ids, status: 'COMPLETED' },
            select: { updatedAt: true, agent_id: true, title: true, lead_id: true },
        }),
    ])
    const keys = [
        ...new Set([
            ...leads.map((x) => x.id),
            ...actions.map((x) => x.lead_id),
            ...tasks.flatMap((x) => (x.lead_id ? [x.lead_id] : [])),
        ]),
    ]
    const visible = new Map(
        (await db.lead.findMany({ where: { AND: [scope, { id: { in: keys } }] }, select: name })).map((x) => [
            x.id,
            x,
        ]),
    )
    function row(date: Date, agent: string | null, id: string | null, kind: string, content = '') {
        const l = id ? visible.get(id) : undefined
        return {
            date,
            day: Math.floor((+date - +start) / 86400000),
            agent,
            id: l?.id,
            title: l ? l.first_name + ' ' + l.last_name : id ? 'لید خارج از دسترسی' : '',
            kind,
            content: id && !l ? '' : content,
        }
    }
    return NextResponse.json({
        members,
        rows: [
            ...leads.map((x) => row(x.createdAt, x.created_by_id, x.id, 'لید')),
            ...actions.map((x) =>
                row(
                    x.createdAt,
                    x.agent_id,
                    x.lead_id,
                    ['تماس پیگیری برنامه‌ریزی شد','تاریخ تماس و پیگیری بروزرسانی شد'].includes(x.content)?'یادآوری':x.interaction_type === 'CALL'||(x.interaction_type==='SYSTEM'&&x.content.includes(' · کارگاه ')&&/← تماس (موفق|ناموفق)$/.test(x.content))
                        ? 'تماس'
                        : x.interaction_type === 'NOTE'
                          ? 'گزارش'
                          : x.interaction_type === 'SYSTEM'
                            ? 'سیستم'
                            : 'ارتباط',
                    x.content,
                ),
            ),
            ...tasks.map((x) => row(x.updatedAt, x.agent_id, x.lead_id, 'وظیفه انجام‌شده', x.title)),
        ].sort((a, b) => +b.date - +a.date),
    })
}
