import { leadScope, projectTeam } from '@/lib/crm-scope'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { logActivity } from '@/lib/activity-logger'
import { importPhone, matchHeaders, readCsv } from '@/lib/lead-import'

function reject(error: string, status = 400) {
    return NextResponse.json({ error }, { status })
}

const sources = new Map([
    ['وب‌سایت', 'website'],
    ['معرفی', 'referral'],
    ['دستی', 'manual'],
    ['کمپین', 'campaign'],
    ['اینستاگرام', 'instagram'],
])

export async function POST(request: NextRequest) {
    try {
        const session = await getSession(request)
        if (!session) return reject('ابتدا وارد حساب شوید.', 401)
        const { role, id, department } = session.user
        if (role === 'STUDENT') return reject('دسترسی کافی ندارید.', 403)
        const form = await request.formData()
        const target = form.get('target')
        let owner = target === id ? id : role === 'ADMIN' || role === 'DEPT_MANAGER' ? null : id
        let dept = role === 'ADMIN' ? null : department
        if (target && target !== id) {
            if (typeof target !== 'string' || !['ADMIN', 'DEPT_MANAGER', 'SALES_MANAGER'].includes(role))
                return reject('ارجاع مجاز نیست.', 403)
            const person = await db.user.findFirst({
                where: {
                    id: target,
                    is_active: true,
                    isApproved: true,
                    role: { in: ['SALES_AGENT', 'SALES_MANAGER', 'DEPT_MANAGER'] },
                    ...(role === 'SALES_MANAGER' ? projectTeam(session.user) : {}),
                },
                select: { id: true, department: true, role: true },
            })
            if (
                !person?.department ||
                (role !== 'ADMIN' && (person.department !== department || person.role === 'DEPT_MANAGER'))
            )
                return reject('مقصد خارج از محدودهٔ شماست.', 403)
            owner = person.id
            dept = person.department
        }
        if (role !== 'ADMIN' && !dept && ['SALES_MANAGER', 'DEPT_MANAGER'].includes(role))
            return reject('ابتدا دپارتمان مدیر را تعیین کنید.', 403)
        const file = form.get('file')
        if (!(file instanceof File) || !/\.csv$/i.test(file.name)) return reject('فایل ورودی معتبر نیست.')
        if (file.size > 2 * 1024 * 1024)
            return reject('حجم داده‌ها بیش از ۲ مگابایت است. فایل را تقسیم کنید.')
        let rows: string[][]
        try {
            rows = readCsv(await file.text())
        } catch (error) {
            return reject(error instanceof Error ? error.message : 'فایل خوانا نیست.')
        }
        if (rows.length < 2) return reject('فایل ردیف داده ندارد.')
        const [phone, first, last, source, notes, industry, contact] = matchHeaders(rows[0])
        if (phone < 0) return reject('ستون شماره تماس الزامی است.')

        const errors: string[] = []
        let duplicates = 0
        const numbers = new Set<string>()
        const candidates = rows.slice(1).flatMap((row, index) => {
            const phone_number = importPhone(row[phone] || '').replace(/^\+/, '')
            if (!phone_number || numbers.has(phone_number)) {
                if (phone_number) duplicates++
                errors.push('ردیف ' + (index + 2) + (phone_number ? ' تکراری است.' : ' شماره معتبر ندارد.'))
                return []
            }
            if ((row[industry] || '').length > 150) {
                errors.push('ردیف ' + (index + 2) + ' حوزه فعالیت بیش از ۱۵۰ نویسه است.')
                return []
            }
            const origin = row[source]?.trim()||String(form.get('origin')||'').trim()
 const result=row[contact]?.trim()||String(form.get('contact')||'').trim()
 if(!origin||origin.length>150||/^(manual|دستی|نامشخص)$/i.test(origin)||!['','تماس موفق','تماس ناموفق','بدون پاسخ'].includes(result)){errors.push('ردیف '+(index+2)+' منبع ورود یا ارتباط اولیه معتبر ندارد.');return []}
 numbers.add(phone_number)
            return [
                {
                    line: index + 2,
                    lead: {
                        created_by_id: session.user.id,
                        created_by_name: [session.user.firstName, session.user.lastName].join(' ').trim(),
                        phone_number,
                        first_name: row[first] || '',
                        last_name: row[last] || '',
                        movement:{industry:row[industry]?.trim()||'',...(result?{contact:result}:{})}, status:result==='تماس موفق'?'CONTACTED' as const:'NEW' as const,
                        notes: row[notes] || '',
                        source: sources.get(origin) ?? origin,
                        department: dept,
                        assigned_to_id: owner,
                    },
                },
            ]
        })

        const successCount = await db.$transaction(
            async (tx) => {
                // Serialize simultaneous imports before checking existing numbers.
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(8271366)`
                const where = { phone_key: { in: [...numbers] } }
                const existing = await tx.lead.findMany({ where, select: { phone_key: true } })
                const known = new Set(existing.map((row) => row.phone_key))
                const visible = await tx.lead.findMany({
                    where: { AND: [where, leadScope(session.user)] },
                    select: { phone_key: true, created_by_name: true },
                })
                const names = new Map(visible.map((row) => [row.phone_key, row.created_by_name]))
                const data = candidates.flatMap(({ line, lead }) => {
                    if (!known.has(lead.phone_number)) return [lead]
                    duplicates++
                    errors.push(
                        'ردیف ' +
                            line +
                            ' قبلاً ثبت شده است.' +
                            (names.get(lead.phone_number)
                                ? ' ثبت‌کننده: ' + names.get(lead.phone_number)
                                : ''),
                    )
                    return []
                })
                const count = data.length
                    ? (await tx.lead.createMany({ data, skipDuplicates: true })).count
                    : 0
                duplicates += data.length - count
                for (let i = count; i < data.length; i++) errors.push('شماره هم‌زمان ثبت شده است.')
                return count
            },
            { timeout: 20000 },
        )
        await logActivity(
            request,
            'IMPORT_LEADS',
            'ورود گروهی لیدها، ثبت شده ' + successCount + '، رد شده ' + errors.length,
        )
        return NextResponse.json({
            duplicates,
            successCount,
            errorCount: errors.length,
            errors: errors.slice(0, 20),
            totalRows: rows.length - 1,
        })
    } catch {
        return reject('ثبت لیدها انجام نشد. دوباره تلاش کنید.', 500)
    }
}
