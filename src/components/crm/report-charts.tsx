type Item = { label: string; value: number; color?: string; detail?: string }
const number = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })

export function Distribution({ items, title }: { items: Item[]; title: string }) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  if (!total) return <p className="py-12 text-center text-muted-foreground">داده‌ای برای نمایش وجود ندارد</p>
  let offset = 0
  const segments: string[] = []
  for (const item of items) {
    const start = offset
    offset += item.value / total * 100
    segments.push(item.color + ' ' + start + '% ' + offset + '%')
  }
  return <div dir="rtl" className="@container">
    <div className="flex flex-col items-center gap-5 py-2 @md:flex-row">
      <div className="grid size-44 shrink-0 place-items-center rounded-full p-5" style={{ background: 'conic-gradient(' + segments.join(',') + ')' }}>
        <div className="grid size-full content-center rounded-full bg-card text-center">
          <strong className="text-2xl tabular-nums">{number.format(total)}</strong>
          <span className="text-xs text-muted-foreground">{title}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 divide-y">
        {items.map(item => <li key={item.label} className="flex items-center gap-2 py-3 text-sm">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
          <span className="flex-1">{item.label}</span>
          <strong>{number.format(item.value)}</strong>
          <span className="min-w-14 rounded-lg bg-muted px-1 py-1 text-center text-xs tabular-nums">{number.format(item.value / total * 100)}٪</span>
        </li>)}
      </ul>
    </div>
  </div>
}

export function RankedBars({ items, unit, ceiling }: { items: Item[]; unit: string; ceiling?: number }) {
  const sorted = [...items].sort((a, b) => b.value - a.value)
  const max = ceiling ?? Math.max(sorted[0]?.value ?? 0, 1)
  return <ol dir="rtl" className="max-h-80 space-y-4 overflow-y-auto px-1 py-2">
    {sorted.map((item, i) => <li key={i} className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{item.label}
          {item.detail && <small className="ms-2 text-muted-foreground">{item.detail}</small>}
        </span>
        <strong className="tabular-nums">{number.format(item.value)} {unit}</strong>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full motion-safe:transition-[width]" style={{
          width: Math.max(0, Math.min(100, item.value / max * 100)) + '%',
          background: 'linear-gradient(to left, var(--chart-2), var(--chart-3))',
        }} />
      </div>
    </li>)}
  </ol>
}
