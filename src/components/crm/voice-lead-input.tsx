'use client'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Mic } from 'lucide-react'
type Result = { isFinal: boolean; 0: { transcript: string } }
type Event = { resultIndex: number; results: ArrayLike<Result> }
type Recognizer = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: Event) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void }
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
export function VoiceLeadInput({ onApply }: { onApply: (value: { first_name: string; last_name: string; phone_number: string; notes: string }) => void }) {
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [micReady, setMicReady] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const recognizer = useRef<Recognizer | null>(null)
  const finalText = useRef('')
  const requestId = useRef(0)
  useEffect(() => () => { requestId.current++; recognizer.current?.abort() }, [])
  async function prepareMicrophone() {
    const id = ++requestId.current
    setError('')
    setRequesting(true)
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach(track => track.stop())
      if (id === requestId.current) setMicReady(true)
    } catch (cause) {
      if (id !== requestId.current) return
      const code = cause instanceof Error ? cause.name : 'unknown'
      setError('دسترسی مستقیم میکروفون برقرار نشد (' + code + '). مجوز سایت و تنظیمات میکروفون سیستم را بررسی کنید.')
    } finally { if (id === requestId.current) setRequesting(false) }
  }
  function start() {
    const id = ++requestId.current
    const browser = window as SpeechWindow
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Recognition) { setError('مرورگر شما تشخیص گفتار را پشتیبانی نمی‌کند. از Chrome یا Edge استفاده کنید.'); return }
    if (!window.isSecureContext) { setError('برای استفاده از میکروفون، سایت را با HTTPS باز کنید.'); return }
    setError('')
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
    instance.onerror = (event) => {
      if (id !== requestId.current) return
      const messages: Record<string, string> = {
        'not-allowed': 'میکروفون مجاز است، اما مرورگر شروع سرویس تشخیص گفتار را رد کرد (not-allowed). سایت را در Chrome یا Safari اصلی، خارج از مرورگر داخلی برنامه‌ها باز کنید.',
        'service-not-allowed': 'سرویس تشخیص گفتار در این مرورگر یا دستگاه در دسترس نیست.',
        'audio-capture': 'میکروفون پیدا نشد یا در دسترس نیست. اتصال و تنظیمات دستگاه را بررسی کنید.',
        'network': 'اتصال به سرویس تشخیص گفتار برقرار نشد. اینترنت، VPN یا محدودیت شبکه را بررسی کنید.',
        'no-speech': 'صدایی شنیده نشد. دوباره تلاش کنید و پس از شروع صحبت کنید.',
        'language-not-supported': 'تشخیص گفتار فارسی در این مرورگر پشتیبانی نمی‌شود.',
      }
      if (event.error !== 'aborted') setError(messages[event.error] || ('خطای تشخیص گفتار: ' + event.error + '. دوباره تلاش کنید.'))
      setListening(false)
    }
    instance.onend = () => { if (id === requestId.current) { setListening(false); recognizer.current = null } }
    try { instance.start(); setListening(true) } catch { setError('شروع ضبط ممکن نشد. دوباره تلاش کنید.'); setListening(false) }
  }
  function apply() {
    const normalized = text.replace(/[۰-۹٠-٩]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c) >= 0 ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    const phone = normalized.match(/(?:\+98|0)\s*9(?:[\s-]*\d){9}\b/)?.[0].replace(/[\s-]/g, '') || ''
    const first = text.match(/(?:نام کوچک|اسم کوچک)\s*[:：،]?\s*([\u0600-\u06ff]+)/)?.[1] || ''
    const last = text.match(/(?:نام خانوادگی|فامیلی)\s*[:：،]?\s*([\u0600-\u06ff]+)/)?.[1] || ''
    onApply({ first_name: first, last_name: last, phone_number: phone, notes: text.trim() })
    changeOpen(false)
  }
  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) { requestId.current++; recognizer.current?.abort(); recognizer.current = null; setListening(false); setMicReady(false); setRequesting(false); setError('') }
  }
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button type="button" variant="outline" className="w-full gap-2" onClick={prepareMicrophone}><Mic className="size-4" />ورود اطلاعات با صدا</Button></DialogTrigger>
    <DialogContent dir="rtl" className="w-[calc(100%-2rem)] sm:max-w-md">
      <DialogHeader className="text-right"><DialogTitle>ورود اطلاعات با صدا</DialogTitle><DialogDescription>نام کوچک، نام خانوادگی و شماره موبایل را واضح بگویید. تشخیص گفتار ممکن است توسط سرویس مرورگر انجام شود.</DialogDescription></DialogHeader>
      <Textarea aria-label="متن گفتار" placeholder="متن گفتار اینجا نمایش داده می‌شود و قابل ویرایش است" value={text} onChange={event => setText(event.target.value)} disabled={listening} rows={5} />
      {micReady && <p role="status" className="text-sm">میکروفون مجاز و در دسترس است. برای تبدیل صدا به متن، شروع گفتار را بزنید.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-col gap-2 sm:flex-row"><Button type="button" disabled={requesting} onClick={listening ? () => recognizer.current?.stop() : micReady ? start : prepareMicrophone}>{requesting ? 'در انتظار اجازهٔ میکروفون...' : listening ? 'پایان ضبط' : micReady ? 'شروع گفتار' : 'فعال کردن میکروفون'}</Button><Button type="button" variant="outline" disabled={!text.trim() || listening} onClick={apply}>انتقال به فرم</Button></div>
    </DialogContent>
  </Dialog>
}
