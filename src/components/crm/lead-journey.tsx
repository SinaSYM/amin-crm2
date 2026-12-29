'use client'

import { MovementSummary } from './movement-fields'
import type { Movement } from '@/lib/movement'
import { useState, useEffect } from 'react'
import { toast } from './crm-toast'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import { Button } from '@/components/ui/button'
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select'
import { CRM_ROLE_LABELS, SALES_DEPARTMENT_LABELS } from '@/lib/crm-roles'
import { laneIndex, workshops, stages, transitions } from '@/lib/journey'
import { ArrowRightLeft, CalendarCheck } from 'lucide-react'

export interface Journey {
    movement?: Movement | null
    status: string
    createdAt: string
    interactions?: {next_followup_date?:string|null}[]
    id: string
    updatedAt: string
    occupation: string
    business_module: string
    workshop: string
    workshop_stage: string
}

type Agent = { role:keyof typeof CRM_ROLE_LABELS; id: string; first_name: string; last_name: string; department: string }

export function LeadJourney({ lead, refresh }: { lead: Journey; refresh: (sent: boolean) => void }) {
    const [event, setEvent] = useState(lead.workshop || '')
    const [due, setDue] = useState('')
    const [busy, setBusy] = useState(false)
    const [agents, setAgents] = useState<Agent[] | null>(null)
    const [recipient, setRecipient] = useState('')
    const [confirm, setConfirm] = useState(false)
    const url = '/api/leads/' + lead.id + '/assign'
    const stage = lead.workshop_stage || 'NEW'
    const next = transitions[stage] || []
    useEffect(() => {
        const controller = new AbortController()
        fetch(url, { signal: controller.signal })
            .then(async (r) => {
                if (!r.ok) throw new Error()
                setAgents(await r.json())
            })
            .catch(() => {
                if (!controller.signal.aborted) toast.error('دریافت همکاران انجام نشد')
            })
        return () => controller.abort()
    }, [url])
    async function save(action: string) {
        const sent = action === 'transfer'
        setBusy(true)
        try {
            const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    updatedAt: lead.updatedAt,
                    due: action === 'RETARGET' ? due : '',
                    ...(sent
                        ? { assigned_to_id: recipient }
                        : {
                              stage: action,
                              workshop: stage==='NEW'||['REACHED', 'MISSED'].includes(action) ? event : lead.workshop,
                          }),
                }),
            })
            if (!r.ok) {
                toast.error((await r.json()).error)
                return
            }
            toast.success(sent ? 'لید ارجاع شد' : 'مرحلهٔ کارگاه ثبت شد')
            refresh(sent)
        } catch {
            toast.error('ارتباط با سرور برقرار نشد')
        } finally {
            setBusy(false)
        }
    }

    const index = laneIndex(lead)
    return (
        <section
            dir="rtl"
            className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-sm text-card-foreground"
        >
            <MovementSummary lead={lead}/>
            <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-muted px-2 py-1">شغل · {lead.occupation || 'ثبت نشده'}</span>
                {lead.business_module && (
                    <span className="rounded-md bg-muted px-2 py-1">{lead.business_module}</span>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <CalendarCheck className="size-4" />
                <strong>مسیر کارگاه</strong>
                {lead.workshop && <span className="text-muted-foreground">{lead.workshop}</span>}
                <span className="ms-auto rounded-full bg-primary px-3 py-1 text-xs text-primary-foreground">
                    {stages[stage]}
                </span>
            </div>
            <ol className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-center text-[11px]">
                {['تماس',stage==='MISSED'?'ناموفق':'نتیجه تماس','دعوت',stage==='ABSENT'?'غیبت':'حضور','پیگیری','ثبت‌نام'].map(
                    (label, i) => (
                        <li
                            key={label}
                            aria-current={i === index ? 'step' : undefined}
                            className={i === index ? 'font-bold' : 'text-muted-foreground'}
                        >
                            <div
                                className={
                                    'mb-2 h-1.5 rounded-full ' +
                                    (i === index
                                        ? stage === 'ABSENT'
                                            ? 'bg-amber-500'
                                            : 'bg-primary'
                                        : 'bg-muted')
                                }
                            />
                            {label}
                        </li>
                    ),
                )}
            </ol>
            {next.includes('REACHED') && (
                <Select dir="rtl" value={event} onValueChange={setEvent}>
                    <SelectTrigger className="w-full" aria-label="انتخاب کارگاه">
                        <SelectValue placeholder="انتخاب کارگاه" />
                    </SelectTrigger>
                    <SelectContent>
                        {workshops.map((w) => (
                            <SelectItem value={w} key={w}>
                                {w}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            {stage === 'PRESENT' && (
                <p className="text-xs leading-6 text-muted-foreground">
                    ثبت نتیجه فقط در آمار کارگاه لحاظ می‌شود. برای ایجاد پروندهٔ دانشجو از تبدیل لید استفاده
                    کنید.
                </p>
            )}
            {next.includes('RETARGET') && (
                <label className="block space-y-2 text-xs">
                    زمان تماس مجدد (اختیاری)
                    <PersianDateInput
                        type="datetime-local"
                        value={due}
                        onChange={(e) => setDue(e.target.value)}
                    />
                    <span className="block text-muted-foreground">
                        با انتخاب زمان و ثبت هدف‌گیری مجدد، یک تسک پیگیری ساخته می‌شود.
                    </span>
                </label>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
                {next.map((action, i) => (
                    <Button
                        type="button"
                        key={action}
                        disabled={busy || (!event && (stage==='NEW'||['REACHED', 'MISSED'].includes(action)))}
                        variant={i ? 'outline' : 'default'}
                        className="min-h-11 flex-1 rounded-lg"
                        onClick={() => save(action)}
                    >
                        {action === 'INVITED'
                            ? 'دعوت شد، منتظر پاسخ'
                            : action === 'REGISTERED'
                              ? 'ثبت نتیجهٔ ثبت‌نام'
                              : stages[action]}
                    </Button>
                ))}
            </div>
            <div className="space-y-3 border-t pt-3">
                <strong className="flex items-center gap-2">
                    <ArrowRightLeft className="size-4" />
                    ارجاع به همکار
                </strong>
                {agents?.length ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <Select
                            dir="rtl"
                            value={recipient}
                            onValueChange={(v) => {
                                setRecipient(v)
                                setConfirm(false)
                            }}
                        >
                            <SelectTrigger
                                className="min-h-11 w-full min-w-0 sm:flex-1"
                                aria-label="کارشناس مقصد"
                            >
                                <SelectValue placeholder="انتخاب کارشناس یا مدیر" />
                            </SelectTrigger>
                            <SelectContent>
                                {agents.map((a) => (
                                    <SelectItem value={a.id} key={a.id}>
                                        {a.first_name} {a.last_name} · {CRM_ROLE_LABELS[a.role]} ·{' '}
                                        {SALES_DEPARTMENT_LABELS[a.department] || a.department}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            type="button"
                            className="rounded-lg"
                            disabled={!recipient || busy}
                            variant={confirm ? 'default' : 'outline'}
                            onClick={() => (confirm ? save('transfer') : setConfirm(true))}
                        >
                            {confirm ? 'تأیید انتقال مسئولیت' : 'ارجاع لید'}
                        </Button>
                    </div>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        {agents ? 'کارشناس دیگری در محدودهٔ شما نیست.' : 'در حال دریافت همکاران…'}
                    </p>
                )}
                {confirm && (
                    <p className="text-xs text-muted-foreground">
                        پس از انتقال ممکن است این لید از فهرست شما خارج شود. ثبت‌کننده تغییر نمی‌کند.
                    </p>
                )}
            </div>
        </section>
    )
}
