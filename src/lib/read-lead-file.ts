import { unzipSync, strFromU8 } from 'fflate'
import { readCsv } from './lead-import'

function xml(bytes: Uint8Array) {
  const text = strFromU8(bytes)
  if (/<!DOCTYPE/i.test(text)) throw new Error('ساختار فایل پشتیبانی نمی‌شود.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('فایل اکسل خوانا نیست.')
  return doc
}

function textOf(cell: Element) {
  return Array.from(cell.getElementsByTagName('t'), node => node.textContent).join('')
}

export async function openLeadFile(file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error('حجم فایل باید حداکثر ۲ مگابایت باشد.')
  if (/\.csv$/i.test(file.name)) {
    const rows = readCsv(await file.text())
    return [{ name: 'CSV', read: () => rows }]
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('فایل را به صورت XLSX یا CSV ذخیره کنید.')
  let remaining = 12 * 1024 * 1024
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)$/.test(entry.name)) return false
      remaining -= entry.originalSize
      if (remaining < 0) throw new Error('حجم داده‌های اکسل زیاد است. فایل را تقسیم کنید.')
      return true
    },
  })
  const workbook = xml(files['xl/workbook.xml'])
  const links = new Map(Array.from(xml(files['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship'),
    link => [link.getAttribute('Id'), link.getAttribute('Target')]))
  const strings = files['xl/sharedStrings.xml']
    ? Array.from(xml(files['xl/sharedStrings.xml']).getElementsByTagName('si'), textOf) : []
  return Array.from(workbook.getElementsByTagName('sheet')).flatMap(sheet => {
    const target = links.get(sheet.getAttribute('r:id'))
    if (!target || (sheet.hasAttribute('state') && sheet.getAttribute('state') !== 'visible')) return []
    const bytes = files[target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')]
    if (!bytes) return []
    return [{
      name: sheet.getAttribute('name') || 'برگه',
      read() {
        const rows: string[][] = []
        let width = 0
        for (const row of xml(bytes).getElementsByTagName('row')) {
          const values: string[] = []
          for (const cell of row.getElementsByTagName('c')) {
            const type = cell.getAttribute('t')
            const raw = cell.getElementsByTagName('v')[0]?.textContent ?? ''
            const value = type === 'inlineStr' ? textOf(cell) : type === 's' && raw ? strings[Number(raw)] : type === 'e' ? '' : raw
            if (!value?.trim()) continue
            const letters = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
            const index = letters ? [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : values.length
            if (index >= 100) throw new Error('داده‌ها را در ۱۰۰ ستون اول قرار دهید.')
            values[index] = value.trim()
          }
          if (values.length) rows.push(values)
          width = Math.max(width, values.length)
          if (rows.length > 2001) throw new Error('حداکثر ۲۰۰۰ ردیف مجاز است.')
        }
        if (rows.length) rows[0] = Array.from({ length: width }, (_, i) => rows[0][i] ?? '')
        return rows
      },
    }]
  })
}
