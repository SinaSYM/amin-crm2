import { db } from './db'
import { leadScope } from './crm-scope'
import type { AuthedUser } from './auth'
import { importPhone } from './lead-import'
import { modules } from './journey'
import { NextResponse } from 'next/server'

export async function checkLead(body: Record<string, unknown>, user: AuthedUser, id?: string) {
    if (
        (body.occupation !== undefined &&
            (typeof body.occupation !== 'string' || body.occupation.length > 150)) ||
        (body.business_module !== undefined &&
            body.business_module !== '' &&
            (typeof body.business_module !== 'string' || !modules.includes(body.business_module)))
    ) {
        return NextResponse.json({ error: 'شغل یا ماژول معتبر نیست.' }, { status: 400 })
    }
    if (id && body.phone_number === undefined) return
    const phone = importPhone(typeof body.phone_number === 'string' ? body.phone_number : '')
    if (!phone) return NextResponse.json({ error: 'شماره تماس معتبر نیست.' }, { status: 400 })
    body.phone_number = phone
    const match = await db.lead.findUnique({
        where: { phone_key: phone.replace(/^\+/, '') },
        select: { id: true },
    })
    if (!match || match.id === id) return
    const visible = await db.lead.findFirst({
        where: { AND: [{ id: match.id }, leadScope(user)] },
        select: { created_by_name: true },
    })
    return NextResponse.json(
        {
            error:
                'این شماره قبلاً ثبت شده است.' +
                (visible?.created_by_name ? ' ثبت‌کننده: ' + visible.created_by_name : ''),
        },
        { status: 409 },
    )
}
