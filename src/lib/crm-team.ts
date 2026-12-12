import { db } from '@/lib/db'
import type { UserRole } from '@prisma/client'

export async function validProjectManager(id: unknown, role: UserRole, department: string | null) {
  if (id === null) return true
  if (typeof id !== 'string' || !id || role !== 'SALES_AGENT' || !department) return false
  return !!await db.user.findFirst({
    where: { id, role: 'SALES_MANAGER', department },
    select: { id: true },
  })
}
