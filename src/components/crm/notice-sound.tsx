'use client'
import { useEffect, useRef } from 'react'
import { useSonner } from 'sonner'
export function NoticeSound() {
    const { toasts } = useSonner()
    const seen = useRef(new Set<string | number>())
    const last = useRef(0)
    const audio = useRef<AudioContext | null>(null)
    useEffect(() => {
        function unlock() {
            try {
                const ctx = (audio.current ??= new AudioContext())
                if (ctx.state !== 'running') void ctx.resume().catch(() => {})
            } catch {
                /* Visual alerts remain available. */
            }
        }
        window.addEventListener('pointerup', unlock, true)
        window.addEventListener('keydown', unlock, true)
        return () => {
            window.removeEventListener('pointerup', unlock, true)
            window.removeEventListener('keydown', unlock, true)
            void audio.current?.close().catch(() => {})
            audio.current = null
        }
    }, [])

    useEffect(() => {
        function play() {
            const now = Date.now()
            if (now - last.current < 800) return
            try {
                if (JSON.parse(localStorage.getItem('crm-notification-prefs') || '{}')?.sound === false)
                    return
            } catch {}
            last.current = now
            try {
                const ctx = (audio.current ??= new AudioContext())
                const ring = () => {
                    if (ctx.state !== 'running') return
                    const at = ctx.currentTime
                    const tone = ctx.createOscillator(),
                        gain = ctx.createGain()
                    tone.frequency.setValueAtTime(960, at)
                    tone.frequency.exponentialRampToValueAtTime(720, at + 0.32)
                    gain.gain.setValueAtTime(0, at)
                    gain.gain.linearRampToValueAtTime(0.13, at + 0.012)
                    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.48)
                    tone.connect(gain).connect(ctx.destination)
                    tone.start(at)
                    tone.stop(at + 0.5)
                }
                if (ctx.state === 'running') ring()
                else
                    void ctx
                        .resume()
                        .then(() => {
                            if (Date.now() - now < 12000) ring()
                        })
                        .catch(() => {})
            } catch {
                /* Browser audio is optional. */
            }
        }
        const fresh = toasts.filter((t) => !t.delete && !seen.current.has(t.id))
        for (const t of fresh) seen.current.add(t.id)
        if (seen.current.size > 500) seen.current = new Set(toasts.map((t) => t.id))
        if (fresh.length) play()
        window.addEventListener('crm-new-alert', play)
        return () => window.removeEventListener('crm-new-alert', play)
    }, [toasts])
    return null
}
