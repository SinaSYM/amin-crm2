# Portable staging and production deployment

This project remains a standard Next.js/Node.js application backed by PostgreSQL.
Railway-specific settings live only in `railway.json`; the application does not
depend on Railway APIs or SDKs. The same build, start command, Prisma schema,
migrations, and `DATABASE_URL` can be used on another Node.js host or VPS.

## Railway staging

1. Connect the GitHub repository and create a Railway project from it.
2. Add a PostgreSQL service in that project.
3. Add a reference from the app service's `DATABASE_URL` to the PostgreSQL
   service's private `DATABASE_URL` variable. Do not expose the database publicly.
4. Set `JWT_SECRET` to a newly generated random secret and set `DEMO_AUTH=0`.
5. Deploy. The configured pre-deploy step runs `prisma migrate deploy`; the
   application starts only if migrations succeed. `/api/health` is the health
   check. The database starts empty; never import real CRM records into staging.

## Moving to another host

The destination needs a supported Node.js runtime, PostgreSQL, HTTPS, and the
same environment variables. Build with `npm ci && npm run build`, set
`DATABASE_URL`, `JWT_SECRET`, `DEMO_AUTH=0`, then run `npm run db:deploy` before
`npm run start`. Configure the host to route the app's assigned port and health
check `/api/health`.

For an existing database, take and verify a backup before migration. Baseline an
existing schema only after comparing it with the committed PostgreSQL baseline;
never run `migrate reset` or `db push` against production.

## OTP providers

Email and SMS credentials are secrets and belong in the host's environment
variable manager, never in Git, a client bundle, or chat. OTP delivery is not
enabled merely by setting these example variables; the application flow and
provider callbacks must be implemented and tested before public sign-up is
opened.
