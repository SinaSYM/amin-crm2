import { Input } from '@/components/ui/input'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import { Select, SelectTrigger, SelectValue, SelectItem, SelectContent } from '@/components/ui/select'
import { labels, options, progress, type Movement, type Key } from '@/lib/movement'
import { sanitizePersianDateInput } from '@/lib/persian-date'
import type { Journey } from './lead-journey'

const hints: Movement = {
    entry: 'پیش‌فرض تاریخ ثبت',
    position: 'مدیر فروش، تصمیم‌گیرنده اصلی',
    industry: 'تولید مواد غذایی، مصالح',
    kind: 'تولیدی، پخش، سازمانی، تکراری',
    action: 'تماس، بیزینس گپ، واریز',
    employees: 'مثلاً ۷',
}
export function MovementFields({
    value: m,
    change,
    lead,
    due,
}: {
    value: Movement
    change: (v: Movement) => void
    lead?: Journey | null
    due: boolean
}) {
    const locked = lead && lead.workshop_stage !== 'NEW'
    function field(k: Key) {
        const list = options[k]
        const set = (v: string) => change({ ...m, [k]: v })
        return (
            <div key={k} className="min-w-0 space-y-1.5 text-xs">
                <span>
                    {labels[k]}{k==='contact'?' (اختیاری)':''}
                    {k === 'event' && m.invite === 'دعوت شد' ? ' (الزامی)' : ''}
                </span>
                {list ? (
                    <Select
                        dir="rtl"
                        value={m[k] || '-'}
                        onValueChange={(v) => set(v === '-' ? '' : v)}
                        disabled={!!locked && k==='event'}
                    >
                        <SelectTrigger aria-label={labels[k]} className="w-full min-w-0 text-sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="-">نامشخص</SelectItem>
                            {list.map((x) => (
                                <SelectItem key={x} value={x}>
                                    {x}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                ) : k === 'entry' ? (
                    <PersianDateInput
                        type="date"
                        aria-label={labels[k]}
                        placeholder={hints[k]}
                        value={m[k] || ''}
                        onChange={(e) => set(sanitizePersianDateInput(e.target.value) || '')}
                    />
                ) : (
                    <Input
                        aria-label={labels[k]}
                        placeholder={hints[k]}
                        maxLength={k === 'employees' ? 8 : 180}
                        inputMode={k === 'employees' ? 'numeric' : 'text'}
                        value={m[k] || ''}
                        onChange={(e) =>
                            set(
                                k === 'employees'
                                    ? e.target.value
                                          .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
                                          .replace(/\D/g, '')
                                    : e.target.value,
                            )
                        }
                    />
                )}
            </div>
        )
    }
    return (
        <fieldset className="min-w-0 space-y-3 border-t pt-3" dir="rtl">
            <legend className="text-sm font-semibold">اطلاعات اولیه و دعوت</legend>{lead&&<button type="button" className="rounded-lg border px-3 py-2 text-xs" onClick={()=>change({...m,contact:lead.movement?.contact||"",invite:lead.movement?.invite||""})}>بازگردانی ارتباط و دعوت به مقدار ذخیره‌شده</button>}
            <div className="grid gap-3 sm:grid-cols-2">
                {field('business')}{field('businessPhone')}{field('gender')}
                {field('employees')}
                {field('contact')}
                {field('invite')}
                {field('event')}{field('info')}
                {field('entry')}
            </div>
            <p className="text-xs leading-6 text-muted-foreground">
                {locked
                    ? 'ارتباط و دعوت اولیه قابل اصلاح است. برای تغییر مراحل بعدی از کارتابل استفاده کنید.'
                    : 'برای ثبت تماس در گزارش کارگاه، کارگاه مربوط را انتخاب کنید. حضور و غیبت در کارتابل ثبت می‌شود.'}
            </p>
            <details className="rounded-xl border p-3">
                <summary className="cursor-pointer text-sm font-medium">مشخصات مشتری و سطح اتکا</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {field('city')}
                    {field('position')}<div className="flex flex-wrap gap-1">{['تصمیم‌گیرنده اصلی','مدیر فروش','شریک'].map(v=><button type="button" className="rounded-lg border px-2 py-1 text-xs hover:bg-muted" key={v} onClick={()=>change({...m,position:v})}>{v}</button>)}</div>
                    {field('kind')}
                    {field('industry')}
                    {field('reliance')}
                </div>
            </details>
            <details className="rounded-xl border p-3">
                <summary className="cursor-pointer text-sm font-medium">حرکت پرونده، پیشنهاد و فروش</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {field('qualified')}
                    {field('offer')}
                    {field('detail')}
                    {field('moduleVisit')}
                    {field('sale')}
                    {field('state')}
                    {field('action')}
                    {field('stop')}
                </div>
            </details>
            <Indicators values={progress(m, lead?.workshop_stage, lead?.status, due)} />
        </fieldset>
    )
}
function Indicators({ values }: { values: Record<string, string> }) {
    return (
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted/60 p-3 text-xs">
            {Object.entries(values).map(([k, v]) => (
                <div key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="mt-1 font-semibold">{v}</dd>
                </div>
            ))}
        </dl>
    )
}
export function MovementSummary({ lead }: { lead: Journey }) {
    const m = lead.movement || {}
    const date = lead.interactions?.find((i) => i.next_followup_date)?.next_followup_date
    return (
        <>
            <Indicators values={progress(m, lead.workshop_stage, lead.status, !!date)} />
            <details>
                <summary className="cursor-pointer font-medium">جزئیات ثبت و حرکت لید</summary>
                <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                    <div>تاریخ ورود · {new Date(m.entry || lead.createdAt).toLocaleDateString('fa-IR')}</div>
                    {date && <div>تاریخ اقدام · {new Date(date).toLocaleString('fa-IR')}</div>}
                    {(Object.keys(labels) as Key[]).map((k) =>
                        k !== 'entry' && m[k] ? (
                            <div key={k} className="break-words">
                                <dt className="text-muted-foreground">{labels[k]}</dt>
                                <dd className="font-bold">{m[k]}</dd>
                            </div>
                        ) : null,
                    )}
                </dl>
            </details>
        </>
    )
}
