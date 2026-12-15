import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getSession, isAuthorized } from '@/lib/auth'
import { logActivity } from '@/lib/activity-logger'
import { importPhone, matchHeaders, readCsv } from '@/lib/lead-import'

function reject(error: string, status = 400) {
  return NextResponse.json({ error }, { status })
}

const sources = new Map([
  ['وب‌سایت', 'website'], ['معرفی', 'referral'], ['دستی', 'manual'],
  ['کمپین', 'campaign'], ['اینستاگرام', 'instagram'],
])

export async function POST(request: NextRequest) {
  try {
    const session = await getSession(request)
    if (!session) return reject('ابتدا وارد حساب شوید.', 401)
    if (!isAuthorized(session, ['ADMIN', 'SALES_MANAGER', 'DEPT_MANAGER'])) return reject('دسترسی کافی ندارید.', 403)
    const { role, id, department } = session.user
    if (role !== 'ADMIN' && !department) return reject('ابتدا دپارتمان مدیر را تعیین کنید.', 403)

    const file = (await request.formData()).get('file')
    if (!(file instanceof File) || !/\.csv$/i.test(file.name)) return reject('فایل ورودی معتبر نیست.')
    if (file.size > 2 * 1024 * 1024) return reject('حجم داده‌ها بیش از ۲ مگابایت است. فایل را تقسیم کنید.')
    let rows: string[][]
    try {
      rows = readCsv(await file.text())
    } catch (error) {
      return reject(error instanceof Error ? error.message : 'فایل خوانا نیست.')
    }
    if (rows.length < 2) return reject('فایل ردیف داده ندارد.')
    const [phone, first, last, source, notes] = matchHeaders(rows[0])
    if (phone < 0) return reject('ستون شماره تماس الزامی است.')

    const errors: string[] = []
    const numbers = new Set<string>()
    const candidates = rows.slice(1).flatMap((row, index) => {
      const phone_number = importPhone(row[phone] || '')
      if (!phone_number || numbers.has(phone_number)) {
        errors.push('ردیف ' + (index + 2) + (phone_number ? ' تکراری است.' : ' شماره معتبر ندارد.'))
        return []
      }
      numbers.add(phone_number)
      const origin = row[source] || 'manual'
      return [{
        line: index + 2,
        lead: {
          created_by_id: session.user.id,
        created_by_name: [session.user.firstName, session.user.lastName].join(' ').trim(),
          phone_number, first_name: row[first] || '', last_name: row[last] || '',
          notes: row[notes] || '', source: sources.get(origin) ?? origin,
          department: role === 'ADMIN' ? null : department,
          assigned_to_id: role === 'SALES_MANAGER' ? id : null,
        },
      }]
    })

    const successCount = await db.$transaction(async tx => {
      // Serialize simultaneous imports before checking existing numbers.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(8271366)`
      const variants = [...numbers].flatMap(number => /^09\d{9}$/.test(number)
        ? [number, number.slice(1), '+98' + number.slice(1), '98' + number.slice(1), '0098' + number.slice(1)]
        : [number])
      const existing = await tx.lead.findMany({
        where: { phone_number: { in: variants } }, select: { phone_number: true },
      })
      const known = new Set(existing.map(row => importPhone(row.phone_number)))
      const data = candidates.flatMap(({ line, lead }) => {
        if (!known.has(lead.phone_number)) return [lead]
        errors.push('ردیف ' + line + ' قبلاً ثبت شده است.')
        return []
      })
      return data.length ? (await tx.lead.createMany({ data })).count : 0
    }, { timeout: 20000 })
    await logActivity(request, 'IMPORT_LEADS', 'ورود گروهی لیدها، ثبت شده ' + successCount + '، رد شده ' + errors.length)
    return NextResponse.json({ successCount, errorCount: errors.length, errors: errors.slice(0, 20), totalRows: rows.length - 1 })
  } catch {
    return reject('ثبت لیدها انجام نشد. دوباره تلاش کنید.', 500)
  }
}
