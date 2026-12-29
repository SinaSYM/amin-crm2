import { ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from './crm-toast'
type Row = { id: string; first_name: string; last_name: string; lead_delete_access: string }
export function DeleteAccess({
    admin = false,
    onAccess,
}: {
    admin?: boolean
    onAccess?: (v: boolean) => void
}) {
    const [rows, set] = useState<Row[]>([]),
        [busy, lock] = useState(false)
    useEffect(() => {
        const abort = new AbortController()
        const refresh = async () => {
            try {
                const r = await fetch('/api/delete-access', { signal: abort.signal })
                if (!r.ok) throw Error()
                const data: Row[] = await r.json()
                if (!abort.signal.aborted) {
                    set(data)
                    onAccess?.(data[0]?.lead_delete_access === 'ON')
                }
            } catch {
                if (!abort.signal.aborted) onAccess?.(false)
            }
        }
        void refresh()
        const timer = setInterval(refresh, 45000)
        return () => {
            abort.abort()
            clearInterval(timer)
        }
    }, [onAccess])
    async function send(id: string, state: string) {
        lock(true)
        try {
            const r = await fetch('/api/delete-access', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, state }),
            })
            if (!r.ok) throw Error()
            set((prev) =>
                prev
                    .map((x) => (x.id === id ? { ...x, lead_delete_access: state } : x))
                    .filter((x) => !admin || x.lead_delete_access !== 'OFF'),
            )
            toast.success(admin ? 'مجوز به‌روز شد' : 'درخواست به مدیر کل ارسال شد')
        } catch {
            toast.error('درخواست انجام نشد. صفحه را تازه کنید.')
        } finally {
            lock(false)
        }
    }
    if (!rows.length) return null
    return (
        <section
            className={
                admin
                    ? 'space-y-2 rounded-xl border bg-card p-3 text-sm'
                    : 'col-span-2 text-xs text-muted-foreground'
            }
            dir="rtl"
        >
            {admin && <strong>درخواست‌های حذف تکی لید</strong>}
            {rows.map((x) => (
                <div key={x.id} className="flex flex-wrap items-center gap-2">
                    {admin ? (
                        <>
                            <span>
                                {x.first_name} {x.last_name} ·{' '}
                                {x.lead_delete_access === 'ON' ? 'فعال' : 'درخواست دسترسی به حذف لیدهای خود'}
                            </span>
                            {x.lead_delete_access === 'PENDING' && (
                                <Button size="sm" disabled={busy} onClick={() => send(x.id, 'ON')}>
                                    فعال‌سازی
                                </Button>
                            )}
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => send(x.id, 'OFF')}
                            >
                                {x.lead_delete_access === 'ON' ? 'لغو مجوز' : 'رد درخواست'}
                            </Button>
                        </>
                    ) : x.lead_delete_access === 'OFF' ? (
                        <Button
                            className="max-sm:w-full gap-2 text-foreground"
                            variant="outline"
                            disabled={busy}
                            onClick={() => send(x.id, 'PENDING')}
                        >
                            <ShieldCheck className="size-4" />
                            درخواست مجوز حذف لید
                        </Button>
                    ) : x.lead_delete_access === 'ON' ? (
                        'حذف تکی لیدهای خودتان فعال است'
                    ) : (
                        'درخواست حذف لید در انتظار تأیید مدیر کل است'
                    )}
                </div>
            ))}
        </section>
    )
}
