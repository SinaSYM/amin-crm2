import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { logActivity } from '@/lib/activity-logger'
const deny = () => NextResponse.json({ error: 'اجازه ندارید' }, { status: 403 })
export async function GET(req: NextRequest) {
    const session = await getSession(req)
    if (!session || !['ADMIN', 'SALES_AGENT'].includes(session.userRole)) return deny()
    return NextResponse.json(
        await db.user.findMany({
            where: {
                role: 'SALES_AGENT',
                ...(session.userRole === 'ADMIN'
                    ? { lead_delete_access: { in: ['PENDING', 'ON'] } }
                    : { id: session.userId }),
            },
            select: { id: true, first_name: true, last_name: true, lead_delete_access: true },
        }),
    )
}
export async function POST(req: NextRequest) {
    const session = await getSession(req)
    if (!session) return deny()
    const { id, state } = await req.json()
    const request = state === 'PENDING' && session.userRole === 'SALES_AGENT' && id === session.userId
    if (
        typeof id !== 'string' ||
        (!request && (session.userRole !== 'ADMIN' || !['ON', 'OFF'].includes(state)))
    )
        return deny()
    const res = await db.user.updateMany({
        where: {
            id,
            role: 'SALES_AGENT',
            lead_delete_access: request ? 'OFF' : state === 'ON' ? 'PENDING' : { in: ['ON', 'PENDING'] },
        },
        data: { lead_delete_access: state },
    })
    if (!res.count) return deny()
    await logActivity(req, 'LEAD_DELETE_ACCESS', id + ' · ' + state)
    return NextResponse.json({ ok: true })
}
