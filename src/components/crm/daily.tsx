'use client'
import { useState, useEffect } from 'react'
import { useCRMStore } from '@/lib/store'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, UserRound } from 'lucide-react'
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
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="v4-icon v4-blue">
                        <ChartNoAxesColumn size={19} />
                    </span>
                    <h2>عملکرد روزانه</h2>
                </div>
                <Select
                    dir="rtl"
                    value={who || 'all'}
                    onValueChange={(v) => {
                        select(v === 'all' ? '' : v)
                        more(15)
                    }}
                >
                    <SelectTrigger aria-label="انتخاب کارشناس" className="w-full rounded-xl sm:w-56">
                        <UserRound className="size-4" />
                        <SelectValue placeholder="همه اعضا" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64 rounded-xl">
                        <SelectItem value="all">همه اعضا</SelectItem>
                        {data?.members.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                                {names.get(m.id)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-2">
                <Button
                    variant="outline"
                    size="icon"
                    aria-label="هفته قبل"
                    onClick={() => pick(shift(day, -7))}
                >
                    <ChevronRight />
                </Button>
                <div className="min-w-0 flex-1 sm:max-w-64">
                    <PersianDateInput
                        type="date"
                        value={day}
                        onChange={(e) => {
                            if (e.target.value && Number.isFinite(Date.parse(e.target.value)))
                                pick(e.target.value)
                        }}
                    />
                </div>
                <Button
                    variant="outline"
                    size="icon"
                    aria-label="هفته بعد"
                    onClick={() => pick(shift(day, 7))}
                >
                    <ChevronLeft />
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
                                        'min-w-0 rounded-xl border p-3 transition-colors text-right text-xs leading-6 ' +
                                        (i === index
                                            ? 'bg-foreground text-background shadow-sm'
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
                                        <div key={k} className="mt-1 flex justify-between">
                                            <span>{k}</span>
                                            <b>
                                                {r.filter((x) => x.kind === k).length.toLocaleString('fa-IR')}
                                            </b>
                                        </div>
                                    ))}
                                </button>
                            )
                        })}
                    </div>
                    <div className="v4-row">
                        <strong>
                            {new Date(day).toLocaleDateString('fa-IR', { ...zone, dateStyle: 'full' })}
                        </strong>
                        <span className="v4-badge">{details.length.toLocaleString('fa-IR')} فعالیت</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        زمان تهران · گزارش‌ها شامل یادداشت‌های ثبت‌شده هستند. رویدادهای سیستمی جدا نمایش داده
                        می‌شوند.
                    </p>
                    {details.slice(0, limit).map((x, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-3 border-t py-3 text-sm">
                            <time className="v4-badge">
                                {new Date(x.date).toLocaleTimeString('fa-IR', zone)}
                            </time>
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
                            <span className="w-full break-words leading-7 text-muted-foreground">
                                {x.content}
                            </span>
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
