ALTER TABLE "Lead" ADD COLUMN "created_by_id" TEXT, ADD COLUMN "created_by_name" TEXT;

-- Legacy events contain no lead ID. Only accept a unique exact match at creation.
WITH matches AS (
 SELECT l.id, a.user_id, a.user_name, count(*) OVER (PARTITION BY l.id) AS events,
 count(*) OVER (PARTITION BY a.id) AS leads
 FROM "Lead" l JOIN "ActivityLog" a ON a.action='CREATE_LEAD'
 AND a."createdAt" BETWEEN l."createdAt" AND l."createdAt" + interval '10 seconds'
 AND a.description = concat('Created lead "',l.first_name,' ',l.last_name,'" (Phone: ',l.phone_number,')')
)
UPDATE "Lead" l SET created_by_id=m.user_id, created_by_name=m.user_name || ' (از سوابق)'
FROM matches m WHERE m.id=l.id AND m.events=1 AND m.leads=1;
