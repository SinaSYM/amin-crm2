'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type SpeechResult = { isFinal: boolean; 0: { transcript: string } }
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> }
type SpeechRecognizer = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: SpeechEvent) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void }
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechRecognizer; webkitSpeechRecognition?: new () => SpeechRecognizer }

export function VoiceLeadInput({ onApply }: { onApply: (value: { first_name: string; last_name: string; phone_number: string; notes: string }) => void }) {
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const recognizer = useRef<SpeechRecognizer | null>(null)
  const finalText = useRef('')
  useEffect(() => () => { recognizer.current?.abort() }, [])

  function start() {
    const browser = window as SpeechWindow
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Recognition) { setError('مرورگر شما تشخیص گفتار را پشتیبانی نمی‌کند. از Chrome یا Edge استفاده کنید.'); return }
    const instance = new Recognition()
    recognizer.current = instance
    finalText.current = text.trim()
    instance.lang = 'fa-IR'
    instance.continuous = true
    instance.interimResults = true
    instance.onresult = (event) => {
      let partial = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) finalText.current = (finalText.current + ' ' + result[0].transcript).trim()
        else partial += result[0].transcript
      }
      setText((finalText.current + ' ' + partial).trim())
    }
    instance.onerror = () => { setError('دسترسی به میکروفون یا تشخیص گفتار برقرار نشد. مجوز میکروفون و اتصال اینترنت را بررسی کنید.'); setListening(false) }
    instance.onend = () => { setListening(false); recognizer.current = null }
    try { setError(''); instance.start(); setListening(true) } catch { setError('شروع ضبط ممکن نشد. دوباره تلاش کنید.'); setListening(false) }
  }

  function apply() {
    const normalized = text.replace(/[۰-۹٠-٩]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c) >= 0 ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    const phone = normalized.match(/(?:\+98|0)\s*9(?:[\s-]*\d){9}\b/)?.[0].replace(/[\s-]/g, '') || ''
    const first = text.match(/(?:نام کوچک|اسم کوچک)\s*[:：،]?\s*([\u0600-\u06ff]+)/)?.[1] || ''
    const last = text.match(/(?:نام خانوادگی|فامیلی)\s*[:：،]?\s*([\u0600-\u06ff]+)/)?.[1] || ''
    onApply({ first_name: first, last_name: last, phone_number: phone, notes: text.trim() })
  }

  return <section className="space-y-2 rounded-lg border p-3">
    <p className="text-sm font-medium">ورود اطلاعات با صدا</p>
    <p className="text-xs text-muted-foreground">نام کوچک، نام خانوادگی و شماره موبایل را واضح بگویید. متن گفتار در یادداشت ذخیره می‌شود. تشخیص گفتار ممکن است توسط سرویس مرورگر انجام شود.</p>
    <div className="flex gap-2"><Button type="button" variant="outline" onClick={listening ? () => recognizer.current?.stop() : start}>{listening ? 'پایان ضبط' : 'شروع گفتار'}</Button><Button type="button" variant="outline" disabled={!text.trim() || listening} onClick={apply}>انتقال به فرم</Button></div>
    <Textarea aria-label="متن گفتار" placeholder="متن گفتار اینجا نمایش داده می‌شود و قابل ویرایش است" value={text} onChange={event => setText(event.target.value)} disabled={listening} rows={3} />
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </section>
}
