'use client'

import { useState, type ComponentProps, type ChangeEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const pad = (n: number) => String(n).padStart(2, '0')

export function PersianDateInput({ value, onChange, type, ...props }: ComponentProps<typeof Input>) {
    const [open, setOpen] = useState(false)
    const raw = String(value || '')
    const parsed = raw ? new Date(raw) : undefined
    const date = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined
    const emit = (value: string) => onChange?.({ target: { value }, currentTarget: { value } } as ChangeEvent<HTMLInputElement>)
    const time = date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : '09:00'
    const datePart = date ? `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}` : ''
    return (
        <div className="space-y-2">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <button id={props.id} type="button" disabled={props.disabled} aria-label={props['aria-label'] || 'انتخاب تاریخ شمسی'} className={`min-h-10 w-full rounded-xl border border-input bg-background px-3 text-right text-sm ${props.className || ''}`}>
                        {date ? date.toLocaleDateString('fa-IR-u-ca-persian') : 'انتخاب تاریخ شمسی'}
                    </button>
                </PopoverTrigger>
                <PopoverContent dir="rtl" className="w-auto max-w-[94vw] p-0">
                    <Calendar mode="single" selected={date} defaultMonth={date} onSelect={selected => {
                        if (selected) {
                            emit(`${selected.getFullYear()}-${pad(selected.getMonth()+1)}-${pad(selected.getDate())}` + (type === 'datetime-local' ? `T${time}` : ''))
                        } else emit('')
                        setOpen(false)
                    }} />
                    <button type="button" className="m-3 text-sm" onClick={() => { emit(''); setOpen(false) }}>پاک کردن تاریخ</button>
                </PopoverContent>
            </Popover>
            {type === 'datetime-local' && <Input aria-label="ساعت" type="time" value={time} disabled={props.disabled || !date} onChange={event => emit(`${datePart}T${event.target.value}`)} />}
        </div>
    )
}
