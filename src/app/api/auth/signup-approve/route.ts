import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSession, isAuthorized } from '@/lib/auth'
import { UserRole } from '@prisma/client'
import { SIGNUP_ROLES } from '@/lib/crm-roles'
import { logActivityForUser } from '@/lib/activity-logger'
import { apiError, zodFieldErrorMessage } from '@/lib/api-response'

const Body = z.object({
  signup_id: z.string().min(1),
  action: z.enum(['APPROVE', 'REJECT']),
  note: z.string().optional(),
  role: z.enum(SIGNUP_ROLES).optional(),
})

export async function POST(req: Request) {
  try {
    const session = await getSession(req as unknown as import('next/server').NextRequest)
    if (!session || !isAuthorized(session, [UserRole.ADMIN])) {
      return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 403 })
    }

    let input: z.infer<typeof Body>
    try {
      input = Body.parse(await req.json())
    } catch (e) {
      if (e instanceof z.ZodError) {
        return apiError(zodFieldErrorMessage(e.flatten().fieldErrors), 400)
      }
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
    }

    const signup = await db.signupRequest.findUnique({ where: { id: input.signup_id } })
    if (!signup) return NextResponse.json({ error: 'درخواست یافت نشد' }, { status: 404 })
    if (signup.status !== 'PENDING') {
      return NextResponse.json({ error: 'این درخواست قبلاً بررسی شده است' }, { status: 409 })
    }

    const role = input.role ?? signup.desired_role
    if (input.action === 'APPROVE' && role !== 'SALES_AGENT' && input.role !== signup.desired_role) {
      return NextResponse.json({ error: 'نقش مدیریتی درخواست باید به‌صراحت تأیید شود' }, { status: 400 })
    }

    if (input.action === 'REJECT') {
      const review = await db.signupRequest.updateMany({
        where: { id: signup.id, status: 'PENDING' },
        data: { status: 'REJECTED', reviewed_at: new Date(), reviewed_by_id: session.user.id, review_note: input.note ?? null },
      })
      if (!review.count) return NextResponse.json({ error: 'این درخواست قبلاً بررسی شده است' }, { status: 409 })
      await logActivityForUser(session.user.id, 'REJECT_SIGNUP', `Rejected signup request for "${signup.first_name} ${signup.last_name}" (${signup.email})`)
      return NextResponse.json({ ok: true, status: 'REJECTED' })
    }

    // APPROVE — create the user and link the password
    const [existingEmail, existingPhone] = await Promise.all([
      db.user.findUnique({ where: { email: signup.email } }),
      db.user.findUnique({ where: { phone_number: signup.phone_number } }),
    ])
    if (existingEmail || existingPhone) {
      return NextResponse.json({ error: 'تداخل با کاربر موجود' }, { status: 409 })
    }

    // Migrate the hashed password from signup to user (no re-hash).
    const user = await db.$transaction(async tx => {
      const review = await tx.signupRequest.updateMany({
        where: { id: signup.id, status: 'PENDING' },
        data: { status: 'APPROVED', reviewed_at: new Date(), reviewed_by_id: session.user.id, review_note: input.note ?? null },
      })
      if (!review.count) return null
      return tx.user.create({
        data: {
          first_name: signup.first_name,
          last_name: signup.last_name,
          phone_number: signup.phone_number,
          email: signup.email,
          passwordHash: signup.passwordHash,
          role,
          is_active: true,
          isApproved: true,
          scope: 'STANDARD',
          department: role === 'ADMIN' ? null : signup.desired_department ?? 'MANAGEMENT',
        },
      })
    })
    if (!user) return NextResponse.json({ error: 'این درخواست قبلاً بررسی شده است' }, { status: 409 })

    await logActivityForUser(session.user.id, 'APPROVE_SIGNUP', `Approved signup request for "${user.first_name} ${user.last_name}" (${user.email}) as ${user.role}`)

    return NextResponse.json({ ok: true, status: 'APPROVED', user_id: user.id })
  } catch (error) {
    console.error('Signup-approve POST error:', error)
    return NextResponse.json({ error: 'خطا در بررسی درخواست عضویت' }, { status: 500 })
  }
}

export async function GET(req: Request) {
  try {
    const session = await getSession(req as unknown as import('next/server').NextRequest)
    if (!session || !isAuthorized(session, [UserRole.ADMIN])) {
      return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 403 })
    }
    const items = await db.signupRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, email: true, first_name: true, last_name: true,
        phone_number: true, desired_department: true, desired_role: true, createdAt: true,
      },
    })
    return NextResponse.json({ items })
  } catch (error) {
    console.error('Signup-approve GET error:', error)
    return NextResponse.json({ error: 'خطا در دریافت درخواست‌های عضویت' }, { status: 500 })
  }
}
