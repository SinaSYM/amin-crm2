import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { leadScope } from '@/lib/crm-scope'
import { db } from '@/lib/db'
import { workshops } from '@/lib/journey'
export async function GET(req: NextRequest) {
    const session = await getSession(req)
    if (!session || session.userRole === 'STUDENT') return NextResponse.json({}, { status: 403 })
    const p = req.nextUrl.searchParams
    const start = new Date(p.get('start') || ''),
        end = new Date(p.get('end') || '')
    const workshop = p.get('workshop')
    if (
        !Number.isFinite(+start) ||
        !Number.isFinite(+end) ||
        start > end ||
        (workshop && !workshops.includes(workshop))
    )
        return NextResponse.json({}, { status: 400 })
    const groups = await db.workshopCall.groupBy({
        by: ['successful'],
        where: {
            lead: leadScope(session.user),
            calledAt: { gte: start, lte: end },
            ...(workshop ? { workshop } : {}),
        },
        _count: { _all: true, confirmedAt: true, attendedAt: true, registeredAt: true },
    })
    const ok = groups.find((g) => g.successful)?._count,
        failed = groups.find((g) => !g.successful)?._count._all || 0
    return NextResponse.json({
        failed,
        steps: [
            failed + (ok?._all || 0),
            ok?._all || 0,
            ok?.confirmedAt || 0,
            ok?.attendedAt || 0,
            ok?.registeredAt || 0,
        ],
    })
}
