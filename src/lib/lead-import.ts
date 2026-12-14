export const fields = [
  { key: 'phone_number', label: 'شماره تماس', aliases: ['موبایل', 'تلفن', 'تلفن همراه', 'شماره موبایل', 'phone', 'mobile', 'شماره همراه'] },
  { key: 'first_name', label: 'نام', aliases: ['نام کوچک', 'name', 'نام و نام خانوادگی', 'full name'] },
  { key: 'last_name', label: 'نام خانوادگی', aliases: ['فامیل', 'surname'] },
  { key: 'source', label: 'منبع', aliases: ['منبع ورود'] },
  { key: 'notes', label: 'یادداشت', aliases: ['یادداشت‌ها', 'توضیحات', 'note', 'description'] },
] as const

function normalizeHeader(text: string) {
  return text.toLowerCase().replace(/[\s_\u200c-]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک')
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
  const first = text.split(/\r?\n/, 1)[0]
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
