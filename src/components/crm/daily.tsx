'use client'
import { useState, useEffect } from 'react'
import { useCRMStore } from '@/lib/store'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import { Button } from '@/components/ui/button'
const zone = { timeZone: 'Asia/Tehran' }
const shift = (day: string, n: number) =>
    new Date(+new Date(day + 'T12:00:00Z') + 86400000 * n).toISOString().slice(0, 10)
type Week = {
    members: { id: string; first_name: string; last_name: string }[]
    rows: {
        date: string
        day: number
        agent: string
        id?: string
        title: string
        kind: string
        content: string
    }[]
}
export function Daily() {
    const { setSelectedLeadId, setActiveView, currentUser } = useCRMStore()
    const today = new Date().toLocaleDateString('sv-SE', zone)
    const [day, pick] = useState(today),
        [who, select] = useState(''),
        [data, set] = useState<Week>(),
        [failed, fail] = useState(false),
        [limit, more] = useState(15)
    const index = (new Date(day).getUTCDay() + 1) % 7,
        start = shift(day, -index)
    useEffect(() => {
        const c = new AbortController()
        set(undefined)
        fail(false)
        fetch('/api/daily?day=' + start, { signal: c.signal, cache: 'no-store' })
            .then((r) => {
                if (!r.ok) throw Error()
                return r.json()
            })
            .then((x) => {
                if (!c.signal.aborted) set(x)
            })
            .catch(() => {
                if (!c.signal.aborted) fail(true)
            })
        return () => c.abort()
    }, [start, currentUser?.id])
    const rows = data?.rows.filter((x) => !who || who === x.agent) || [],
        details = rows.filter((x) => x.day === index)
    const names = new Map(data?.members.map((m) => [m.id, m.first_name + ' ' + m.last_name]))
    return (
        <section className="v4-card space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <h2>عملکرد روزانه</h2>
                <select
                    className="rounded-lg border bg-background p-2"
                    value={who}
                    onChange={(e) => select(e.target.value)}
                >
                    <option value="">همه افراد مجاز</option>
                    {data?.members.map((m) => (
                        <option key={m.id} value={m.id}>
                            {names.get(m.id)}
                        </option>
                    ))}
                </select>
                <Button variant="outline" onClick={() => pick(shift(day, -7))}>
                    هفته قبل
                </Button>
                <div>
                    <PersianDateInput
                        type="date"
                        value={day}
                        onChange={(e) => {
                            if (e.target.value && Number.isFinite(Date.parse(e.target.value)))
                                pick(e.target.value)
                        }}
                    />
                </div>
                <Button variant="outline" onClick={() => pick(shift(day, 7))}>
                    هفته بعد
                </Button>
                <Button onClick={() => pick(today)}>امروز</Button>
            </div>
            {failed ? (
                'خطا در دریافت عملکرد'
            ) : !data ? (
                'در حال دریافت…'
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
                        {Array.from({ length: 7 }, (_, i) => {
                            const d = shift(start, i),
                                r = rows.filter((x) => x.day === i)
                            return (
                                <button
                                    key={d}
                                    aria-pressed={i === index}
                                    className={
                                        'rounded-xl border p-3 text-right text-xs leading-6 ' +
                                        (i === index
                                            ? 'bg-primary text-primary-foreground'
                                            : 'hover:bg-muted')
                                    }
                                    onClick={() => {
                                        pick(d)
                                        more(15)
                                    }}
                                >
                                    <strong>
                                        {new Date(d).toLocaleDateString('fa-IR', {
                                            ...zone,
                                            weekday: 'long',
                                            day: 'numeric',
                                            month: 'short',
                                        })}
                                    </strong>
                                    {['لید', 'تماس', 'گزارش'].map((k) => (
                                        <div key={k}>
                                            {k} ·{' '}
                                            {r.filter((x) => x.kind === k).length.toLocaleString('fa-IR')}
                                        </div>
                                    ))}
                                </button>
                            )
                        })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        زمان تهران · گزارش‌ها شامل یادداشت‌های ثبت‌شده هستند. رویدادهای سیستمی جدا نمایش داده
                        می‌شوند.
                    </p>
                    {details.slice(0, limit).map((x, i) => (
                        <div key={i} className="flex flex-wrap gap-2 border-t pt-2 text-sm">
                            <time>{new Date(x.date).toLocaleTimeString('fa-IR', zone)}</time>
                            <strong>
                                {names.get(x.agent)} · {x.kind}
                            </strong>
                            <button
                                disabled={!x.id}
                                className="font-bold enabled:underline"
                                onClick={() => {
                                    if (x.id) {
                                        setSelectedLeadId(x.id)
                                        setActiveView('lead-detail')
                                    }
                                }}
                            >
                                {x.title}
                            </button>
                            <span className="break-all">{x.content}</span>
                        </div>
                    ))}
                    {!details.length && 'در این روز فعالیتی ثبت نشده است.'}
                    {details.length > limit && (
                        <Button variant="outline" onClick={() => more(limit + 30)}>
                            نمایش بیشتر
                        </Button>
                    )}
                </>
            )}
        </section>
    )
}
