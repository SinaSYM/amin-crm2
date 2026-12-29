import { workshops, stages } from './journey'
import { parseCalendarDate } from './persian-date'
export const labels = {
    entry: 'تاریخ ورود',
    gender: 'جنسیت',
    employees: 'تعداد نیرو',
    business:'نام کسب‌وکار', businessPhone:'شماره کسب‌وکار', info:'ارسال اطلاعات',
    city: 'شهر',
    position: 'جایگاه مشتری',
    kind: 'نوع مشتری',
    industry: 'حوزه فعالیت',
    reliance: 'سطح اتکا',
    need: 'محصول / نیاز',
    contact: 'ارتباط اولیه',
    invite: 'دعوت اولیه به کارگاه',
    event: 'کارگاه اولیه',
    qualified: 'تأیید صلاحیت',
    offer: 'پیشنهاد مشخص',
    detail: 'شرح پیشنهاد / مبلغ (تومان)',
    moduleVisit: 'حضور در ماژول',
    sale: 'فروش نهایی',
    state: 'آخرین وضعیت پرونده',
    action: 'اقدام بعدی',
    stop: 'علت توقف / عدم خرید',
}
export type Key = keyof typeof labels
export type Movement = Partial<Record<Key, string>>
export const options: Partial<Record<Key, string[]>> = {
    gender: ['خانم', 'آقا', 'سازمان / شرکت'],
    reliance: ['بالا', 'متوسط', 'پایین'],
    info:['ارسال شد','ارسال نشد'], contact: ['تماس موفق', 'تماس ناموفق', 'بدون پاسخ'],
    invite: ['دعوت شد', 'دعوت نشد'],
    event: workshops,
    qualified: ['بله', 'خیر'],
    offer: ['اعلام مبلغ', 'ماژول', 'بیزینس گپ', 'سایر'],
    moduleVisit: ['حاضر', 'غایب'],
    sale: ['انجام شد', 'انجام نشد'],
    state: [
        'ارتباط اولیه',
        'پیگیری فعال',
        'در انتظار تصمیم یا تحقق شرط',
        'بدون ارتباط اولیه / بی‌پاسخ',
        'سوخت‌شده / از دست‌رفته',
        'رد صلاحیت‌شده / نامتناسب',
    ],
    stop: [
        'قیمت / بودجه',
        'زمان نامناسب',
        'اعتماد / اطمینان',
        'مقایسه با رقیب',
        'نیاز نامتناسب',
        'تصمیم‌گیرنده در دسترس نیست',
        'در انتظار تأیید شخص دیگر',
        'بی‌پاسخ',
        'انصراف / نیاز منتفی شد',
        'خارج از دامنه بررسی',
        'سایر',
    ],
}
export function movementData(raw: unknown, stage = 'NEW', old?: unknown) {
    if (raw === undefined) return {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const m: Movement = { ...(old as Movement) }
    for (const [name, value] of Object.entries(raw)) {
        const k = name as Key
        if (!Object.hasOwn(labels, k) || typeof value !== 'string' || value.length > 180) return null
        const v = value.trim()
        if (v===m[k]) continue
        if (v && options[k] && !options[k]?.includes(v)) return null
        if (stage !== 'NEW' && ['event'].includes(k) && v !== (m[k] || '')) return null
        if (v) m[k] = v
        else delete m[k]
    }
    if (m.employees && !/^[0-9]{1,8}$/.test(m.employees)) return null
    if (m.entry && (!/^\d{4}-\d{2}-\d{2}$/.test(m.entry) || !parseCalendarDate(m.entry))) return null
    const invited = m.invite === 'دعوت شد'
    if (invited && !m.event) return null
    const successful = m.contact === 'تماس موفق'
    const call = successful || m.contact === 'تماس ناموفق' || m.contact==='بدون پاسخ'
    if (stage !== 'NEW' || !m.event || (!call && !invited)) return { movement: m }
    return {
        movement: m,
        workshop: m.event,
        workshop_stage: invited ? 'INVITED' : successful ? 'REACHED' : 'MISSED',
        ...(call
            ? {
                  workshop_calls: {
                      create: { workshop: m.event, successful, closedAt: successful ? null : new Date() },
                  },
              }
            : {}),
    }
}
export function progress(m: Movement, stage = 'NEW', status = 'NEW', due = false) {
    const sale = m.sale === 'انجام شد' || status === 'CONVERTED' || stage === 'REGISTERED'
    const rejected = m.qualified === 'خیر' || m.state === options.state?.[5]
    const lost = m.state === options.state?.[4]
    const step = !!m.action?.trim() || due
    const contacted =
        stage === 'REACHED' ||
        status === 'CONTACTED' ||
        m.contact === 'تماس موفق' ||
        m.contact === 'ارتباط غیرتلفنی'
    const event = ['SENT','NEGOTIATING','CONFIRMED', 'PRESENT', 'ABSENT', 'RETARGET', 'DONE'].includes(stage) ? stages[stage] : ''
    const point = sale
        ? 'فروش نهایی'
        : rejected
          ? 'رد صلاحیت'
          : lost
            ? 'از دست‌رفته'
            : event ||
              (m.moduleVisit
                  ? 'ماژول · ' + m.moduleVisit
                  : stage === 'INVITED' || m.invite === 'دعوت شد'
                    ? 'دعوت به کارگاه'
                    : m.offer || m.detail
                      ? 'پیشنهاد مشخص'
                      : step
                        ? 'گام بعدی مشخص'
                        : m.qualified === 'بله'
                          ? 'تأیید صلاحیت'
                          : contacted
                            ? 'ارتباط اولیه'
                            : stage === 'MISSED' || m.contact === 'تماس ناموفق'
                              ? 'بی‌پاسخ'
                              : 'ورود لید')
    const state = sale
        ? 'فروش انجام شد'
        : rejected
          ? 'رد صلاحیت‌شده'
          : lost
            ? 'از دست‌رفته'
            : m.state ||
              (point === 'بی‌پاسخ'
                  ? 'بی‌پاسخ'
                  : point === 'ورود لید' && status === 'NEW'
                    ? 'ثبت اولیه'
                    : 'پیگیری فعال')
    return {
        'آخرین نقطه حرکت': point,
        'وضعیت کلان': state,
        'گام بعدی مشخص': step ? '۱' : '۰',
        'تعیین تکلیف نهایی': sale || rejected || lost ? 'بله' : 'خیر',
    }
}
