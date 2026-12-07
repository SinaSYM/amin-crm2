/** Gregorian -> Jalali. Returns [jy, jm, jd]. */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  let jy: number
  if (gy > 1600) {
    jy = 979
    gy -= 1600
  } else {
    jy = 0
    gy -= 621
  }
  const gy2 = gm > 2 ? gy + 1 : gy
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1]
  jy += 33 * Math.floor(days / 12053)
  days %= 12053
  jy += 4 * Math.floor(days / 1461)
  days %= 1461
  if (days > 365) {
    jy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30)
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30)
  return [jy, jm, jd]
}

/** Jalali -> Gregorian. Returns [gy, gm, gd]. */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  let gy: number
  if (jy > 979) {
    gy = 1600
    jy -= 979
  } else {
    gy = 621
  }
  let days = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + 78 + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186)
  gy += 400 * Math.floor(days / 146097)
  days %= 146097
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524)
    days %= 36524
    if (days >= 365) days++
  }
  gy += 4 * Math.floor(days / 1461)
  days %= 1461
  if (days > 365) {
    gy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }
  let gd = days + 1
  const sal_a = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  let gm: number
  for (gm = 0; gm < 13 && gd > sal_a[gm]; gm++) {
    gd -= sal_a[gm]
  }
  return [gy, gm, gd]
}

/** Normalize a Jalali or Gregorian input and preserve its explicit time zone. */
export function sanitizePersianDateInput(raw: string | null | undefined): string | null {
  if (!raw) return null
  const value = String(raw).trim().replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/)
  if (!match) return null
  let [year, month, day] = match.slice(1,4).map(Number)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if (year >= 1200 && year <= 1600) {
    const converted = jalaliToGregorian(year, month, day)
    if (gregorianToJalali(...converted).join() !== [year,month,day].join()) return null
    ;[year,month,day] = converted
  } else if (year < 1900 || year > 2200) return null
  const date = new Date(Date.UTC(year,month-1,day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month-1 || date.getUTCDate() !== day) return null
  const pad = (n: number) => String(n).padStart(2,'0')
  const dayPart = `${year}-${pad(month)}-${pad(day)}`
  if (!match[4]) return dayPart
  const [hour,minute,second] = [Number(match[4]),Number(match[5]),Number(match[6] || 0)]
  if (hour > 23 || minute > 59 || second > 59) return null
  let zone = match[8]
  if (zone && zone !== 'Z' && (Number(zone.slice(1,3)) > 14 || Number(zone.slice(4)) > 59)) return null
  if (!zone) {
    const offset = -new Date(year,month-1,day,hour,minute,second).getTimezoneOffset()
    zone = `${offset >= 0 ? '+' : '-'}${pad(Math.floor(Math.abs(offset)/60))}:${pad(Math.abs(offset)%60)}`
  }
  return `${dayPart}T${pad(hour)}:${pad(minute)}:${pad(second)}${match[7] || ''}${zone}`
}

/** Parse validated API dates; date-only values represent a calendar day. */
export function parseCalendarDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  // Legacy API clients without a zone use the institute's Tehran time.
  const zoned = /[T ]\d{2}:\d{2}/.test(value) && !/(Z|[+-]\d{2}:\d{2})$/.test(value) ? `${value}+03:30` : value
  const normalized = sanitizePersianDateInput(zoned)
  if (!normalized) return null
  const result = new Date(normalized)
  return Number.isNaN(result.getTime()) ? null : result
}

/** Reject malformed dates before an API performs any writes. */
export function invalidDateField(body: Record<string, unknown>, fields: string[]): string | undefined {
  return fields.find(field => {
    if (body[field] === undefined) return false
    if (body[field] === null || body[field] === '') return ['due_date','date','enrollment_date'].includes(field)
    return !parseCalendarDate(body[field])
  })
}

export function addJalaliMonths(date: Date, count: number): Date {
  const [year,month,day] = gregorianToJalali(date.getFullYear(),date.getMonth()+1,date.getDate())
  const absolute = year*12+month-1+count
  const targetYear = Math.floor(absolute/12)
  const targetMonth = (absolute%12+12)%12+1
  let targetDay = day
  let converted = jalaliToGregorian(targetYear,targetMonth,targetDay)
  while (gregorianToJalali(...converted).join() !== [targetYear,targetMonth,targetDay].join()) {
    converted = jalaliToGregorian(targetYear,targetMonth,--targetDay)
  }
  const result = new Date(date)
  result.setFullYear(converted[0],converted[1]-1,converted[2])
  return result
}

/** Format a date in Persian (Jalali) calendar with Persian numerals. */
export function formatJalaliDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return '-'
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d)
  } catch {
    return d.toLocaleDateString('fa-IR')
  }
}

/** Format date + time in Persian calendar with Persian numerals. */
export function formatJalaliDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return '-'
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)
  } catch {
    return d.toLocaleString('fa-IR')
  }
}

/** Normalize any stored date-like string (including corrupted Jalali-in-Gregorian values) to a real Date. */
export function parseStoredDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const sanitized = sanitizePersianDateInput(value)
  if (!sanitized) return null
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sanitized)
  const d = dateOnly ? new Date(Number(dateOnly[1]),Number(dateOnly[2])-1,Number(dateOnly[3])) : new Date(sanitized)
  return Number.isNaN(d.getTime()) ? null : d
}
