import {recordStep} from '@/lib/workshop-call'
import { parseCalendarDate } from '@/lib/persian-date'
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { logActivity } from '@/lib/activity-logger'
import { projectTeam, leadScope } from '@/lib/crm-scope'
import { stages, validMove } from '@/lib/journey'
import type { Prisma } from '@prisma/client'

type Context = { params: Promise<{ id: string }> }
const deny = () => NextResponse.json({ error: 'این عملیات در محدوده دسترسی شما نیست.' }, { status: 403 })

async function scope(request: NextRequest, context: Context) {
    const session = await getSession(request)
    if (!session || !['ADMIN', 'DEPT_MANAGER', 'SALES_MANAGER', 'SALES_AGENT'].includes(session.userRole))
        return
    const { id } = await context.params
    const lead = await db.lead.findFirst({
        where: { AND: [{ id }, leadScope(session.user)] },
        include: { assigned_to: { select: { department: true, first_name: true, last_name: true } } },
    })
    if (!lead) return
    const department = lead.department || lead.assigned_to?.department
    const allowed = session.userRole === 'ADMIN' || (!!department && session.user.department === department)
    const recipients: Prisma.UserWhereInput = {
        role:{in:['SALES_AGENT','SALES_MANAGER','DEPT_MANAGER']}, isApproved:true,
        is_active: true,
        ...(session.userRole === 'SALES_MANAGER' ? {OR:[projectTeam(session.user),{id:session.userId},{role:'DEPT_MANAGER'}]} : {}),
        ...(lead.assigned_to_id ? { id: { not: lead.assigned_to_id } } : {}),
        ...(allowed
            ? department
                ? { department }
                : { department: { not: null } }
            : { department: { in: [] } }),
    }
    return { session, lead, recipients }
}

export async function GET(request: NextRequest, context: Context) {
    const result = await scope(request, context)
    if (!result) return deny()
    return NextResponse.json(
        await db.user.findMany({
            where: result.recipients,
            select: { id: true, first_name: true, last_name: true, role:true, department: true },
            orderBy: { last_name: 'asc' },
        }),
    )
}

export async function POST(request: NextRequest, context: Context) {
    const result = await scope(request, context)
    if (!result) return deny()
    const { session, lead, recipients } = result
    const body = await request.json().catch(() => null)
    if (!body || (body.updatedAt && body.updatedAt !== lead.updatedAt.toISOString()))
        return NextResponse.json({ error: 'اطلاعات تغییر کرده است. صفحه را تازه کنید.' }, { status: 409 })
    const transfer = typeof body.assigned_to_id === 'string'
    const schedule = !transfer && body.stage === 'RETARGET' && !!body.due
    const due = schedule ? parseCalendarDate(body.due) : null
    if (schedule && (!due || due.getTime() <= Date.now()))
        return NextResponse.json({ error: 'زمان پیگیری باید در آینده باشد.' }, { status: 400 })
    const actor = [session.user.firstName, session.user.lastName].join(' ')
    const saved = await db.$transaction(async (tx) => {
        let data: Prisma.LeadUncheckedUpdateManyInput
        let content: string
        if (transfer) {
            const agent = await tx.user.findFirst({
                where: { AND: [recipients, { id: body.assigned_to_id }] },
            })
            if (!agent?.department) return false
            data = { assigned_to_id: agent.id, department: agent.department }
            const old = lead.assigned_to
            content =
                actor +
                ' · ارجاع از ' +
                (old ? old.first_name + ' ' + old.last_name : 'بدون مسئول') +
                ' به ' +
                agent.first_name +
                ' ' +
                agent.last_name
        } else {
            const { stage, workshop } = body
            if (typeof stage !== 'string' || !validMove(lead.workshop_stage, stage, workshop, lead.workshop))
                return false
            data = { workshop, workshop_stage: stage,
                ...(['SENT','INVITED'].includes(stage)?{movement:{...(lead.movement as Record<string,string>||{}),...(stage==='SENT'?{info:'ارسال شد'}:{})}}:{}),
                ...(lead.status==='CONVERTED'?{}:stage==='REACHED'?{status:'CONTACTED'}:['NEGOTIATING','RETARGET','SENT','INVITED','PRESENT','ABSENT','CONFIRMED'].includes(stage)?{status:'IN_PROGRESS'}:{}) }
            content =
                actor + ' · کارگاه ' + workshop + ' · ' + stages[lead.workshop_stage] + ' ← ' + stages[stage]
        }
        const change = await tx.lead.updateMany({ where: { id: lead.id, updatedAt: lead.updatedAt }, data })
        if (!change.count) return null
        if (!transfer) await recordStep(tx,lead.id,body.workshop,body.stage)
        if (due)
            await tx.task.create({
                data: {
                    lead_id: lead.id,
                    agent_id: lead.assigned_to_id || session.userId,
                    title: 'تماس مجدد · ' + lead.workshop + ' · ' + lead.first_name + ' ' + lead.last_name,
                    due_date: due,
                },
            })
        await tx.interaction.create({
            data: {
                lead_id: lead.id,
                agent_id: session.userId,
                interaction_type: ['REACHED','MISSED'].includes(body.stage)&&!transfer?'CALL':'SYSTEM',
                content,
                next_followup_date: due,
            },
        })
        return content
    })
    if (saved === false) return deny()
    if (!saved) return NextResponse.json({ error: 'لید تغییر کرده است. دوباره بررسی کنید.' }, { status: 409 })
    await logActivity(request, transfer ? 'ASSIGN_LEAD' : 'WORKSHOP_STAGE', lead.id + ' · ' + saved)
    return NextResponse.json({ success: true })
}
