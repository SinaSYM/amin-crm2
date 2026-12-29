'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

import { useMemo, useState } from 'react'
import {toast} from './crm-toast'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { fields, importPhone, suggestColumns } from '@/lib/lead-import'
import type { openLeadFile } from '@/lib/read-lead-file'

type Sheets = Awaited<ReturnType<typeof openLeadFile>>
type Result = { duplicates:number; successCount: number; errorCount: number; errors: string[] }


export function LeadImportDialog({ refresh,target }: { refresh: () => void;target?:{id:string;first_name:string;last_name:string} }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sheets, setSheets] = useState<Sheets>([])
  const [sheet, setSheet] = useState(0)
  const [rows, setRows] = useState<string[][]>([])
  const [origin,setOrigin]=useState(''),[contact,setContact]=useState('')
  const [mapping, setMapping] = useState<number[]>([])
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const [raw,setRaw] = useState<string[][]>([])
  const [header,setHeader] = useState(-1)
  const suggestion = useMemo(() => suggestColumns(raw,header), [raw,header])
  const examples = useMemo(() => rows[0]?.map((_,j) => rows.slice(1).find(r => r[j])?.[j]) ?? [], [rows])

  function analyze(data: string[][], index?: number) {
    const guess = suggestColumns(data,index)
    setRaw(data)
    setHeader(guess.header)
    setRows([guess.headers,...data.slice(guess.header+1)])
    setMapping(guess.mapping)
    setError('')
  }

  function selectSheet(book: Sheets, index: number) {
    setSheet(index)
    setRows([])
    setError('')
    try {
      const data = book[index].read()
      if (!data.length) throw new Error('برگه خالی است.')
      analyze(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'برگه خوانا نیست.')
    }
  }

  async function choose(file: File) {
    setBusy(true)
    setError('')
    setRows([])
    setSheets([])
    try {
      const { openLeadFile } = await import('@/lib/read-lead-file')
      const book = await openLeadFile(file)
      if (!book.length) throw new Error('هیچ برگه‌ای پیدا نشد.')
      setSheets(book)
      selectSheet(book, Math.max(0, book.findIndex(item => item.name === 'لیدها')))
    } catch (err) {
      setError(err instanceof Error && /[آ-ی]/.test(err.message) ? err.message : 'فایل خوانا نیست. یک فایل اکسل بدون رمز انتخاب کنید.')
    } finally {
      setBusy(false)
    }
  }

  const columns = fields.map((field, i) => ({ ...field, index: mapping[i] })).filter(field => field.index >= 0)
  const valid = useMemo(() => new Set(rows.slice(1).map(row => importPhone(row[mapping[0]] || '')).filter(Boolean)).size, [rows, mapping])
  const duplicateRows = useMemo(()=>rows.slice(1).filter(row=>importPhone(row[mapping[0]]||'')).length-valid,[mapping,rows,valid])
  const repeated = new Set(columns.map(col => col.index)).size !== columns.length

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const lines = rows.slice(1).map(row => columns.map(col =>
        '"' + (row[col.index] || '').replaceAll('"', '""') + '"').join(','))
      const form = new FormData()
      form.append('origin',origin);form.append('contact',contact);if(target)form.append('target',target.id)
      const csv = [columns.map(col => col.key).join(','), ...lines].join('\n')
      form.append('file', new Blob([csv], { type: 'text/csv' }), 'leads.csv')
      const response = await fetch('/api/leads/import', { method: 'POST', body: form })
      const data = await response.json()
      if (!response.ok) return setError(data.error || 'ثبت انجام نشد.')
      setResult(data)
      if(data.duplicates)toast.warning(data.duplicates.toLocaleString('fa-IR')+' شمارهٔ تکراری ثبت نشد')
      if (data.successCount) refresh()
    } catch {
      setError('پاسخ سرور دریافت نشد. پیش از تلاش دوباره فهرست لیدها را بررسی کنید.')
    } finally {
      setBusy(false)
    }
  }

  function changeOpen(next: boolean) {
    if (busy) return
    setOpen(next)
    if (!next) {
      setRows([])
      setSheets([])
      setRaw([])
      setResult(null)
      setError('')
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button variant="outline"><Upload />ورود اکسل</Button></DialogTrigger>
    <DialogContent dir="rtl" className="sm:max-w-2xl" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>ورود لیدها از اکسل</DialogTitle>
        {target&&<p className="text-sm">مسئول لیدها · {target.first_name} {target.last_name}</p>}
        <DialogDescription>فایل XLSX یا CSV با تشخیص خودکار ستون‌ها، تا ۲۰۰۰ ردیف و ۲ مگابایت</DialogDescription>
      </DialogHeader>
      {result ? <div role="status" className="space-y-2 text-sm">
        <p className="rounded-xl bg-muted p-4 font-semibold">{result.successCount.toLocaleString('fa-IR')} لید ثبت شد و {result.errorCount.toLocaleString('fa-IR')} ردیف کنار گذاشته شد.</p>
        {result.duplicates>0&&<p role="alert">{result.duplicates.toLocaleString("fa-IR")} شمارهٔ تکراری کنار گذاشته شد.</p>}
        {result.errorCount > 20 && <p>۲۰ خطای اول</p>}
        {result.errors.map((message,index) => <p key={index}>{message}</p>)}
      </div> : <>
        <input type="file" aria-label="انتخاب فایل اکسل یا CSV" accept=".xlsx,.csv" disabled={busy}
          className="min-w-0 w-full cursor-pointer rounded-2xl border border-dashed bg-muted/40 p-4 text-sm file:cursor-pointer file:font-semibold file:me-2 file:rounded-lg file:bg-secondary file:px-3 file:py-2"
          onChange={e => { const file = e.target.files?.[0]; if (file) void choose(file) }} />
        {sheets.length > 1 && <label>برگه
          <Select dir="rtl" disabled={busy} value={String(sheet)} onValueChange={selected => selectSheet(sheets, Number(selected))}>
                  <SelectTrigger aria-label="برگه اکسل" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
            {sheets.map((item, i) => <SelectItem key={i} value={String(i)}>{item.name}</SelectItem>)}
          </SelectContent>
                </Select>
        </label>}
        {!!rows.length && <>
          <section className="space-y-3 rounded-2xl border bg-muted/30 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm">تطبیق ستون‌ها</h3>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setMapping(suggestion.mapping)}>بازگردانی پیشنهادها</Button>
            </div>
            <label className="grid gap-1 text-xs text-muted-foreground">ردیف عنوان‌ها
              <Select dir="rtl" disabled={busy} value={String(header)} onValueChange={selected => analyze(raw, Number(selected))}>
                  <SelectTrigger aria-label="ردیف عنوان‌ها" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                <SelectItem value={String(-1)}>بدون عنوان، از اولین ردیف بخوان</SelectItem>
                {raw.slice(0, -1).slice(0, 30).map((r,i) => <SelectItem key={i} value={String(i)}>{(i+1).toLocaleString('fa-IR')} · {r.filter(Boolean).join(' · ').slice(0,60)}</SelectItem>)}
              </SelectContent>
                </Select>
            </label>
            <p className="text-xs leading-6 text-muted-foreground">پیشنهادها را با نمونهٔ هر ستون بررسی کنید. فقط ستون‌های انتخاب‌شده ثبت می‌شوند.</p>
            <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2"><p className="sm:col-span-2">برای ردیف‌هایی که این مقادیر را ندارند، پیش‌فرض تعیین کنید. منبع ورود الزامی و ارتباط اولیه اختیاری است.</p><input className="rounded-lg border bg-background p-2" placeholder="منبع ورود" value={origin} onChange={e=>setOrigin(e.target.value)}/><select className="rounded-lg border bg-background p-2" value={contact} onChange={e=>setContact(e.target.value)}><option value="">ارتباط اولیه (اختیاری)</option><option>تماس موفق</option><option>تماس ناموفق</option><option>بدون پاسخ</option></select></div>{fields.map((field,i) => <label key={field.key} className="grid min-w-0 items-center gap-2 border-t pt-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <span className="text-sm font-semibold">{field.label}{!i && ' *'}
                <span className="block text-xs font-normal text-muted-foreground">{mapping[i] < 0 ? (i ? 'انتخاب نشده' : 'انتخاب لازم است') : mapping[i] !== suggestion.mapping[i] ? 'انتخاب شما' : !i && suggestion.inferred ? 'از روی شماره‌ها' : 'تطبیق خودکار'}</span>
              </span>
              <span className="grid min-w-0 gap-1">
                <Select dir="rtl" disabled={busy} value={String(mapping[i])} onValueChange={selected => {
                  setError('')
                  setMapping(mapping.map((value,j) => i === j ? Number(selected) : value))
                }}>
                  <SelectTrigger aria-label={field.label} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                  <SelectItem value={String(-1)}>{i ? 'وارد نشود' : 'انتخاب ستون'}</SelectItem>
                  {rows[0].map((title,j) => <SelectItem value={String(j)} key={j}>{j+1} · {title || 'بدون عنوان'} — {examples[j]?.slice(0,40)}</SelectItem>)}
                </SelectContent>
                </Select>
                {mapping[i] >= 0 && <span className="truncate text-xs text-muted-foreground">نمونه‌ ‹ <bdi>{examples[mapping[i]] || 'خالی'}</bdi> ›</span>}
              </span>
            </label>)}
          </section>
          {rows.length > 2001 && <p role="alert">حداکثر ۲۰۰۰ ردیف مجاز است.</p>}
          {repeated ? <p role="alert">هر ستون را فقط به یک فیلد اختصاص دهید.</p> : mapping[0] >= 0 && <>
            {duplicateRows>0 && <p role="alert" className="text-sm text-destructive">{duplicateRows.toLocaleString("fa-IR")} شمارهٔ تکراری در فایل شناسایی شد.</p>}
            <p className="text-sm">{valid.toLocaleString('fa-IR')} شماره معتبر و یکتا از {(rows.length - 1).toLocaleString('fa-IR')} ردیف. شماره‌های قبلی رد می‌شوند.</p>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-right text-sm">
                <caption className="p-2 text-start text-muted-foreground">پیش‌نمایش {Math.min(5, rows.length - 1)} ردیف اول</caption>
                <thead><tr>{columns.map(col => <th key={col.key} className="whitespace-nowrap p-2">{col.label}</th>)}</tr></thead>
                <tbody>{rows.slice(1, 6).map((row, i) => <tr key={i} className="border-t">{columns.map(col =>
                  <td key={col.key} className="max-w-48 truncate p-2">{col.key === 'phone_number' ? importPhone(row[col.index] || '') || 'نامعتبر' : row[col.index] || '—'}</td>
                )}</tr>)}</tbody>
              </table>
            </div>
          </>}
        </>}
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="sticky -bottom-5 z-10 border-t bg-card py-3 sm:-bottom-6">
        <Button variant="outline" disabled={busy} onClick={() => changeOpen(false)}>{result ? 'بستن' : 'انصراف'}</Button>
        {!result && <Button disabled={rows.length > 2001 || !valid || repeated || busy} onClick={submit}>{busy ? 'در حال پردازش…' : 'ثبت لیدها'}</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
