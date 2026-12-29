import { importPhone } from './lead-import'
import { LeadStatus, type Prisma } from '@prisma/client'
import type { AuthedUser } from '@/lib/auth'
import { leadScope } from '@/lib/crm-scope'

export function filteredLeads(user: AuthedUser, params: URLSearchParams): Prisma.LeadWhereInput {
    const filters: Prisma.LeadWhereInput = {}
    const status = params.get('status')
    if (status && !Object.values(LeadStatus).some((value) => value === status)) {
        return { id: { in: [] } }
    }
    if (status) filters.status = status as LeadStatus

    for (const key of [
        'workshop_stage',
        'workshop',
        'business_module',
        'assigned_to_id',
        'source',
        'target_course_id',
    ] as const) {
        const value = params.get(key)
        if (value) filters[key] = value
    }
    const from = params.get('fromDay'),
        to = params.get('toDay')
    const start = from ? new Date(from + 'T00:00:00+03:30') : undefined
    const end = to ? new Date(to + 'T23:59:59.999+03:30') : undefined
    if ((start && isNaN(+start)) || (end && isNaN(+end))) return { id: { in: [] } }
    if (start || end) filters.createdAt = { gte: start, lte: end }
    const query = params
        .get('search')
        ?.trim()
        .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
        .replace(/ي/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/^[+۰-۹0-9() .-]+$/,v=>v.replace(/[^+0-9]/g,''))
    if (query)
        filters.AND = query
            .split(/\s+/)
            .slice(0, 10)
            .map((search): Prisma.LeadWhereInput => ({
                OR: [
                    { first_name: { contains: search, mode: 'insensitive' } },
                    { last_name: { contains: search, mode: 'insensitive' } },
                    { phone_number: { contains: search } },
                    { phone_key: { contains: search } },
                    { source: { contains: search } },
                    { workshop: { contains: search } },
                    { business_module: { contains: search } },
                    { target_course: { title: { contains: search } } },
                    {
                        assigned_to: {
                            OR: [{ first_name: { contains: search } }, { last_name: { contains: search } }],
                        },
                    },
                    { movement: { path: ['industry'], string_contains: search } },
                    { movement: { path: ['business'], string_contains: search } },
                    { movement: { path: ['businessPhone'], string_contains: search } },
                    { created_by_name: { contains: search } },
                    { occupation: { contains: search } },
                    { notes: { contains: search } },
                    ...(importPhone(search) ? [{ phone_key: importPhone(search).replace(/^\+/, '') }] : []),
                ],
            }))
    return { AND: [leadScope(user), filters] }
}
