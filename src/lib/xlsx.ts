import { crc32, deflateRawSync } from 'node:zlib'

type Cell = string | number | null
type Sheet = { name: string; columns: readonly { label: string; width: number }[]; rows: Cell[][] }

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships'
const contentTypes = 'http://schemas.openxmlformats.org/package/2006/content-types'
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

function xml(value: string) {
  return value.toWellFormed()
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/_x[0-9a-f]{4}_/gi, match => '_x005F_' + match.slice(1))
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function columnName(index: number): string {
  const letter = String.fromCharCode(65 + index % 26)
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter
}

function worksheet(sheet: Sheet) {
  const rows = [sheet.columns.map(column => column.label), ...sheet.rows]
  const renderedRows = rows.map((row, index) => {
    const rowNumber = index + 1
    const style = index === 0 ? 1 : index % 2 ? 2 : 3
    const lines = index === 0 ? 1 : Math.max(1, ...row.map((value, col) =>
      typeof value === 'string' ? value.split(/\r?\n/).reduce((count, line) =>
        count + Math.max(1, Math.ceil(line.length / (sheet.columns[col].width - 3))), 0) : 1))
    const height = index === 0 ? 34 : Math.min(360, 8 + lines * 18)
    const cells = row.map((value, col) => {
      const ref = columnName(col) + rowNumber
      if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + ref + '" s="' + style + '"><v>' + value + '</v></c>'
      return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' +
        xml(String(value ?? '').slice(0, 32767)) + '</t></is></c>'
    }).join('')
    return '<row r="' + rowNumber + '" ht="' + height + '" customHeight="1">' + cells + '</row>'
  })
  const cols = sheet.columns.map(({ width }, index) =>
    '<col min="' + (index + 1) + '" max="' + (index + 1) + '" width="' + width + '" customWidth="1"/>')
  const range = 'A1:' + columnName(sheet.columns.length - 1) + rows.length
  return '<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols>' + cols.join('') + '</cols><sheetData>' + renderedRows.join('') + '</sheetData><autoFilter ref="' + range + '"/></worksheet>'
}

const styles = '<styleSheet xmlns="' + main + '">' +
  '<fonts count="2"><font><sz val="11"/><name val="Arial"/><color rgb="FF172335"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF25344A"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F5FB"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  [[1, 2], [0, 0], [0, 3]].map(([font, fill]) =>
    '<xf numFmtId="0" fontId="' + font + '" fillId="' + fill + '" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1">' +
    '<alignment horizontal="right" vertical="center" wrapText="1"/></xf>').join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

function zip(parts: Record<string, string>) {
  const files: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const [path, contents] of Object.entries(parts)) {
    const name = Buffer.from(path)
    const data = Buffer.from(declaration + contents)
    const compressed = deflateRawSync(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(33, 12)
    local.writeUInt32LE(crc32(data), 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt16LE(20, 4)
    local.copy(central, 6, 4, 30)
    central.writeUInt32LE(offset, 42)
    files.push(local, name, compressed)
    directory.push(central, name)
    offset += local.length + name.length + compressed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(directory.length / 2, 8)
  end.writeUInt16LE(directory.length / 2, 10)
  end.writeUInt32LE(directory.reduce((size, part) => size + part.length, 0), 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...files, ...directory, end])
}

export function makeWorkbook(sheets: Sheet[]) {
  const parts: Record<string, string> = {}
  const override = (path: string, type: string) => '<Override PartName="/' + path + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' + type + '+xml"/>'
  const relation = (id: string, type: string, target: string) => '<Relationship Id="' + id + '" Type="' + relationships + '/' + type + '" Target="' + target + '"/>'
  const rels = (content: string) => '<Relationships xmlns="' + packageRelationships + '">' + content + '</Relationships>'
  const paths = sheets.map((_, i) => 'worksheets/sheet' + (i + 1) + '.xml')
  parts['[Content_Types].xml'] = '<Types xmlns="' + contentTypes + '">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    override('xl/workbook.xml', 'sheet.main') + override('xl/styles.xml', 'styles') +
    paths.map(path => override('xl/' + path, 'worksheet')).join('') + '</Types>'
  parts['_rels/.rels'] = rels(relation('rId1', 'officeDocument', 'xl/workbook.xml'))
  parts['xl/_rels/workbook.xml.rels'] = rels(relation('styles', 'styles', 'styles.xml') +
    paths.map((path, i) => relation('rId' + (i + 1), 'worksheet', path)).join(''))
  parts['xl/workbook.xml'] = '<workbook xmlns="' + main + '" xmlns:r="' + relationships + '"><bookViews><workbookView/></bookViews><sheets>' +
    sheets.map((sheet, i) => '<sheet name="' + xml(sheet.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') +
    '</sheets></workbook>'
  parts['xl/styles.xml'] = styles
  sheets.forEach((sheet, i) => { parts['xl/' + paths[i]] = worksheet(sheet) })
  return zip(parts)
}
