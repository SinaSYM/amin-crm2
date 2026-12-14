'use client'

import { useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { fields, importPhone, matchHeaders } from '@/lib/lead-import'
import type { openLeadFile } from '@/lib/read-lead-file'

type Sheets = Awaited<ReturnType<typeof openLeadFile>>
type Result = { successCount: number; errorCount: number; errors: string[] }
const selectStyle = 'w-full min-w-0 rounded-lg border bg-card px-2 py-2 text-sm'

export function LeadImportDialog({ refresh }: { refresh: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sheets, setSheets] = useState<Sheets>([])
  const [sheet, setSheet] = useState(0)
  const [rows, setRows] = useState<string[][]>([])
  const [mapping, setMapping] = useState<number[]>([])
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  function selectSheet(book: Sheets, index: number) {
    setSheet(index)
    setRows([])
    setError('')
    try {
      const data = book[index].read()
      if (data.length < 2) throw new Error('برگه باید عنوان ستون‌ها و حداقل یک ردیف داده داشته باشد.')
      setMapping(matchHeaders(data[0]))
      setRows(data)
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
  const repeated = new Set(columns.map(col => col.index)).size !== columns.length

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const lines = rows.slice(1).map(row => columns.map(col =>
        '"' + (row[col.index] || '').replaceAll('"', '""') + '"').join(','))
      const form = new FormData()
      const csv = [columns.map(col => col.key).join(','), ...lines].join('\n')
      form.append('file', new Blob([csv], { type: 'text/csv' }), 'leads.csv')
      const response = await fetch('/api/leads/import', { method: 'POST', body: form })
      const data = await response.json()
      if (!response.ok) return setError(data.error || 'ثبت انجام نشد.')
      setResult(data)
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
      setResult(null)
      setError('')
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button variant="outline"><Upload />ورود اکسل</Button></DialogTrigger>
    <DialogContent dir="rtl" className="sm:max-w-xl" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>ورود لیدها از اکسل</DialogTitle>
        <DialogDescription>فایل XLSX یا CSV با عنوان ستون‌ها در ردیف اول، تا ۲۰۰۰ ردیف و ۲ مگابایت</DialogDescription>
      </DialogHeader>
      {result ? <div role="status" className="space-y-2 text-sm">
        <p className="rounded-xl bg-muted p-4 font-semibold">{result.successCount.toLocaleString('fa-IR')} لید ثبت شد و {result.errorCount.toLocaleString('fa-IR')} ردیف کنار گذاشته شد.</p>
        {result.errorCount > 20 && <p>۲۰ خطای اول</p>}
        {result.errors.map(message => <p key={message}>{message}</p>)}
      </div> : <>
        <input type="file" aria-label="انتخاب فایل اکسل یا CSV" accept=".xlsx,.csv" disabled={busy}
          className="min-w-0 w-full rounded-xl border border-dashed p-3 text-sm file:me-2 file:rounded-lg file:bg-secondary file:px-3 file:py-2"
          onChange={e => { const file = e.target.files?.[0]; if (file) void choose(file) }} />
        {sheets.length > 1 && <label>برگه
          <select className={selectStyle} value={sheet} disabled={busy} onChange={e => selectSheet(sheets, Number(e.target.value))}>
            {sheets.map((item, i) => <option key={i} value={i}>{item.name}</option>)}
          </select>
        </label>}
        {!!rows.length && <>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field, i) => <label className="grid min-w-0 gap-1 text-sm" key={field.key}>
              {field.label}{i === 0 && ' (الزامی)'}
              <select className={selectStyle} disabled={busy} value={mapping[i]} onChange={e => {
                setError('')
                setMapping(mapping.map((value, j) => i === j ? Number(e.target.value) : value))
              }}>
                <option value={-1}>{i === 0 ? 'انتخاب ستون' : 'وارد نشود'}</option>
                {rows[0].map((header, j) => <option value={j} key={j}>{j + 1} · {header || 'بدون عنوان'}</option>)}
              </select>
            </label>)}
          </div>
          {repeated ? <p role="alert">هر ستون را فقط به یک فیلد اختصاص دهید.</p> : mapping[0] >= 0 && <>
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
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => changeOpen(false)}>{result ? 'بستن' : 'انصراف'}</Button>
        {!result && <Button disabled={!valid || repeated || busy} onClick={submit}>{busy ? 'در حال پردازش…' : 'ثبت لیدها'}</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
