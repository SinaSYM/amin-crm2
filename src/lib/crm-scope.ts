import type { Prisma } from '@prisma/client'
import type { AuthedUser } from '@/lib/auth'

export function projectTeam(user: Pick<AuthedUser,'department'|'id'>): Prisma.UserWhereInput {
  return {
    role: 'SALES_AGENT',
    department: user.department ?? { in: [] },
    project_manager_id: user.id,
  }
}

export function leadScope(user: Pick<AuthedUser,'department'|'id'|'role'>): Prisma.LeadWhereInput {
  if (user.role === 'ADMIN') return {}
  if (user.role === 'SALES_MANAGER') {
    return {
      OR: [
        { assigned_to_id: user.id, department: user.department ?? { in: [] } },
        { assigned_to: projectTeam(user), OR: [{ department: user.department }, { department: null }] },
      ],
    }
  }
  if (user.role === 'DEPT_MANAGER') {
    if (!user.department) return { id: { in: [] } }
    return {
      OR: [
        { department: user.department, assigned_to_id: null },
        { department: user.department, assigned_to: { department: user.department } },
        { department: null, assigned_to: { department: user.department } },
      ],
    }
  }
  return { assigned_to_id: user.id }
}
