'use client'
import {Daily} from './daily'
import {DeleteAccess} from './delete-access'
import { WorkshopReport } from './workshop-report'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from './crm-toast'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarDays, Download, PieChart as PieIcon, Target, Users, CheckCircle2, TrendingUp, Wallet, Filter } from 'lucide-react'
import { gregorianToJalali, jalaliToGregorian, parseStoredDate } from '@/lib/persian-date'
import { useCRMStore } from '@/lib/store'

type Data = {
    totalLeads: number; convertedLeads: number; conversionRate: string; totalRevenue: number; totalEnrollments: number
    leadsBySource: Record<string, number>; leadStatusDistribution: { status: string; count: number }[]
    trendDates: { leads: string[]; enrollments: string[] }
    recentLeads: { id: string; first_name: string; last_name: string; source: string; status: string }[]
    upcomingFollowups: { id: string; content: string; agent?:{first_name:string;last_name:string}; next_followup_date: string; lead: { id:string; first_name: string; last_name: string } }[]
    leadsPerAgent: { id: string; name: string; leadsCount: number; interactionsCount: number }[]
}
type Period = 'week' | 'month' | 'year'
const colors = ['var(--amin-blue)', 'var(--amin-gold)', 'var(--amin-purple)', 'var(--amin-green)', 'var(--amin-red)']
const names: Record<string, string> = { NEW: 'جدید', CONTACTED: 'تماس گرفته شده', IN_PROGRESS: 'در حال پیگیری', CONVERTED: 'تبدیل شده', manual: 'دستی', website: 'وب‌سایت', campaign: 'کمپین', referral: 'معرفی' }
const fa = (n: number | string) => Number(n).toLocaleString('fa-IR')

export default function ReferenceDashboard({ legacy }: { legacy: ReactNode }) {
    const { currentUser, setActiveView,setSelectedLeadId } = useCRMStore()
    const [period, setPeriod] = useState<Period>('month')
    const [data, setData] = useState<Data | null>(null)
    const [error, setError] = useState(false)
    const [tasks,setTasks] = useState<{id:string;title:string;agent?:{first_name:string;last_name:string};due_date:string;status:string}[]>([])
    const [invalidTaskCount, setInvalidTaskCount] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        fetch('/api/tasks', {signal: controller.signal})
            .then(response => { if (!response.ok) throw new Error('Tasks unavailable'); return response.json() })
            .then(rows => {
                const all: {id:string;title:string;due_date:string;status:string}[] = Array.isArray(rows) ? rows : rows.tasks || []
                setInvalidTaskCount(all.filter(task => !parseStoredDate(task.due_date)).length)
                const today = new Date(); today.setHours(0,0,0,0)
                setTasks(all.filter(task => task.status !== 'COMPLETED' && !!parseStoredDate(task.due_date) && parseStoredDate(task.due_date)! >= today))
            })
            .catch(error => { if (error.name !== 'AbortError') setError(true) })
        return () => controller.abort()
    }, [])
    const [loading, setLoading] = useState(true)
    const [showLegacy, setShowLegacy] = useState(false)
    const range = useMemo(() => {
        const now = new Date()
        const [jy,jm] = gregorianToJalali(now.getFullYear(),now.getMonth()+1,now.getDate())
        const make = (y:number,m:number,d:number) => {const [gy,gm,gd]=jalaliToGregorian(y,m,d);return new Date(gy,gm-1,gd)}
        const start = period==='week'?new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+1)%7):make(jy,period==='year'?1:jm,1)
        const until = period==='week'?new Date(start.getFullYear(),start.getMonth(),start.getDate()+7):period==='year'?make(jy+1,1,1):make(jm===12?jy+1:jy,jm===12?1:jm+1,1)
        return {start,end:new Date(until.getTime()-1)}

    }, [period])
    useEffect(() => {
        const controller = new AbortController()
        const date = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        setLoading(true)
        fetch(`/api/dashboard?startDate=${encodeURIComponent(range.start.toISOString())}&endDate=${encodeURIComponent(range.end.toISOString())}`, { signal: controller.signal })
            .then((response) => { if (!response.ok) throw new Error(); return response.json() })
            .then((result) => { setData(result); setError(false) })
            .catch((err) => { if (err.name !== 'AbortError') setError(true) })
            .finally(() => { if (!controller.signal.aborted) setLoading(false) })
        return () => controller.abort()
    }, [range])
    const trend = useMemo(() => {
        const [jy] = gregorianToJalali(range.start.getFullYear(),range.start.getMonth()+1,range.start.getDate())
        const count=period==='year'?12:Math.round((range.end.getTime()+1-range.start.getTime())/86400000)
        return Array.from({length:count},(_,i)=>{
            const makeMonth=(m:number)=>{const [y,mo,d]=jalaliToGregorian(jy,m,1);return new Date(y,mo-1,d)}
            const start=period==='year'?makeMonth(i+1):new Date(range.start.getFullYear(),range.start.getMonth(),range.start.getDate()+i)
            const end=period==='year'?(i===11?new Date(range.end.getTime()+1):makeMonth(i+2)):new Date(start.getFullYear(),start.getMonth(),start.getDate()+1)
            const sum = (dates: string[]) => dates.filter((value) => { const date = new Date(value); return date >= start && date < end }).length
            return { label: start.toLocaleDateString('fa-IR', period === 'year' ? { month: 'short' } : { day: 'numeric', month: 'short' }), leads: sum(data?.trendDates?.leads ?? []), sales: sum(data?.trendDates?.enrollments ?? []) }
        })
    }, [data, period, range])
    const [exporting,setExporting] = useState(false)
    if (showLegacy) return <><button className="v4-pill" onClick={() => setShowLegacy(false)}>بازگشت به داشبورد</button>{legacy}</>
    const sources = Object.entries(data?.leadsBySource ?? {}).map(([key, value]) => ({ name: names[key] ?? key, value }))
    const total = data?.totalLeads ?? 0
    const openLead=(id:string,focus?:string)=>{setSelectedLeadId(id);setActiveView('lead-detail',focus)}
    const metrics = [
        { action:()=>setActiveView('leads',undefined,[range.start.toLocaleDateString('sv-SE'),range.end.toLocaleDateString('sv-SE')]),title: 'لیدهای دریافتی', value: fa(total), sub: 'مجموع ورودی بازه', icon: Users, color: 'blue' },
        { action:()=>setActiveView('calendar'),title: 'پیگیری‌های پیش رو', value: fa((data?.upcomingFollowups.length ?? 0) + tasks.length), sub: 'حداکثر ۷ پیگیری نمایش داده می‌شود', icon: CheckCircle2, color: 'gold' },
        { title: 'نرخ تبدیل', value: `${fa(data?.conversionRate ?? 0)}٪`, sub: `${fa(data?.convertedLeads ?? 0)} لید تبدیل شده`, icon: TrendingUp, color: 'green' },
        { title: 'درآمد تخمینی', value: fa(data?.totalRevenue ?? 0), sub: 'تومان', icon: Wallet, color: 'purple' },
    ]
    const exportReport = async () => {
        setExporting(true)
        try {
            const params = new URLSearchParams({format:'xlsx',startDate:range.start.toISOString(),endDate:range.end.toISOString()})
            const response = await fetch('/api/dashboard?'+params)
            if (!response.ok) throw new Error((await response.json()).error)
            const url = URL.createObjectURL(await response.blob())
            const link = document.createElement('a')
            link.href = url
            link.download = 'amin-dashboard-'+period+'-'+range.start.toISOString().slice(0,10)+'.xlsx'
            link.click()
            setTimeout(()=>URL.revokeObjectURL(url),30000)
        } catch (e) {
            toast.error(e instanceof Error && /[آ-ی]/.test(e.message) ? e.message : 'دانلود گزارش انجام نشد. دوباره تلاش کنید.')
        } finally { setExporting(false) }
    }

    return <div className="v4-dashboard" dir="rtl">
        <section className="v4-welcome v4-row"><div><div className="v4-muted">{new Date().toLocaleDateString('fa-IR', { dateStyle: 'full' })}</div><h1>سلام، {currentUser?.first_name} {currentUser?.last_name}<span style={{ color: 'var(--amin-accent)' }}>.</span></h1><p className="v4-muted">نمای کلی عملکرد فروش و فرصت‌های پیش رو.</p></div><div className="v4-tools"><button className="v4-pill" onClick={() => setPeriod(period === 'week' ? 'month' : period === 'month' ? 'year' : 'week')}><CalendarDays size={18}/>{period === 'week' ? 'هفته جاری' : period === 'month' ? 'ماه جاری' : 'سال جاری'}</button><button className="v4-pill" disabled={loading || exporting} onClick={exportReport}><Download size={18}/> {exporting ? "در حال ساخت…" : "دریافت گزارش"}</button></div></section>
        {invalidTaskCount > 0 && <p role="status" className="text-sm text-muted-foreground">{fa(invalidTaskCount)} وظیفه دارای تاریخ قدیمی نامعتبر است. <button className="underline" onClick={() => setActiveView('calendar')}>اصلاح در تقویم</button></p>}
        {error && <p role="alert">دریافت اطلاعات ناموفق بود. لطفاً صفحه را بازخوانی کنید.</p>}
        <div className="v4-metrics">{metrics.map(({ action,title, value, sub, icon: Icon, color }) => <article className="v4-card v4-metric relative" key={title}>{action&&<button type="button" aria-label={title} className="absolute inset-0 z-10 cursor-pointer rounded-[inherit] hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-primary" onClick={action}/>}<div className="v4-row"><strong>{title}</strong><span className={`v4-icon v4-${color}`}><Icon size={19}/></span></div><div className="v4-number">{loading ? '…' : value}</div><span className="v4-muted">{sub}</span></article>)}</div>
        {currentUser?.role !== "STUDENT" && <><Daily/>{currentUser?.role==="ADMIN"&&<DeleteAccess admin/>}<WorkshopReport range={range}/></>}
        <section className="v4-analytics"><article className="v4-card"><div className="v4-row v4-chart-head"><div><h2>روند جذب و تبدیل لید</h2><p className="v4-muted">مقایسه ورودی و ثبت‌نام در بازه انتخابی</p></div><div className="v4-segment">{(['week', 'month', 'year'] as Period[]).map((p, i) => <button key={p} className={p === period ? 'active' : ''} onClick={() => setPeriod(p)}>{['هفته', 'ماه', 'سال'][i]}</button>)}</div></div><div className="v4-trend" dir="ltr"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 20, right: 12, left: -20, bottom: 0 }}><defs><linearGradient id="v4blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--amin-blue)" stopOpacity={0.22}/><stop offset="100%" stopColor="var(--amin-blue)" stopOpacity={0}/></linearGradient><linearGradient id="v4green" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--amin-green)" stopOpacity={0.2}/><stop offset="100%" stopColor="var(--amin-green)" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false}/><YAxis allowDecimals={false} tickLine={false} axisLine={false}/><Tooltip/><Area name="لید دریافتی" type="monotone" dataKey="leads" stroke="var(--amin-blue)" strokeWidth={3} fill="url(#v4blue)"/><Area name="ثبت‌نام" type="monotone" dataKey="sales" stroke="var(--amin-green)" strokeWidth={3} fill="url(#v4green)"/></AreaChart></ResponsiveContainer></div><div className="v4-legend"><span><i style={{ background: colors[0] }}/> لید دریافتی</span><span><i style={{ background: colors[3] }}/> ثبت‌نام</span></div></article>
        <article className="v4-card"><div className="v4-row"><div><h2>منابع جذب لید</h2><p className="v4-muted">سهم هر کانال از ورودی‌ها</p></div><PieIcon size={19}/></div><div className="v4-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={sources.length ? sources : [{ name: 'بدون داده', value: 1 }]} dataKey="value" innerRadius={62} outerRadius={78} paddingAngle={5} stroke="none">{(sources.length ? sources : [{ name: '', value: 1 }]).map((s, i) => <Cell key={s.name} fill={sources.length ? colors[i % colors.length] : 'var(--amin-hover)'}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer><div className="v4-donut-label"><strong>{fa(total)}</strong><span>کل لیدها</span></div></div>{sources.map((s, i) => <div className="v4-source" key={s.name}><div className="v4-row"><span><i style={{ background: colors[i % colors.length] }}/>{s.name}</span><strong>{fa(total ? Math.round(s.value / total * 100) : 0)}٪</strong></div><div className="v4-track"><span style={{ width: `${total ? s.value / total * 100 : 0}%`, background: colors[i % colors.length] }}/></div></div>)}</article></section>
        <section className="v4-analytics"><article className="v4-card"><div className="v4-row"><div><h2>وضعیت فعلی لیدها</h2><p className="v4-muted">توزیع وضعیت لیدهای باز و بسته</p></div><Filter size={19}/></div><div className="v4-funnel">{data?.leadStatusDistribution.map((s, i) => <span key={s.status} style={{ flex: s.count, background: colors[i % colors.length] }}/>)}</div>{data?.leadStatusDistribution.map((s, i) => <div className="v4-source v4-row" key={s.status}><span><i style={{ background: colors[i % colors.length] }}/>{names[s.status] ?? s.status}</span><strong>{fa(s.count)} · {fa(total ? Math.round(s.count / total * 100) : 0)}٪</strong></div>)}</article><article className="v4-card"><div className="v4-row"><div><h2>پیشرفت فروش</h2><p className="v4-muted">ثبت‌نام‌های انجام شده در بازه</p></div><Target size={19}/></div><div className="v4-number">{fa(data?.totalEnrollments ?? 0)}</div><p className="v4-muted">ثبت‌نام انجام شده</p><button className="v4-pill v4-detail" onClick={() => setShowLegacy(true)}>مشاهده جزئیات</button></article></section>
        <section className="v4-analytics"><article className="v4-card"><div className="v4-row"><h2>لیدهای اخیر</h2><button className="v4-pill" onClick={() => setActiveView('leads')}>همه لیدها</button></div>{data?.recentLeads.map((lead, i) => <button type="button" className="v4-person w-full text-right hover:bg-muted" key={lead.id} onClick={()=>openLead(lead.id)}><span className={`v4-icon v4-${['blue', 'gold', 'purple', 'green'][i % 4]}`}>{lead.first_name?.[0]}</span><div className="v4-grow"><strong>{lead.first_name} {lead.last_name}</strong><div className="v4-muted">{names[lead.source] ?? lead.source}</div></div><span className="v4-badge">{names[lead.status] ?? lead.status}</span></button>)}{!data?.recentLeads.length && <p className="v4-muted v4-empty">لیدی در این بازه ثبت نشده است.</p>}</article><article className="v4-card"><div className="v4-row"><h2>پیگیری‌ها و وظایف پیش رو</h2><button className="v4-pill" onClick={() => setActiveView('calendar')}>تقویم</button></div>{tasks.slice(0,7).map(task=><button type="button" className="v4-person w-full text-right hover:bg-muted" key={task.id} onClick={()=>setActiveView('calendar',task.id)}><CheckCircle2 size={18}/><div className="v4-grow"><strong>{task.title} {task.agent?.first_name} {task.agent?.last_name}</strong><div className="v4-muted">{new Date(task.due_date).toLocaleString('fa-IR')}</div></div></button>)}{data?.upcomingFollowups.map((f) => <button type="button" className="v4-person w-full text-right hover:bg-muted" key={f.id} onClick={()=>openLead(f.lead.id,f.id)}><CheckCircle2 size={18}/><div className="v4-grow"><strong>{f.lead.first_name} {f.lead.last_name}</strong><div className="v4-muted">{f.content} {f.agent?.first_name} {f.agent?.last_name}</div></div><span className="v4-muted">{new Date(f.next_followup_date).toLocaleDateString('fa-IR')}</span></button>)}{!data?.upcomingFollowups.length && !tasks.length && <p className="v4-muted v4-empty">پیگیری پیش رو وجود ندارد.</p>}</article></section>
        <section className="v4-card"><div className="v4-row"><div><h2>عملکرد تیم فروش</h2><p className="v4-muted">تعداد لید و تعامل کارشناسان</p></div><button className="v4-pill" onClick={() => setActiveView('sales-panel')}>جزئیات</button></div>{data?.leadsPerAgent.map((agent, i) => <div className="v4-person" key={agent.id}><span className={`v4-icon v4-${['blue', 'gold', 'purple', 'green'][i % 4]}`}>{fa(i + 1)}</span><div className="v4-grow"><strong>{agent.name}</strong><div className="v4-muted">{fa(agent.interactionsCount)} تعامل</div></div><strong>{fa(agent.leadsCount)} لید</strong></div>)}</section>
    </div>
}
