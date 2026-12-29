import { movementData } from '@/lib/movement'
import { checkLead } from '@/lib/lead-check'
import { invalidDateField, parseCalendarDate } from '@/lib/persian-date'
import { leadScope, projectTeam } from '@/lib/crm-scope'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { logActivity } from '@/lib/activity-logger'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (session.userRole === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params

    const lead = await db.lead.findFirst({
      where: { id, ...leadScope(session.user) },
      include: {
        assigned_to: {
          select: { id: true, first_name: true, last_name: true, role: true, phone_number: true, department: true },
        },
        target_course: {
          select: { id: true, title: true, price: true, is_active: true },
        },
        interactions: {
          orderBy: { createdAt: 'desc' },
          include: {
            agent: {
              select: { id: true, first_name: true, last_name: true },
            },
          },
        },
      },
    })

    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    }

    // Access control check
    if (session.userRole !== 'ADMIN') {
      if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
        const userProfile = await db.user.findUnique({ where: { id: session.userId }, select: { department: true } })
        const isLeadDeptMatch = !!userProfile?.department && lead.department === userProfile.department
        const isAgentDeptMatch = !!userProfile?.department && lead.assigned_to?.department === userProfile.department
        if (!isLeadDeptMatch && !isAgentDeptMatch) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      } else {
        // SALES_AGENT, MENTOR, etc. can only view their own assigned leads
        if (lead.assigned_to_id !== session.userId) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      }
    }

    return NextResponse.json(lead)
  } catch (error) {
    console.error('Lead GET error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch lead' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (session.userRole === 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const body = await request.json()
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
      department,
      next_followup_date,
    } = body

    // Check lead exists
    const existing = await db.lead.findFirst({
      where: { id, ...leadScope(session.user) },
      include: { assigned_to: true }
    })
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    }

    const userProfile = await db.user.findUnique({ where: { id: session.userId }, select: { department: true } })

    // Access control check
    if (session.userRole !== 'ADMIN') {
      if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
        const isLeadDeptMatch = !!userProfile?.department && existing.department === userProfile.department
        const isAgentDeptMatch = !!userProfile?.department && existing.assigned_to?.department === userProfile.department
        if (!isLeadDeptMatch && !isAgentDeptMatch) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      } else {
        // SALES_AGENT, MENTOR, etc. can only update their own assigned leads
        if (existing.assigned_to_id !== session.userId) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      }
    }

    // Sales Agents cannot reassign lead to other agents
    if (session.userRole === 'SALES_AGENT' && assigned_to_id !== undefined && assigned_to_id !== existing.assigned_to_id) {
      return NextResponse.json({ error: 'Sales agents cannot reassign leads' }, { status: 403 })
    }

    // Prevent managers from assigning to agents in other departments
    if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
      if (!userProfile?.department) {
        return NextResponse.json({ error: 'Manager department is required' }, { status: 403 })
      }
      if (department !== undefined && department !== userProfile.department) {
        return NextResponse.json({ error: 'Cannot move a lead outside your department' }, { status: 403 })
      }
      if (assigned_to_id && assigned_to_id !== existing.assigned_to_id) {
        const targetAgent = await db.user.findUnique({ where: { id: assigned_to_id } })
        if (!targetAgent || targetAgent.department !== userProfile.department) {
          return NextResponse.json({ error: 'Cannot assign lead to an agent in a different department' }, { status: 403 })
        }
      }
    }

    if (session.userRole === 'SALES_MANAGER' && assigned_to_id !== existing.assigned_to_id && assigned_to_id !== undefined && assigned_to_id !== session.userId && !await db.user.findFirst({ where: { id: assigned_to_id || '', ...projectTeam(session.user) }, select: { id: true } })) {
      return NextResponse.json({ error: 'کارشناس عضو تیم شما نیست' }, { status: 403 })
    }
    if (session.userRole === 'SALES_AGENT' && department !== undefined && department !== existing.department) {
      return NextResponse.json({ error: 'تغییر دپارتمان مجاز نیست' }, { status: 403 })
    }

    const invalid = await checkLead(body, session.user, id)
    if (invalid) return invalid
    if (body.movement && body.updatedAt && body.updatedAt !== existing.updatedAt.toISOString()) return NextResponse.json({error:'پرونده تغییر کرده است. دوباره باز کنید.'},{status:409})
    if(body.source!==undefined&&(typeof body.source!=='string'||!body.source.trim()||/^(manual|دستی|نامشخص)$/i.test(body.source.trim())))return NextResponse.json({error:'منبع ورود الزامی است'},{status:400})
    if(body.movement && 'contact' in Object(body.movement)&&!body.movement.contact?.trim?.())return NextResponse.json({error:'ارتباط اولیه الزامی است'},{status:400})
    const movement = movementData(body.movement,existing.workshop_stage,existing.movement)
    if (!movement) return NextResponse.json({error:'اطلاعات حرکت لید یا کارگاه معتبر نیست.'},{status:400})
    const dept = existing.department || existing.assigned_to?.department
    if (dept && department !== undefined && department !== dept) return NextResponse.json({error:'تغییر دپارتمان مجاز نیست.'},{status:403})
    let destination = department ?? dept
    if (assigned_to_id && assigned_to_id !== existing.assigned_to_id) {
      const agent = await db.user.findFirst({where:{id:assigned_to_id,is_active:true,role:{in:['SALES_AGENT','SALES_MANAGER']}}})
      if (!agent?.department || (dept && agent.department !== dept) || (department && agent.department !== department))
        return NextResponse.json({error:'ارجاع فقط در همان دپارتمان مجاز است.'},{status:403})
      destination = agent.department
    }
    const initial=existing.movement as Record<string,string>|null
    const corrected=movement.movement
    const revise=corrected && initial && ['MISSED','REACHED','INVITED'].includes(existing.workshop_stage) && initial.event===existing.workshop && (initial.contact!==corrected.contact||initial.invite!==corrected.invite)
    const firstCall=revise?await db.workshopCall.findFirst({where:{lead_id:id},orderBy:{calledAt:'asc'}}):null
    const success=corrected?.contact==='تماس موفق'
    const lead = await db.lead.update({
      where: { id, updatedAt:existing.updatedAt },
      data: {
        ...(phone_number !== undefined && { phone_number }),
        ...(first_name !== undefined && { first_name }),
        ...(last_name !== undefined && { last_name }),
        ...(source !== undefined && { source }),
        ...(status !== undefined && { status }),
        ...movement,
        ...(corrected?.contact&&initial?.contact!==corrected.contact?{interactions:{updateMany:{where:{interaction_type:'CALL',content:{startsWith:'ارتباط اولیه · '}},data:{content:'ارتباط اولیه · '+corrected.contact+' · منبع ورود: '+(source||existing.source)}}}}:{}),
        ...(revise && firstCall && !firstCall.confirmedAt && Math.abs(+firstCall.calledAt-+existing.createdAt)<5000 && firstCall.workshop===existing.workshop && (firstCall.closedAt===null||!firstCall.successful) && await db.workshopCall.count({where:{lead_id:id}})===1 ? {
          workshop_stage:corrected.invite==='دعوت شد'?'INVITED':success?'REACHED':'MISSED',
          workshop_calls:{update:{where:{id:firstCall.id},data:{successful:success,closedAt:success?null:firstCall.calledAt}}}
        }:{}),
        occupation: body.occupation?.trim(), business_module: body.business_module,
        ...(notes !== undefined && { notes }),
        ...(assigned_to_id !== undefined && { assigned_to_id: assigned_to_id || null }),
        ...(target_course_id !== undefined && { target_course_id: target_course_id || null }),
        ...(destination !== undefined && { department:destination }),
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

    // Update follow-up if next_followup_date is provided
    if (next_followup_date) {
      const followupDate = parseCalendarDate(next_followup_date)!

      // Delete only the auto-created follow-up reminder task for this lead
      // (never wipe other pending tasks the agent created manually).
      await db.task.deleteMany({
        where: {
          lead_id: id,
          status: 'PENDING',
          title: { contains: 'تماس پیگیری' },
        },
      })

      // Create new interaction for the follow-up rescheduling
      await db.interaction.create({
        data: {
          lead_id: id,
          agent_id: lead.assigned_to_id || session.userId,
          interaction_type: 'CALL',
          content: 'تاریخ تماس و پیگیری بروزرسانی شد',
          next_followup_date: followupDate,
        },
      })

      // Create new task with reminder
      await db.task.create({
        data: {
          lead_id: id,
          agent_id: lead.assigned_to_id || session.userId,
          title: `تماس پیگیری با لید: ${lead.first_name} ${lead.last_name}`,
          due_date: followupDate,
          reminder_time: 15,
          reminder_sent: false,
        },
      })
    }

    // Create system interaction for status change
    if (status && status !== existing.status) {
      await db.interaction.create({
        data: {
          lead_id: id,
          agent_id: session.userId || 'system',
          interaction_type: 'SYSTEM',
          content: `Lead status changed from ${existing.status} to ${status}`,
        },
      })
      await logActivity(
        request,
        'UPDATE_LEAD_STATUS',
        `Changed lead "${lead.first_name} ${lead.last_name}" status from ${existing.status} to ${status}`
      )
    } else {
      await logActivity(
        request,
        'UPDATE_LEAD',
        `Updated lead details for "${lead.first_name} ${lead.last_name}"`
      )
    }

    return NextResponse.json(lead)
  } catch (error) {
    if ((error as {code?:string}).code === 'P2002') return NextResponse.json({error:'این شماره قبلاً ثبت شده است.'},{status:409})
    console.error('Lead PUT error:', error)
    return NextResponse.json(
      { error: 'Failed to update lead' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const permittedAgent = session.userRole === 'SALES_AGENT' && await db.user.findFirst({
      where:{id:session.userId, role:'SALES_AGENT', lead_delete_access:'ON'},select:{id:true}
    })
    if (!permittedAgent &&
      session.userRole !== 'ADMIN' &&
      session.userRole !== 'SALES_MANAGER' &&
      session.userRole !== 'DEPT_MANAGER'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params

    // Check lead exists
    const existing = await db.lead.findFirst({
      where: { id, ...leadScope(session.user) },
      include: { assigned_to: true }
    })
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    }

    // Department filtering for managers
    if (session.userRole === 'SALES_MANAGER' || session.userRole === 'DEPT_MANAGER') {
      const userProfile = await db.user.findUnique({ where: { id: session.userId }, select: { department: true } })
      const isLeadDeptMatch = !!userProfile?.department && existing.department === userProfile.department
      const isAgentDeptMatch = !!userProfile?.department && existing.assigned_to?.department === userProfile.department
      if (!isLeadDeptMatch && !isAgentDeptMatch) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    // Keep scheduled work, but detach it from the deleted lead. Remove the
    // lead's history and referral commission in the same transaction so a
    // legacy database with stale FK rules cannot leave a half-deleted record.
    await db.$transaction(async (tx) => {
      await tx.interaction.deleteMany({ where: { lead_id: id } })
      await tx.task.updateMany({ where: { lead_id: id }, data: { lead_id: null } })
      await tx.commission.deleteMany({ where: { referee_lead_id: id } })
      await tx.lead.delete({ where: { id, updatedAt:existing.updatedAt, ...(permittedAgent ? {assigned_to_id:session.userId,assigned_to:{lead_delete_access:'ON'}} : {}) } })
    })

    await logActivity(
      request,
      'DELETE_LEAD',
      `Deleted lead "${existing.first_name} ${existing.last_name}" (Phone: ${existing.phone_number})`
    ).catch((logError) => console.error('Lead deletion audit log error:', logError))

    return NextResponse.json({ message: 'Lead deleted successfully' })
  } catch (error) {
    console.error('Lead DELETE error:', error)
    return NextResponse.json(
      { error: 'Failed to delete lead' },
      { status: 500 }
    )
  }
}
