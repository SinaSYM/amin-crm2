import { importPhone } from './lead-import'
import { LeadStatus, type Prisma } from '@prisma/client'
import type { AuthedUser } from '@/lib/auth'
import { leadScope } from '@/lib/crm-scope'

export function filteredLeads(user: AuthedUser, params: URLSearchParams): Prisma.LeadWhereInput {
  const filters: Prisma.LeadWhereInput = {}
  const status = params.get('status')
  if (status && !Object.values(LeadStatus).some(value => value === status)) {
    return { id: { in: [] } }
  }
  if (status) filters.status = status as LeadStatus

  for (const key of ['workshop_stage','workshop','business_module','assigned_to_id', 'source', 'target_course_id'] as const) {
    const value = params.get(key)
    if (value) filters[key] = value
  }
  const search = params.get('search')
  if (search) {
    filters.OR = [
      { first_name: { contains: search } },
      { last_name: { contains: search } },
      { phone_number: { contains: search } },
      { created_by_name: { contains: search } },
      { occupation: { contains: search } },
      { phone_key: importPhone(search).replace(/^\+/, '') },
      { notes: { contains: search } },
    ]
  }
  return { AND: [leadScope(user), filters] }
}
