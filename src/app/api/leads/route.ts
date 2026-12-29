import {laneIndex} from '@/lib/journey'
import { movementData } from '@/lib/movement'
import { checkLead } from '@/lib/lead-check'
import { panelScope } from '@/lib/panel-scope'
import { invalidDateField, parseCalendarDate } from '@/lib/persian-date'
import { filteredLeads } from '@/lib/lead-filters'
import { projectTeam } from '@/lib/crm-scope'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { LeadStatus } from '@prisma/client'
import { getSession } from '@/lib/auth'
import { logActivity } from '@/lib/activity-logger'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (session.userRole === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const teamId = request.nextUrl.searchParams.get('panelTeam')
    const team = await panelScope(session.user, teamId)
    if (teamId && !team) return NextResponse.json({error:'Forbidden'}, {status:403})
    const where = filteredLeads(session.user, request.nextUrl.searchParams)

    if(request.nextUrl.searchParams.get('lookup')==='1')return NextResponse.json(await db.lead.findMany({where,take:25,orderBy:{createdAt:'desc'},select:{id:true,first_name:true,last_name:true,phone_number:true}}))
    const leads = await db.lead.findMany({
      where: team ? { AND: [where,team.leads] } : where,
      orderBy: [{ createdAt: 'desc' }, {id:'asc'}],
      include: {
        assigned_to: {
          select: { id: true, first_name: true, last_name: true, role: true },
        },
        target_course: {
          select: { id: true, title: true, price: true },
        },
        interactions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            agent: {
              select: { id: true, first_name: true, last_name: true },
            },
          },
        },
        _count: {
          select: { interactions: true },
        },
      },
    })

    const lane=request.nextUrl.searchParams.get('lane');return NextResponse.json(lane?leads.filter(l=>String(laneIndex(l))===lane):leads)
  } catch (error) {
    console.error('Leads GET error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch leads' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (session.userRole === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const invalid = await checkLead(body, session.user)
    if (invalid) return invalid
    if(typeof body.source!=='string'||!body.source.trim()||/^(manual|دستی|نامشخص)$/i.test(body.source.trim()))return NextResponse.json({error:'منبع ورود الزامی است'},{status:400})
    if(!body.movement?.contact?.trim?.())return NextResponse.json({error:'ارتباط اولیه الزامی است'},{status:400})
    const movement = movementData(body.movement)
    if (!movement) return NextResponse.json({error:'اطلاعات حرکت لید یا کارگاه معتبر نیست.'},{status:400})
    const badDate = invalidDateField(body, ['next_followup_date'])
    if (badDate) return NextResponse.json({error: `تاریخ نامعتبر: ${badDate}`}, {status:400})
    const {
      phone_number,
      first_name,
      last_name,
      source,
      status,
      notes,
      assigned_to_id,
      target_course_id,
      referral_code,
      department,
      next_followup_date,
    } = body

    if (!phone_number) {
      return NextResponse.json(
        { error: 'phone_number is required' },
        { status: 400 }
      )
    }

    // Restrict agents to only assigning leads to themselves
    let targetAgentId = assigned_to_id || null
    if (session.userRole === 'SALES_AGENT') {
      targetAgentId = session.userId
    }

    if (session.userRole === 'SALES_MANAGER') {
      targetAgentId ||= session.userId
      if (targetAgentId !== session.userId && !await db.user.findFirst({ where: { id: targetAgentId, ...projectTeam(session.user) }, select: { id: true } })) {
        return NextResponse.json({ error: 'کارشناس عضو تیم شما نیست' }, { status: 403 })
      }
    }

    const userProfile = await db.user.findUnique({
      where: { id: session.userId },
      select: { department: true },
    })

    // Restrict managers to only assigning leads to agents in their department
    if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
      if (!userProfile?.department) {
        return NextResponse.json({ error: 'Manager department is required' }, { status: 403 })
      }
      if (department && department !== userProfile.department) {
        return NextResponse.json({ error: 'Cannot create a lead in another department' }, { status: 403 })
      }
      if (targetAgentId && !(session.userRole === 'SALES_MANAGER' && targetAgentId === session.userId)) {
        const targetAgent = await db.user.findUnique({ where: { id: targetAgentId }, select: { id: true, role: true, department: true, is_active:true } })
        if (!targetAgent?.is_active || targetAgent.role !== 'SALES_AGENT' || targetAgent.department !== userProfile.department) {
          return NextResponse.json({ error: 'Cannot assign lead to an agent in a different department' }, { status: 403 })
        }
      }
    }

    // Resolve referred_by_id if referral_code is provided
    let referred_by_id: string | null = null
    if (referral_code) {
      const referrer = await db.user.findUnique({
        where: { referral_code },
      })
      if (referrer) {
        referred_by_id = referrer.id
      }
    }

    // Set department automatically to creator's department if creator is a manager
    let leadDept = department || null
    if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
      leadDept = userProfile!.department
    } else {
      // For Admins/etc. use target department or fallback to their own
      if (!leadDept && userProfile?.department) {
        leadDept = userProfile.department
      }
    }

    if (session.userRole === 'SALES_AGENT') leadDept = session.user.department

    if (targetAgentId && session.userRole === 'ADMIN') {
      const recipient = await db.user.findFirst({where:{id:targetAgentId,is_active:true,role:{in:['SALES_AGENT','SALES_MANAGER']}}})
      if (!recipient?.department || (department && department !== recipient.department)) return NextResponse.json({error:'دپارتمان مقصد معتبر نیست.'},{status:403})
      leadDept = recipient.department
    }
    const lead = await db.lead.create({
      data: {
        phone_number,
        first_name: first_name || '',
        last_name: last_name || '',
        source: source.trim(),
        status: status || (body.movement.contact==='تماس موفق'?LeadStatus.CONTACTED:LeadStatus.NEW),
        notes: notes || '',
        ...movement,
        occupation: body.occupation?.trim(), business_module: body.business_module,
        created_by_id: session.user.id,
        created_by_name: [session.user.firstName, session.user.lastName].join(' ').trim(),
        assigned_to_id: targetAgentId,
        referred_by_id: referred_by_id,
        target_course_id: target_course_id || null,
        department: leadDept,
      },
      include: {
        assigned_to: {
          select: { id: true, first_name: true, last_name: true, role: true },
        },
        target_course: {
          select: { id: true, title: true, price: true },
        },
      },
    })

    // Create a system interaction for lead creation
    await db.interaction.create({
      data: {
        lead_id: lead.id,
        agent_id: session.userId,
        interaction_type: 'CALL',
        content: `ارتباط اولیه · ${body.movement.contact} · منبع ورود: ${source || 'manual'}${referred_by_id ? ' (معرفی شده توسط سیستم سفیران)' : ''}`,
      },
    })

    // Create follow-up interaction and reminder task if next_followup_date is provided
    if (next_followup_date) {
      const followupDate = parseCalendarDate(next_followup_date)!
      await db.interaction.create({
        data: {
          lead_id: lead.id,
          agent_id: targetAgentId || session.userId,
          interaction_type: 'CALL',
          content: 'تماس پیگیری برنامه‌ریزی شد',
          next_followup_date: followupDate,
        },
      })

      await db.task.create({
        data: {
          lead_id: lead.id,
          agent_id: targetAgentId || session.userId,
          title: `تماس پیگیری با لید: ${lead.first_name} ${lead.last_name}`,
          due_date: followupDate,
          reminder_time: 15,
          reminder_sent: false,
        },
      })
    }

    // Log Activity
    await logActivity(
      request,
      'CREATE_LEAD',
      `Created lead "${lead.first_name} ${lead.last_name}" (Phone: ${phone_number})`
    )

    // Score this one lead now so it doesn't sit at 0 until the next batch
    // recompute (single-record write, not a loop — safe to do inline)


    return NextResponse.json(
      lead,
      { status: 201 }
    )
  } catch (error) {
    if ((error as {code?:string}).code === 'P2002') return NextResponse.json({error:'این شماره قبلاً ثبت شده است.'},{status:409})
    console.error('Leads POST error:', error)
    return NextResponse.json(
      { error: 'Failed to create lead' },
      { status: 500 }
    )
  }
}
