'use client'

import { useState, useEffect, useCallback, useMemo, type FormEvent } from 'react'
import { Phone, FileText, Settings, Plus, MessageSquare, CalendarClock, Search, Download, RefreshCw, ArrowLeft, User, Clock, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import PaginationFooter from '@/components/crm/pagination-footer'
import EmptyState from '@/components/crm/empty-state'
import { formatJalaliDateTime, parseStoredDate, sanitizePersianDateInput } from '@/lib/persian-date'
import { csvCell } from '@/lib/csv'
import { useCRMStore } from '@/lib/store'

interface Person { id: string; first_name: string; last_name: string }
interface Lead extends Person { phone_number: string }
interface Interaction {
    id: string
    lead_id: string
    agent_id: string
    interaction_type: 'CALL' | 'NOTE' | 'SYSTEM'
    content: string
    next_followup_date: string | null
    createdAt: string
    lead: Lead
    agent: Person
}
const types = {
    CALL: { label: 'تماس', icon: Phone },
    NOTE: { label: 'یادداشت', icon: FileText },
    SYSTEM: { label: 'رویداد خودکار', icon: Settings },
}
const statusNames: Record<string,string> = {NEW:'جدید',CONTACTED:'تماس گرفته شده',IN_PROGRESS:'در حال پیگیری',CONVERTED:'تبدیل شده',LOST:'ناموفق',QUALIFIED:'تأیید صلاحیت شده'}
const interactionText = (item: Interaction) => {
    if (item.interaction_type !== 'SYSTEM') return item.content
    const status = /^Lead status changed from (\w+) to (\w+)$/.exec(item.content)
    if (status) return `وضعیت لید از «${statusNames[status[1]] || status[1]}» به «${statusNames[status[2]] || status[2]}» تغییر کرد.`
    const source = /^Lead created from source: (.+)$/.exec(item.content)
    if (source) {
        const sources: Record<string,string> = {manual:'دستی',website:'وب‌سایت',campaign:'کمپین',referral:'معرفی'}
        return `لید جدید از منبع «${sources[source[1]] || source[1]}» ثبت شد.`
    }
    return item.content
}
const PAGE_SIZE = 15
const fullName = (person: Person) => `${person.first_name} ${person.last_name}`.trim()
const normalize = (text: string) => text.replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase()

export default function InteractionsPage() {
    const { currentUser, setActiveView, setSelectedLeadId } = useCRMStore()
    const [interactions, setInteractions] = useState<Interaction[]>([])
    const [leads, setLeads] = useState<Lead[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(false)
    const [query, setQuery] = useState('')
    const [filterLead, setFilterLead] = useState('all')
    const [filterAgent, setFilterAgent] = useState('all')
    const [filterType, setFilterType] = useState('all')
    const [filterFollowup, setFilterFollowup] = useState('all')
    const [page, setPage] = useState(1)
    const [dialogOpen, setDialogOpen] = useState(false)
    const [saving, setSaving] = useState(false)
    const [formLead, setFormLead] = useState('')
    const [formType, setFormType] = useState<'CALL' | 'NOTE'>('CALL')
    const [content, setContent] = useState('')
    const [hasFollowup, setHasFollowup] = useState(false)
    const [followup, setFollowup] = useState('')

    const fetchInteractions = useCallback(async (signal?: AbortSignal) => {
        setLoading(true)
        try {
            const response = await fetch('/api/interactions', { signal })
            if (!response.ok) throw new Error('Interaction loading failed')
            setInteractions(await response.json())
            setLoadError(false)
        } catch (error) {
            if (!(error instanceof Error && error.name === 'AbortError')) setLoadError(true)
        } finally { if (!signal?.aborted) setLoading(false) }
    }, [])
    useEffect(() => {
        const controller = new AbortController()
        void fetchInteractions(controller.signal)
        fetch('/api/leads', {signal: controller.signal})
            .then(response => { if (!response.ok) throw new Error(); return response.json() })
            .then(setLeads)
            .catch(error => { if (error.name !== 'AbortError') toast.error('دریافت لیست لیدها ناموفق بود؛ صفحه را بازخوانی کنید.') })
        return () => controller.abort()
    }, [fetchInteractions])
    useEffect(() => { setPage(1) }, [query,filterLead,filterAgent,filterType,filterFollowup])
    const agents = useMemo(() => Array.from(new Map(interactions.map(item => [item.agent.id,item.agent])).values()), [interactions])
    const filterLeads = useMemo(() => Array.from(new Map([...leads,...interactions.map(item => item.lead)].map(lead => [lead.id,lead])).values()), [leads,interactions])
    const filtered = useMemo(() => interactions.filter(item => {
        const date = parseStoredDate(item.next_followup_date)
        return (filterLead === 'all' || item.lead_id === filterLead)
            && (filterAgent === 'all' || item.agent_id === filterAgent)
            && (filterType === 'all' || item.interaction_type === filterType)
            && (filterFollowup === 'all' || (filterFollowup === 'scheduled' ? !!date : !date))
            && (!query.trim() || normalize([fullName(item.lead),item.lead.phone_number,fullName(item.agent),interactionText(item)].join(' ')).includes(normalize(query.trim())))
    }), [interactions,filterLead,filterAgent,filterType,filterFollowup,query])
    const pageCount = Math.max(1,Math.ceil(filtered.length / PAGE_SIZE))
    const currentPage = Math.min(page,pageCount)
    const visible = filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE)
    const hasFilters = !!query || [filterLead,filterAgent,filterType,filterFollowup].some(value => value !== 'all')
    const clearFilters = () => { setQuery(''); setFilterLead('all'); setFilterAgent('all'); setFilterType('all'); setFilterFollowup('all') }
    const openCreate = () => { setFormLead(filterLead === 'all' ? '' : filterLead); setFormType('CALL'); setContent(''); setFollowup(''); setHasFollowup(false); setDialogOpen(true) }
    const openLead = (id: string) => { setSelectedLeadId(id); setActiveView('lead-detail') }
    const save = async (event: FormEvent) => {
        event.preventDefault()
        if (saving || !currentUser || !formLead || !content.trim()) return
        const nextDate = hasFollowup ? sanitizePersianDateInput(followup) : null
        if (hasFollowup && !nextDate) { toast.error('تاریخ و ساعت پیگیری بعدی را انتخاب کنید'); return }
        setSaving(true)
        try {
            const response = await fetch('/api/interactions', {
                method:'POST', headers:{'Content-Type':'application/json'},
                body:JSON.stringify({lead_id:formLead,agent_id:currentUser.id,interaction_type:formType,content:content.trim(),next_followup_date:nextDate}),
            })
            if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'ثبت تعامل ناموفق بود') }
            setDialogOpen(false)
            toast.success('تعامل به نام شما ثبت شد')
            await fetchInteractions()
        } catch (error) { toast.error(error instanceof Error ? error.message : 'ثبت تعامل ناموفق بود') }
        finally { setSaving(false) }
    }
    const exportCSV = () => {
        const rows: unknown[][] = [['لید','شماره تماس','ثبت‌کننده','نوع تعامل','نتیجه و توضیحات','زمان ثبت','پیگیری بعدی'],...filtered.map(item => [fullName(item.lead),item.lead.phone_number,fullName(item.agent),types[item.interaction_type]?.label,interactionText(item),formatJalaliDateTime(item.createdAt),item.next_followup_date ? formatJalaliDateTime(item.next_followup_date) : 'تعیین نشده'])]
        const url = URL.createObjectURL(new Blob(['\ufeff'+rows.map(row => row.map(csvCell).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'}))
        const link = document.createElement('a'); link.href=url; link.download='amin-interactions.csv'; link.click(); URL.revokeObjectURL(url)
    }
    return (
        <div dir="rtl" className="space-y-5">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div><h1 className="text-2xl font-bold">تعاملات و پیگیری‌ها</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">تاریخچهٔ تماس‌ها و یادداشت‌ها؛ ببینید چه کسی با کدام لید صحبت کرده و قدم بعدی چیست.</p></div>
                <div className="flex shrink-0 flex-wrap gap-2"><Button variant="outline" onClick={exportCSV} disabled={loading || loadError || !filtered.length}><Download className="size-4" />خروجی همین نتایج</Button><Button onClick={openCreate}><Plus className="size-4" />ثبت تعامل</Button></div>
            </header>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[{label:'نتایج فعلی',value:filtered.length,icon:MessageSquare},{label:'تماس ثبت‌شده',value:filtered.filter(i=>i.interaction_type==='CALL').length,icon:Phone},{label:'یادداشت',value:filtered.filter(i=>i.interaction_type==='NOTE').length,icon:FileText},{label:'دارای پیگیری بعدی',value:filtered.filter(i=>!!parseStoredDate(i.next_followup_date)).length,icon:CalendarClock}].map(({label,value,icon:Icon}) => <div key={label} className="flex items-center gap-3 rounded-2xl border bg-card p-4"><span className="rounded-xl bg-muted p-2.5"><Icon className="size-4" /></span><div><p className="text-xl font-bold tabular-nums">{loading || loadError ? '—' : value.toLocaleString('fa-IR')}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div></div>)}
            </div>
            <section aria-label="جستجو و فیلتر تعاملات" className="space-y-4 rounded-2xl border bg-card p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="relative flex-1"><Search className="absolute right-3 top-3 size-4 text-muted-foreground" /><Input aria-label="جستجوی تعاملات" value={query} onChange={event=>setQuery(event.target.value)} placeholder="جستجوی نام، شماره تماس یا متن تعامل…" className="pr-10" /></div><Button variant="ghost" onClick={()=>void fetchInteractions()} disabled={loading} aria-label="بازخوانی تعاملات"><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /></Button></div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="نوع تعامل">{[{value:'all',label:'همه تعاملات'},...Object.entries(types).map(([value,type])=>({value,label:type.label}))].map(tab => <Button key={tab.value} variant={filterType===tab.value?'default':'outline'} size="sm" aria-pressed={filterType===tab.value} onClick={()=>setFilterType(tab.value)}>{tab.label}</Button>)}</div>
                <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-2"><Label htmlFor="interaction-filter-lead">لید</Label><Select value={filterLead} onValueChange={setFilterLead} dir="rtl"><SelectTrigger id="interaction-filter-lead" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">همه لیدها</SelectItem>{filterLeads.map(lead=><SelectItem key={lead.id} value={lead.id}>{fullName(lead) || lead.phone_number}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label htmlFor="interaction-filter-agent">ثبت‌کننده</Label><Select value={filterAgent} onValueChange={setFilterAgent} dir="rtl"><SelectTrigger id="interaction-filter-agent" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">همه همکاران</SelectItem>{agents.map(agent=><SelectItem key={agent.id} value={agent.id}>{fullName(agent)}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label htmlFor="interaction-filter-followup">قدم بعدی</Label><Select value={filterFollowup} onValueChange={setFilterFollowup} dir="rtl"><SelectTrigger id="interaction-filter-followup" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">همه موارد</SelectItem><SelectItem value="scheduled">دارای زمان پیگیری</SelectItem><SelectItem value="none">بدون زمان پیگیری</SelectItem></SelectContent></Select></div>
                </div>
                {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}><X className="size-3" />پاک کردن فیلترها</Button>}
            </section>
            <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">تاریخچه، از جدید به قدیم</h2><span className="text-xs text-muted-foreground">{loading ? 'در حال دریافت…' : `${filtered.length.toLocaleString('fa-IR')} نتیجه`}</span></div>
            {loadError ? <div role="alert" className="rounded-2xl border bg-card p-6 text-center"><p>دریافت تعاملات ناموفق بود.</p><Button variant="outline" className="mt-3" onClick={()=>void fetchInteractions()}>تلاش دوباره</Button></div> : loading ? <div className="space-y-3" aria-label="در حال بارگذاری تعاملات">{[1,2,3].map(key=><Skeleton key={key} className="h-44 rounded-2xl" />)}</div> : !filtered.length ? <EmptyState icon={MessageSquare} title="تعاملی پیدا نشد" description={hasFilters ? 'جستجو یا فیلترها را تغییر دهید تا نتایج بیشتری ببینید.' : 'پس از تماس با لید، نتیجه را از «ثبت تعامل» اضافه کنید.'} /> : <div className="space-y-3">{visible.map(item => {
                const type = types[item.interaction_type] || types.SYSTEM
                const Icon = type.icon
                const next = parseStoredDate(item.next_followup_date)
                const isPast = next && next.getTime() < Date.now()
                return <article key={item.id} className="rounded-2xl border bg-card p-4 transition-colors duration-150 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-muted p-2.5"><Icon className="size-4" /></span><div><button className="text-right font-semibold hover:underline" onClick={()=>openLead(item.lead.id)}>{fullName(item.lead) || item.lead.phone_number}</button><p className="mt-1 text-xs text-muted-foreground"><span className="ml-1">لید</span><bdi>{item.lead.phone_number}</bdi></p></div></div><Badge variant="outline">{type.label}</Badge></div>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-y py-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><User className="size-3.5" />ثبت‌کننده: <strong className="font-medium text-foreground">{fullName(item.agent)}</strong></span><time className="inline-flex items-center gap-1.5" dateTime={item.createdAt}><Clock className="size-3.5" />{formatJalaliDateTime(item.createdAt)}</time></div>
                    <div className="py-4"><h3 className="mb-2 text-xs font-medium text-muted-foreground">{item.interaction_type==='CALL' ? 'نتیجهٔ تماس' : item.interaction_type==='NOTE' ? 'متن یادداشت' : 'شرح رویداد'}</h3><p className="whitespace-pre-wrap break-words text-sm leading-7">{interactionText(item)}</p></div>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 p-3"><div className="flex items-start gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">پیگیری بعدی</p><p className="mt-1 text-sm font-medium">{next ? formatJalaliDateTime(next) : item.next_followup_date ? 'تاریخ قدیمی نیاز به اصلاح دارد' : 'تعیین نشده'}</p>{isPast && <p className="mt-1 text-xs text-muted-foreground">این زمان گذشته است؛ سابقهٔ لید را بررسی کنید.</p>}</div></div><Button variant="ghost" size="sm" onClick={()=>openLead(item.lead.id)}>پروندهٔ لید<ArrowLeft className="size-3.5" /></Button></div>
                </article>
            })}<PaginationFooter currentPage={currentPage} totalItems={filtered.length} itemsPerPage={PAGE_SIZE} onPageChange={setPage} /></div>}
            <Dialog open={dialogOpen} onOpenChange={open=>{if(!saving)setDialogOpen(open)}}><DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><form onSubmit={save} className="space-y-5"><DialogHeader className="text-right"><DialogTitle>ثبت تماس یا یادداشت</DialogTitle><DialogDescription>نتیجهٔ تعامل را بنویسید و در صورت نیاز زمان پیگیری بعدی را مشخص کنید.</DialogDescription></DialogHeader>
                <div className="rounded-xl bg-muted/40 p-3 text-xs leading-6 text-muted-foreground">ثبت‌کننده: <strong className="text-foreground">{currentUser ? fullName(currentUser) : '—'}</strong> · تعامل به نام حساب فعلی ثبت می‌شود.</div>
                <div className="space-y-2"><Label htmlFor="new-interaction-lead">۱. برای کدام لید؟ *</Label><Select value={formLead} onValueChange={setFormLead} dir="rtl" disabled={saving}><SelectTrigger id="new-interaction-lead" className="w-full"><SelectValue placeholder="نام یا شماره لید را انتخاب کنید" /></SelectTrigger><SelectContent>{leads.map(lead=><SelectItem key={lead.id} value={lead.id}>{fullName(lead)} · {lead.phone_number}</SelectItem>)}</SelectContent></Select>{!leads.length && <p className="text-xs text-muted-foreground">برای ثبت تعامل ابتدا یک لید ایجاد کنید.</p>}</div>
                <fieldset disabled={saving} className="space-y-2"><legend className="mb-2 text-sm font-medium">۲. چه کاری انجام شد؟</legend><div className="grid grid-cols-2 gap-2">{(['CALL','NOTE'] as const).map(value=><Button type="button" key={value} variant={formType===value?'default':'outline'} aria-pressed={formType===value} onClick={()=>setFormType(value)}>{types[value].label}</Button>)}</div></fieldset>
                <div className="space-y-2"><Label htmlFor="interaction-result">{formType==='CALL'?'نتیجهٔ تماس *':'متن یادداشت *'}</Label><Textarea id="interaction-result" required maxLength={5000} disabled={saving} value={content} onChange={event=>setContent(event.target.value)} rows={4} placeholder={formType==='CALL'?'مثلاً: دربارهٔ دوره توضیح دادم؛ قرار شد فردا برای تصمیم نهایی تماس بگیریم.':'اطلاعاتی که همکار بعدی باید دربارهٔ این لید بداند…'} className="resize-y leading-7" /></div>
                <div className="space-y-3 rounded-xl border p-3"><div className="flex items-center justify-between gap-3"><Label htmlFor="interaction-followup-toggle">۳. پیگیری بعدی لازم است؟</Label><Switch id="interaction-followup-toggle" checked={hasFollowup} onCheckedChange={setHasFollowup} disabled={saving} /></div>{hasFollowup ? <div className="space-y-2"><Label htmlFor="interaction-followup-date">تاریخ و ساعت شمسی *</Label><PersianDateInput id="interaction-followup-date" type="datetime-local" disabled={saving} value={followup} onChange={event=>setFollowup(sanitizePersianDateInput(event.target.value)||'')} /></div> : <p className="text-xs text-muted-foreground">این تعامل بدون زمان پیگیری ثبت می‌شود.</p>}</div>
                <DialogFooter className="gap-2"><Button type="submit" disabled={saving || !currentUser || !formLead || !content.trim() || (hasFollowup&&!followup)}>{saving?'در حال ثبت…':'ثبت تعامل'}</Button><Button type="button" variant="outline" disabled={saving} onClick={()=>setDialogOpen(false)}>انصراف</Button></DialogFooter>
            </form></DialogContent></Dialog>
        </div>
    )
}
