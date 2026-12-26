CREATE TABLE "WorkshopCall" (
    "id" TEXT PRIMARY KEY,
    "lead_id" TEXT NOT NULL REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "workshop" TEXT NOT NULL,
    "calledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "successful" BOOLEAN NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "attendedAt" TIMESTAMP(3),
    "registeredAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3)
);
CREATE INDEX "WorkshopCall_lead_id_closedAt_idx" ON "WorkshopCall" ("lead_id","closedAt");
CREATE INDEX "WorkshopCall_calledAt_workshop_idx" ON "WorkshopCall" ("calledAt","workshop");
CREATE UNIQUE INDEX "WorkshopCall_open" ON "WorkshopCall" ("lead_id") WHERE "closedAt" IS NULL;
