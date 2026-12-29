export const fields = [
  { key: 'phone_number', label: 'شماره تماس', aliases: ['موبایل', 'تلفن', 'تلفن همراه', 'شماره موبایل', 'phone', 'mobile', 'شماره همراه','همراه','شماره تلفن','شماره تلفن همراه','موبایل اصلی','تلفن اصلی','mobile phone','mobile number','cell phone','cellular','tel','phone 1 value','whatsapp','واتساپ'] },
  { key: 'first_name', label: 'نام', aliases: ['نام کوچک', 'name', 'نام و نام خانوادگی', 'full name','given name','نام کامل','نام و فامیل','نام مخاطب','نام مشتری','contact name','lead name'] },
  { key: 'last_name', label: 'نام خانوادگی', aliases: ['فامیل', 'surname','family name','family','نام فامیل'] },
  { key: 'source', label: 'منبع ورود', aliases: ['منبع','منبع ورود','نحوه آشنایی','کانال جذب','منبع جذب','lead source','origin','channel'] },
  { key: 'notes', label: 'یادداشت', aliases: ['یادداشت‌ها', 'توضیحات', 'note', 'description','comment','comments','remarks','شرح','شرح پیگیری','توضیحات تکمیلی','آخرین یادداشت'] },
  { key:'industry',label:'حوزه فعالیت',aliases:['زمینه فعالیت','صنعت','industry'] },
  { key:'contact',label:'ارتباط اولیه',aliases:['نتیجه تماس','تماس اولیه','contact'] },
] as const

function normalizeHeader(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک')
}

export function matchHeaders(headers: string[]) {
  return fields.map(field => {
    const names = [field.key, field.label, ...field.aliases].map(normalizeHeader)
    return headers.findIndex(header => names.includes(normalizeHeader(header)))
  })
}

export function importPhone(value: string) {
  const phone = value.replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) & 15))
    .replace(/[\s()\u200e\u200f-]/g, '').replace(/^(?:\+98|0098|98)(9\d{9})$/, '0$1')
    .replace(/^(9\d{9})$/, '0$1')
  return /^\+?\d{7,15}$/.test(phone) ? phone : ''
}

export function readCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  const first = text.split(/\r?\n/, 10).find(line => /[,;\t]/.test(line)) || ''
  const separator = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ','
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n'
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (char === separator || char === '\n' || char === '\r')) {
      row.push(value.trim())
      value = ''
      if (row.length > 100) throw new Error('حداکثر ۱۰۰ ستون مجاز است.')
      if (char !== separator) {
        if (row.some(Boolean)) rows.push(row)
        if (rows.length > 2001) throw new Error('حداکثر ۲۰۰۰ ردیف مجاز است.')
        row = []
      }
    } else value += char
  }
  if (quoted) throw new Error('نقل‌قول‌های فایل CSV کامل نیستند.')
  return rows
}

// Keep ambiguous matches unselected until the importer chooses a column.
export function suggestColumns(data: string[][], forcedHeader?: number) {
  const width = data.reduce((n, row) => Math.max(n, row.length), 0)
  const aliases = fields.map(f => [f.key, f.label, ...f.aliases].map(normalizeHeader))
  function classify(value: string) {
    const name = normalizeHeader(value)
    const exact = aliases.findIndex(group => group.includes(name))
    if (exact >= 0) return exact
    const base = name.replace(/^(?:مشتری|مخاطب|شخص|لید|سرنخ|contact|customer|lead)/, '')
      .replace(/(?:مشتری|مخاطب|شخص|لید|سرنخ|اصلی|ضروری|الزامی|primary|[1۱])$/, '')
    return aliases.findIndex(group => group.includes(base))
  }
  let header = -1
  let best = 0
  for (let i = 0; i < Math.min(20, data.length - 1); i++) {
    const hits = new Set(data[i].map(classify).filter(n => n >= 0))
    const score = hits.size + (hits.has(0) ? 3 : 0)
    if (score > best && (hits.has(0) || hits.size >= 2)) {
      best = score
      header = i
    }
  }
  if (forcedHeader !== undefined) header = forcedHeader
  const headers = Array.from({ length: width }, (_, j) => data[header]?.[j] || '')
  const sample = data.slice(header + 1, header + 101)
  const profiles = headers.map((title, j) => {
    const values = sample.map(row => row[j]).filter(Boolean)
    const mobiles = values.filter(v => /^09\d{9}$/.test(importPhone(v))).length
    return { j, field: classify(title), title, mobile: values.length >= 2 && mobiles / values.length >= .85,
      phone: values.some(v => importPhone(v)) }
  })
  const mapping = fields.map((_, i) => {
    const matches = profiles.filter(p => p.field === i && (i !== 0 || p.phone))
    if (matches.length === 1) return matches[0].j
    if (i !== 0) return -1
    const possible = matches.length ? matches : profiles.filter(p => p.field < 0 &&
      !/کد|شناسه|ملی|تاریخ|مبلغ|code|price|date|id/i.test(p.title))
    const mobile = possible.filter(p => p.mobile)
    return mobile.length === 1 ? mobile[0].j : -1
  })
  return { header, headers, mapping, inferred: mapping[0] >= 0 && profiles[mapping[0]].field !== 0 }
}
