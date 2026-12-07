import assert from 'node:assert/strict'
import { gregorianToJalali, jalaliToGregorian, sanitizePersianDateInput, parseCalendarDate, parseStoredDate, addJalaliMonths } from '../src/lib/persian-date'

const reference = new Intl.DateTimeFormat('en-US-u-ca-persian', {year:'numeric', month:'numeric', day:'numeric'})
let count = 0
for (let year=2020; year<=2035; year++) {
    for (let month=0; month<12; month++) {
        for (let day=1; day<=31; day++) {
            const date = new Date(year,month,day)
            if (date.getMonth() !== month) continue
            const parts = reference.formatToParts(date)
            const part = (name:string) => Number(parts.find(p=>p.type===name)?.value)
            const jalali = gregorianToJalali(year,month+1,day)
            assert.deepEqual(jalali,[part('year'),part('month'),part('day')])
            assert.deepEqual(jalaliToGregorian(...jalali),[year,month+1,day])
            count++
        }
    }
}
for (const value of ['2026-02-30','1404-12-30','2026-13-01','2026-12-07T25:00','2026-12-07T12:60','not-a-date','4222-02-02']) {
    assert.equal(sanitizePersianDateInput(value),null,value)
    assert.equal(parseCalendarDate(value),null,value)
}
assert.equal(sanitizePersianDateInput('۱۴۰۵/۰۹/۱۶'),'2026-12-07')
assert.equal(sanitizePersianDateInput('1403-12-30'),'2025-03-20')
assert.equal(parseCalendarDate('2026-12-07T09:00+03:30')?.toISOString(),'2026-12-07T05:30:00.000Z')
assert.equal(parseCalendarDate('2026-12-07T09:00')?.toISOString(),'2026-12-07T05:30:00.000Z')
assert.equal(parseCalendarDate('2030-05-01')?.toISOString(),'2030-05-01T00:00:00.000Z')
assert.equal(parseStoredDate('2026-12-07')?.getDate(),7)
const [y,m,d] = jalaliToGregorian(1405,6,31)
const installment = addJalaliMonths(new Date(y,m-1,d,10,15),1)
assert.deepEqual(gregorianToJalali(installment.getFullYear(),installment.getMonth()+1,installment.getDate()),[1405,7,30])
assert.equal(installment.getHours(),10)
assert.equal(installment.getMinutes(),15)
console.log(`Passed ${count} calendar reference days, invalid dates, Persian digits, time zones, and Jalali installments.`)
