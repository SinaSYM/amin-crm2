import { panelScope } from '@/lib/panel-scope'
import { invalidDateField, parseCalendarDate } from '@/lib/persian-date'
import { leadScope, projectTeam } from '@/lib/crm-scope'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { InteractionType } from '@prisma/client'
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

    const { searchParams } = request.nextUrl
    const lead_id = searchParams.get('lead_id')
    const agent_id = searchParams.get('agent_id')
    const interaction_type = searchParams.get('interaction_type') as InteractionType | null
    const has_followup = searchParams.get('has_followup')

    const teamId = request.nextUrl.searchParams.get('panelTeam')
    const team = await panelScope(session.user, teamId)
    if (teamId && !team) return NextResponse.json({error:'Forbidden'}, {status:403})
    const where: Record<string, unknown> = {}

    if (lead_id) {
      where.lead_id = lead_id
    }

    // Sales Agents can only view their own interactions
    if (session.userRole === 'SALES_AGENT') {
      where.agent_id = session.userId
    } else {
      if (agent_id) {
        where.agent_id = agent_id
      }

      // Department isolation for managers — without this a manager could
      // read every department's interactions via the list or ?lead_id=.
      if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
        const userProfile = await db.user.findUnique({ where: { id: session.userId }, select: { department: true } })
        if (!userProfile?.department) {
          return NextResponse.json({ error: 'Manager department is required' }, { status: 403 })
        }
        where.lead = leadScope(session.user)
      }
    }

    if (interaction_type) {
      where.interaction_type = interaction_type
    }
    if (has_followup === 'true') {
      where.next_followup_date = { not: null }
    }

    if (team) where.AND = [{lead:team.leads}]
    const interactions = await db.interaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        lead: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            phone_number: true,
            status: true,
          },
        },
        agent: {
          select: { id: true, first_name: true, last_name: true, role: true },
        },
      },
    })

    return NextResponse.json(interactions)
  } catch (error) {
    console.error('Interactions GET error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch interactions' },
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
    const badDate = invalidDateField(body, ['next_followup_date'])
    if (badDate) return NextResponse.json({error: `تاریخ نامعتبر: ${badDate}`}, {status:400})
    const { lead_id, interaction_type, content, next_followup_date } = body
    // The author is always the authenticated actor, never the first user in a client list.
    const agent_id = session.userId

    if (!lead_id || !agent_id || !content) {
      return NextResponse.json(
        { error: 'lead_id, agent_id, and content are required' },
        { status: 400 }
      )
    }

    // Sales agents can only create interactions for themselves
    if (session.userRole === 'SALES_AGENT' && agent_id !== session.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (typeof content !== 'string' || !content.trim() || !['CALL','NOTE'].includes(interaction_type || 'NOTE')) {
      return NextResponse.json({error:'نوع و متن تعامل را بررسی کنید'}, {status:400})
    }

    // Check lead exists
    const lead = await db.lead.findFirst({ where: { id: lead_id, ...leadScope(session.user) }, include: { assigned_to: true } })
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    }

    // Sales agents can only interact with their own assigned leads
    if (session.userRole === 'SALES_AGENT' && lead.assigned_to_id !== session.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Managers can only interact with leads in their own department
    if (session.userRole === 'DEPT_MANAGER' || session.userRole === 'SALES_MANAGER') {
      const userProfile = await db.user.findUnique({ where: { id: session.userId }, select: { department: true } })
      if (!userProfile?.department) {
        return NextResponse.json({ error: 'Manager department is required' }, { status: 403 })
      }
      const isLeadDeptMatch = lead.department === userProfile.department
      const isAgentDeptMatch = lead.assigned_to?.department === userProfile.department
      if (!isLeadDeptMatch && !isAgentDeptMatch) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    // Check agent exists
    const agent = await db.user.findFirst({ where: { id: agent_id, ...(session.userRole === 'SALES_MANAGER' && agent_id !== session.userId ? projectTeam(session.user) : {}) } })
    if (!agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    const interaction = await db.interaction.create({
      data: {
        lead_id,
        agent_id,
        interaction_type: interaction_type || InteractionType.NOTE,
        content: content.trim(),
        next_followup_date: next_followup_date ? parseCalendarDate(next_followup_date)! : null,
      },
      include: {
        lead: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            phone_number: true,
          },
        },
        agent: {
          select: { id: true, first_name: true, last_name: true },
        },
      },
    })

    // Auto-update lead status to CONTACTED if it was NEW
    if (lead.status === 'NEW' && interaction_type === 'CALL') {
      await db.lead.update({
        where: { id: lead_id },
        data: { status: 'CONTACTED' },
      })
    }

    await logActivity(request, 'CREATE_INTERACTION', `Created ${interaction.interaction_type} interaction for lead ${lead_id}`)
    return NextResponse.json(interaction, { status: 201 })
  } catch (error) {
    console.error('Interactions POST error:', error)
    return NextResponse.json(
      { error: 'Failed to create interaction' },
      { status: 500 }
    )
  }
}
