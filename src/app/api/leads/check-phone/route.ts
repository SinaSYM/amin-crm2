import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { checkLead } from '@/lib/lead-check'
export async function POST(request: NextRequest) {
    const session = await getSession(request)
    if (!session || session.userRole === 'STUDENT') return NextResponse.json({}, { status: 403 })
    const input = await request.json().catch(() => null)
    return (
        (await checkLead(
            { phone_number: input?.phone_number },
            session.user,
            typeof input?.id === 'string' ? input.id : undefined,
        )) ?? NextResponse.json({ available: true })
    )
}
