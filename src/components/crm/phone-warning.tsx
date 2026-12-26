'use client'
import { useState, useEffect } from 'react'
import { importPhone } from '@/lib/lead-import'
export function PhoneWarning({ phone, id }: { phone: string; id?: string }) {
    const [warning, set] = useState('')
    useEffect(() => {
        set('')
        if (!importPhone(phone)) return
        const controller = new AbortController()
        const timer = setTimeout(async () => {
            try {
                const r = await fetch('/api/leads/check-phone', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone_number: phone, id }),
                    signal: controller.signal,
                })
                if (r.status === 409) {
                    const body = await r.json()
                    if (!controller.signal.aborted) set(body.error)
                }
            } catch {
                /* Save always checks uniqueness again. */
            }
        }, 450)
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [phone, id])
    return warning ? (
        <p role="alert" className="mt-2 rounded-lg bg-destructive/10 p-2 text-xs leading-6 text-destructive">
            {warning}
        </p>
    ) : null
}
