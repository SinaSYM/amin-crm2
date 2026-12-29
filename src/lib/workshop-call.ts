import type { Prisma } from '@prisma/client'

export async function recordStep(
    tx: Prisma.TransactionClient,
    lead_id: string,
    workshop: string,
    stage: string,
) {
    const now = new Date()
    if (stage === 'REACHED' || stage === 'MISSED') {
        await tx.workshopCall.create({
            data: {
                lead_id,
                workshop,
                successful: stage === 'REACHED',
                closedAt: stage === 'MISSED' ? now : null,
            },
        })
        return
    }
    const where = { lead_id, workshop, closedAt: null }
    if (['INVITED','SENT','NEGOTIATING'].includes(stage)) return
    const data =
        stage === 'CONFIRMED'
            ? { confirmedAt: now }
            : stage === 'PRESENT'
              ? { attendedAt: now, ...(await tx.workshopCall.findFirst({where:{...where,confirmedAt:null}})?{confirmedAt:now}:{}) }
              : stage === 'REGISTERED'
                ? { registeredAt: now, closedAt: now }
                : { closedAt: now }
    await tx.workshopCall.updateMany({ where, data })
}
