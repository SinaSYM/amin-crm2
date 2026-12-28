import { db } from './db'
import { leadScope, projectTeam } from './crm-scope'
import type { AuthedUser } from './auth'

export async function panelScope(viewer: AuthedUser, id: string | null) {
  if (!id) return null
  if (viewer.role === 'SALES_MANAGER') {
    if (id !== viewer.id || !viewer.department) return null
    return { leads: leadScope(viewer), members: { OR: [{ id }, projectTeam(viewer)] } }
  }
  if (!['ADMIN','DEPT_MANAGER'].includes(viewer.role)) return null
  const person = await db.user.findUnique({where:{id},select:{id:true,department:true,role:true}})
  if (!person?.department || !['DEPT_MANAGER','SALES_MANAGER'].includes(person.role)) return null
  if (viewer.role !== 'ADMIN' && (person.department !== viewer.department || person.role !== 'SALES_MANAGER')) return null
  return {
    leads: leadScope(person),
    members: person.role === 'DEPT_MANAGER' ? { department: person.department } : { OR: [{id},projectTeam(person)] }
  }
}
