'use client'

import { useEffect, useRef, useCallback } from 'react'
import { useCRMStore } from '@/lib/store'
import { toast } from 'sonner'
import { BellRing } from 'lucide-react'
import { formatJalaliDateTime } from '@/lib/persian-date'

export interface TaskLike {
    id: string
    title: string
    description?: string | null
    due_date: string
    status: string
    reminder_time?: number | null
}

const POLL_INTERVAL_MS = 60_000
const STORAGE_KEY = 'crm-reminded-task-ids'

/**
 * In-app reminder engine.
 *
 * The scheduled `src/cron/reminder-worker.js` only fires when explicitly
 * deployed alongside a webhook (it is not started by the Next.js server), so
 * users who pick «یادآور» when creating a task never see anything happen.
 * This component polls `/api/tasks` once a minute while the CRM is open and
 * fires a toast notification at each task's reminder time (due_date minus
 * reminder_time minutes). Fired reminder ids are kept in localStorage so a
 * page refresh doesn't re-alert.
 *
 * Tasks with no reminder_time fall back to alerting at the due time itself.
 */
export default function TaskReminderNotifier({ onTasks }: { onTasks: (tasks: TaskLike[]) => void }) {
    // Track ids already alerted this session to avoid duplicate toasts.
    const alertedRef = useRef<Set<string>>(new Set())

    const getStoredIds = useCallback((): string[] => {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY)
            return raw ? (JSON.parse(raw) as string[]) : []
        } catch {
            return []
        }
    }, [])

    const markStored = useCallback(
        (id: string) => {
            try {
                const ids = getStoredIds().filter(old=>!id.startsWith(old+':'))
                if (!ids.includes(id)) {
                    ids.push(id)
                    // Keep the list bounded: drop the oldest 200 entries beyond the cap.
                    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-200)))
                }
            } catch {
                // localStorage unavailable — session-only dedup still applies.
            }
        },
        [getStoredIds],
    )

    const checkReminders = useCallback(async () => {
        try {
            const res = await fetch('/api/tasks')
            if (!res.ok) return
            const json: unknown = await res.json()
            if(!useCRMStore.getState().isAuthenticated)return
            if (!Array.isArray(json)) return

            const now = Date.now()
            onTasks(
                (json as TaskLike[])
                    .filter((t) => {
                        const elapsed =
                            now - new Date(t.due_date).getTime() + Math.max(0, t.reminder_time || 0) * 60000
                        return t.status !== 'COMPLETED' && elapsed >= 0 && elapsed <= 86400000
                    })
                    .sort((a, b) => a.due_date.localeCompare(b.due_date)),
            )
            const stored = new Set(getStoredIds())

            for (const t of json as TaskLike[]) {
                if (!t || typeof t.id !== 'string') continue
                if (t.status === 'COMPLETED') continue

                const due = new Date(t.due_date)
                if (Number.isNaN(due.getTime())) continue

                const reminderMinutes =
                    typeof t.reminder_time === 'number' && t.reminder_time >= 0 ? t.reminder_time : 0 // no reminder set -> alert at due time
                const triggerAt = due.getTime() - reminderMinutes * 60_000

                // Fire when the reminder window is open; also catch tasks whose
                // window passed while the tab was closed (up to 24h late).
                const lateGraceMs = 24 * 60 * 60_000
                if (now >= triggerAt && now - triggerAt <= lateGraceMs) {
                    const key = [t.id, due.getTime(), reminderMinutes].join(':')
                    if (stored.has(key) || alertedRef.current.has(key)) continue
                    alertedRef.current.add(key)
                    if (stored.has(t.id)) {
                        markStored(key)
                        continue
                    }
                    markStored(key)

                    const faNum = (n: number) => n.toLocaleString('fa-IR')
                    const reminderLabel =
                        reminderMinutes > 0
                            ? `یادآور ${reminderMinutes >= 60 ? `${faNum(Math.round(reminderMinutes / 60))} ساعته` : `${faNum(reminderMinutes)} دقیقه‌ای`}`
                            : 'زمان انجام'

                    toast.custom(
                        (id) => (
                            <button
                                type="button"
                                onClick={() => {
                                    toast.dismiss(id)
                                    useCRMStore.getState().setActiveView('calendar', t.id)
                                }}
                                dir="rtl"
                                className="flex items-start gap-3 rounded-lg border bg-background p-3.5 shadow-lg w-[340px] max-w-[calc(100vw-2rem)] text-right cursor-pointer hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
                                aria-label={'باز کردن وظیفه «' + t.title + '»'}
                            >
                                <span className="mt-0.5 rounded-md bg-amber-100 p-2 dark:bg-amber-900/40">
                                    <BellRing className="size-4 text-amber-600 dark:text-amber-400" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold">
                                        {reminderLabel}: {t.title}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        موعد انجام: {formatJalaliDateTime(due)}
                                    </p>
                                    {t.description ? (
                                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                                            {t.description}
                                        </p>
                                    ) : null}
                                </div>
                            </button>
                        ),
                        { duration: 12_000 },
                    )
                }
            }
        } catch {
            // Network failure — retry on the next tick.
        }
    }, [getStoredIds, markStored, onTasks])

    useEffect(() => {
        // First check shortly after mount, then poll every minute.
        const initial = setTimeout(checkReminders, 2_000)
        const interval = setInterval(checkReminders, POLL_INTERVAL_MS)
        return () => {
            clearTimeout(initial)
            clearInterval(interval)
        }
    }, [checkReminders])

    return null
}
