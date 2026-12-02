import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const npmExec = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function run(command, args) {
    const result = spawnSync(command, args, {
        cwd: root,
        env: process.env,
        stdio: 'inherit',
        shell: process.platform === 'win32',
    })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
}

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required before starting Amin CRM.')
}

// Ensure a fresh Railway PostgreSQL database has its schema before the app serves traffic.
run(npmExec, ['run', 'db:deploy'])

// Bootstrap only when explicitly configured, then remove the credentials from the app process.
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    run(process.execPath, [path.join(root, 'deploy/bootstrap-admin.mjs')])
}

const env = { ...process.env, HOSTNAME: '0.0.0.0', NODE_ENV: 'production' }
delete env.ADMIN_EMAIL
delete env.ADMIN_PASSWORD

const server = spawnSync(process.execPath, [path.join(root, '.next/standalone/server.js')], {
    cwd: path.join(root, '.next/standalone'),
    env,
    stdio: 'inherit',
})

if (server.error) throw server.error
process.exit(server.status ?? 1)
