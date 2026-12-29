'use client'

import { useState, useId } from 'react'
import { Phone, FileText, Settings, Plus, CalendarClock, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { PersianDateInput } from '@/components/ui/persian-date-input'
import { NoteDeleteButton } from './note-delete-button'
import { interactionText } from '@/lib/interaction-display'
import { formatJalaliDateTime, sanitizePersianDateInput, parseStoredDate } from '@/lib/persian-date'

type Form = {interaction_type:'CALL'|'NOTE';content:string;next_followup_date:string}
export function LeadInteractionComposer({value,onChange,onSave}:{value:Form;onChange:(value:Form)=>void;onSave:()=>Promise<void>}) {
    const id = useId()
    const [saving,setSaving] = useState(false)
    const [schedule,setSchedule] = useState(!!value.next_followup_date)
    return <form id="lead-interaction-composer" className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5" onSubmit={async event=>{event.preventDefault();if(saving)return;setSaving(true);try{await onSave()}finally{setSaving(false)}}}>
        <div><h3 className="font-semibold">ثبت تماس یا یادداشت</h3><p className="mt-1 text-xs leading-6 text-muted-foreground">نتیجهٔ صحبت با این لید را ثبت کنید؛ زمان پیگیری بعدی اختیاری است.</p></div>
        <div className="flex gap-2" role="group" aria-label="نوع تعامل">{(['CALL','NOTE'] as const).map(type=><Button type="button" size="sm" key={type} variant={value.interaction_type===type?'default':'outline'} disabled={saving} aria-pressed={value.interaction_type===type} onClick={()=>onChange({...value,interaction_type:type})}>{type==='CALL'?<Phone className="size-3.5" />:<FileText className="size-3.5" />}{type==='CALL'?'تماس':'یادداشت'}</Button>)}</div>
        <div className="space-y-2"><Label htmlFor={`${id}-content`}>{value.interaction_type==='CALL'?'نتیجهٔ تماس *':'متن یادداشت *'}</Label><Textarea id={`${id}-content`} required rows={3} maxLength={5000} disabled={saving} value={value.content} onChange={event=>onChange({...value,content:event.target.value})} placeholder={value.interaction_type==='CALL'?'چه صحبتی شد و نتیجه چه بود؟':'نکته‌ای که لازم است دربارهٔ این لید بدانیم…'} className="resize-y leading-7" /></div>
        <div className="space-y-3 rounded-xl bg-muted/35 p-3"><div className="flex items-center justify-between gap-3"><Label htmlFor={`${id}-schedule`} className="flex items-center gap-2"><CalendarClock className="size-4" />پیگیری بعدی تعیین شود</Label><Switch id={`${id}-schedule`} checked={schedule} disabled={saving} onCheckedChange={checked=>{setSchedule(checked);if(!checked)onChange({...value,next_followup_date:''})}} /></div>{schedule && <div className="space-y-2"><Label htmlFor={`${id}-date`}>تاریخ و ساعت شمسی *</Label><PersianDateInput id={`${id}-date`} type="datetime-local" disabled={saving} value={value.next_followup_date} onChange={event=>onChange({...value,next_followup_date:sanitizePersianDateInput(event.target.value)||''})} /></div>}</div>
        <div className="flex justify-end"><Button type="submit" disabled={saving || !value.content.trim() || (schedule&&!value.next_followup_date)} className="w-full sm:w-auto">{saving?<Loader2 className="size-4 animate-spin" />:<Plus className="size-4" />}{saving?'در حال ثبت…':'ثبت تعامل'}</Button></div>
    </form>
}

type Entry = {id:string;interaction_type:'CALL'|'NOTE'|'SYSTEM';content:string;createdAt:string;next_followup_date:string|null;agent:{first_name:string;last_name:string}}
import {useEffect as useFocusEffect} from 'react'
export function LeadInteractionHistory({items,onDeleted,focusId}:{focusId?:string;items:Entry[];onDeleted:(id:string)=>void}) {
    const [filter,setFilter] = useState('manual')
    const [limit,setLimit] = useState(10)
    const target=items.findIndex(i=>i.id===focusId)
    useFocusEffect(()=>{
        if(target<0)return
        setFilter('all');setLimit(Math.max(10,target+1))
        const t=setTimeout(()=>document.getElementById('followup-'+focusId)?.scrollIntoView({block:'center'}),350)
        return ()=>clearTimeout(t)
    },[target,focusId])
    const filtered=items.filter(item=>filter==='all'||(filter==='manual'?item.interaction_type!=='SYSTEM':item.interaction_type===filter))
    const config={CALL:{label:'تماس',icon:Phone},NOTE:{label:'یادداشت',icon:FileText},SYSTEM:{label:'رویداد خودکار',icon:Settings}}
    return <section className="space-y-3" aria-label="تاریخچهٔ تعاملات لید"><div className="flex flex-wrap gap-2">{[{value:'manual',label:'تماس و یادداشت'},{value:'NOTE',label:'یادداشت‌ها'},{value:'SYSTEM',label:'رویدادهای خودکار'},{value:'all',label:'همه'}].map(tab=><Button key={tab.value} type="button" size="sm" variant={filter===tab.value?'default':'outline'} aria-pressed={filter===tab.value} onClick={()=>{setFilter(tab.value);setLimit(10)}}>{tab.label}</Button>)}</div><p className="text-xs text-muted-foreground">{filtered.length.toLocaleString('fa-IR')} مورد · از جدید به قدیم</p>
        {!filtered.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">در این بخش تعاملی ثبت نشده است.</p>}
        {filtered.slice(0,limit).map(item=>{const type=config[item.interaction_type];const Icon=type.icon;return <article key={item.id} id={'followup-'+item.id} className={'space-y-3 rounded-2xl border bg-card p-4 '+(focusId===item.id?'ring-2 ring-primary':'')}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="gap-1.5"><Icon className="size-3" />{type.label}</Badge><span className="text-xs text-muted-foreground">ثبت‌کننده: {item.agent.first_name} {item.agent.last_name}</span></div><NoteDeleteButton note={item} onDeleted={onDeleted} /></div><p className="whitespace-pre-wrap break-words text-sm leading-7">{interactionText(item)}</p><div className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-3 text-xs text-muted-foreground"><time dateTime={item.createdAt}>ثبت: {formatJalaliDateTime(item.createdAt)}</time>{item.next_followup_date && <span>پیگیری بعدی: {parseStoredDate(item.next_followup_date)?formatJalaliDateTime(parseStoredDate(item.next_followup_date)!):'نیاز به اصلاح تاریخ'}</span>}</div></article>})}
        {filtered.length>limit && <Button type="button" variant="outline" className="w-full" onClick={()=>setLimit(limit+10)}>نمایش موارد بیشتر</Button>}
    </section>
}
