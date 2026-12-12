import type { AuthedUser } from '@/lib/auth'
import { leadScope } from '@/lib/crm-scope'
import { db } from '@/lib/db'

export async function getScopedStudentIds(user: AuthedUser): Promise<string[]> {
  const leads = await db.lead.findMany({
    where: { AND: [leadScope(user), { status: 'CONVERTED' }] },
    distinct: ['phone_number'],
    select: { phone_number: true },
  })
  const students = await db.user.findMany({
    where: { role: 'STUDENT', phone_number: { in: leads.map(lead => lead.phone_number) } },
    select: { id: true },
  })
  return students.map(student => student.id)
}
