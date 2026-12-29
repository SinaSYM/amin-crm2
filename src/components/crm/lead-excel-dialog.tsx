'use client'

import { useState } from 'react'
import { Download, FileSpreadsheet, LoaderCircle } from 'lucide-react'
import { toast } from './crm-toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { contactColumnKeys, leadExportColumns } from '@/lib/lead-export-columns'

type ExcelDialogProps = {
  title: string
  columns: readonly { key: string; label: string }[]
  defaults: string[]
  disabled?: boolean
  report?: boolean
  requestFile: (columns: string[], summary: boolean) => Promise<Response>
  filename: string
}

export function ExcelDialog({ title, columns, defaults, disabled, report, requestFile, filename }: ExcelDialogProps) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>(defaults)
  const [summary, setSummary] = useState(false)
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const response = await requestFile(selected, summary)
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'خطا در ساخت اکسل')
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = 'amin-crm-' + filename + '-' + new Date().toISOString().slice(0, 10) + '.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'خطا در دریافت فایل اکسل')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled} className="gap-2"><FileSpreadsheet className="size-4" /> خروجی اکسل</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto sm:max-w-[34rem]">
        <DialogHeader className="text-right sm:text-right">
          <DialogTitle>خروجی اکسل {title}</DialogTitle>
          <DialogDescription>
            {report ? 'ستون‌های لید و شیت‌های گزارش را انتخاب کنید.' : 'ستون‌های مورد نیاز را انتخاب کنید. فایل شامل همه نتایج مطابق فیلترهای فعلی است.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setSelected(defaults)}>{filename === "leads" ? "نام و شماره" : "ستون‌های پایه"}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(columns.map(col => col.key))}>همه ستون‌ها</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected([])}>پاک کردن انتخاب</Button>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          {columns.map(column => (
            <label key={column.key} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 text-sm hover:bg-muted">
              <Checkbox checked={selected.includes(column.key)} onCheckedChange={checked =>
                setSelected(current => checked === true ? [...current, column.key] : current.filter(key => key !== column.key))
              } />
              {column.label}
            </label>
          ))}
        </div>
        {report && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-muted/40 px-3 text-sm">
            <Checkbox checked={summary} onCheckedChange={checked => setSummary(checked === true)} />
            افزودن خلاصه، عملکرد کارشناسان، دوره‌ها و منابع لید
          </label>
        )}
        <DialogFooter className="items-center gap-2">
          <span className="grow text-sm text-muted-foreground" aria-live="polite">{selected.length.toLocaleString('fa-IR')} ستون انتخاب شده</span>
          <Button disabled={busy || (!selected.length && !summary)} onClick={download}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
            {busy ? 'در حال ساخت…' : 'دانلود اکسل'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function LeadExcelDialog({ filters, report = false }: { filters?: URLSearchParams; report?: boolean }) {
  return <ExcelDialog title={report ? 'گزارش' : 'لیدها'} columns={leadExportColumns} defaults={contactColumnKeys} report={report}
    filename={report ? 'report' : 'leads'} requestFile={(columns, summary) => {
      const params = new URLSearchParams(filters)
      columns.forEach(column => params.append('column', column))
      if (report && summary) params.set('summary', '1')
      return fetch('/api/leads/excel?' + params)
    }} />
}
