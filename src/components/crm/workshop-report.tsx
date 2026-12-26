'use client'
import { useEffect, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { workshops } from '@/lib/journey'
const percent = (value: number, total: number) =>
    total ? (value / total).toLocaleString('fa-IR', { style: 'percent', maximumFractionDigits: 1 }) : '—'
export function WorkshopReport({ range }: { range: { start: Date; end: Date } }) {
    const [workshop, choose] = useState('all')
    const [data, setData] = useState<{ failed: number; steps: number[] } | null>(null)
    const [error, setError] = useState(false)
    useEffect(() => {
        const controller = new AbortController()
        const params = new URLSearchParams({ start: range.start.toISOString(), end: range.end.toISOString() })
        if (workshop !== 'all') params.set('workshop', workshop)
        setData(null)
        setError(false)
        fetch('/api/leads/workshop-report?' + params, { signal: controller.signal })
            .then(async (res) => {
                if (!res.ok) throw Error()
                const result = await res.json()
                if (!controller.signal.aborted) setData(result)
            })
            .catch(() => {
                if (!controller.signal.aborted) setError(true)
            })
        return () => controller.abort()
    }, [range, workshop])
    return (
        <section className="v4-card space-y-4" dir="rtl">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-bold">مسیر جذب از کارگاه</h2>
                <Select dir="rtl" value={workshop} onValueChange={choose}>
                    <SelectTrigger aria-label="گزارش کارگاه" className="w-full sm:w-56">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">همهٔ کارگاه‌ها</SelectItem>
                        {workshops.map((w) => (
                            <SelectItem key={w} value={w}>
                                {w}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {!data ? (
                <p role="status">{error ? 'گزارش دریافت نشد' : 'در حال دریافت گزارش…'}</p>
            ) : (
                <>
                    <div className="flex flex-wrap gap-4 text-sm">
                        <span>
                            کل تماس‌ها <b>{data.steps[0].toLocaleString('fa-IR')}</b>
                        </span>
                        <span>
                            تماس ناموفق <b>{data.failed.toLocaleString('fa-IR')}</b>
                        </span>
                        <span>
                            تبدیل کل تماس‌ها به ثبت‌نام <b>{percent(data.steps[4], data.steps[0])}</b>
                        </span>
                    </div>
                    {['تماس موفق', 'تأیید حضور', 'حضور در کارگاه', 'ثبت‌نام دوره'].map((name, i) => {
                        const n = data.steps[i + 1],
                            base = data.steps[i]
                        return (
                            <div key={name} className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span>{name}</span>
                                    <span className="tabular-nums">
                                        {n.toLocaleString('fa-IR')} از {base.toLocaleString('fa-IR')} ·{' '}
                                        <strong>{percent(n, base)}</strong>
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full"
                                        style={{
                                            width: (base ? (100 * n) / base : 0) + '%',
                                            background: [
                                                'var(--amin-blue)',
                                                'var(--amin-purple)',
                                                'var(--amin-gold)',
                                                'var(--amin-green)',
                                            ][i],
                                        }}
                                    />
                                </div>
                            </div>
                        )
                    })}
                    <p className="text-xs leading-6 text-muted-foreground">
                        مبنای گزارش، تماس‌های ثبت‌شده در مسیر کارگاه در بازهٔ انتخابی است. هر تماس مجدد جدا
                        حساب می‌شود. درصد هر ردیف نسبت به مرحلهٔ قبلی است. خط تیره یعنی هنوز مبنایی برای محاسبه
                        وجود ندارد.
                    </p>
                </>
            )}
        </section>
    )
}
