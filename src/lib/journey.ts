export const workshops = [
    'مدیریت تخصصی',
    'مدیریت مارکتینگ',
    'وبشاپ فروش',
    'بیزینس گپ',
    'جلسه مشاوره حضوری',
    'جلسه مشاوره تلفنی',
    'جهش در کسب‌وکار',
    'مدیریت مالی',
    'هوش مصنوعی',
    'تخصصی املاک',
]
export const modules = [
    ...[
        'مدیریت تجربه مشتری',
        'شخصیت‌شناسی (DISC)',
        'اصول و فنون مذاکرات',
        'مدیریت تبلیغات',
        'برندینگ',
        'مدیریت بهره‌وری',
        'مدیریت منابع انسانی',
        'اصول بازار (Marketing)',
    ].map((x) => 'MBA · ' + x),
    ...[
        'تفکر سیستمی مقدماتی',
        'کسب‌وکار الکترونیک',
        'مدیریت استراتژیک',
        'آیین تنظیم قراردادها',
        'تفکر سیستمی پیشرفته',
        'مدیریت ارتباط با مشتری (CRM)',
        'مدیریت منابع انسانی پیشرفته',
        'اتیکت رفتاری در سازمان',
    ].map((x) => 'DBA · ' + x),
]
export const stages: Record<string, string> = {
    NEW: 'تماس اولیه',
    SENT: 'ارسال اطلاعات',
    NEGOTIATING: 'مذاکره و پیگیری',
    REACHED: 'تماس موفق',
    MISSED: 'تماس ناموفق',
    CONFIRMED: 'تأیید حضور',
    REGISTERED: 'ثبت‌نام در دوره',
    INVITED: 'دعوت شده',
    PRESENT: 'حاضر',
    ABSENT: 'غایب',
    RETARGET: 'هدف‌گیری مجدد',
    DONE: 'پایان پیگیری',
}
export const transitions: Record<string, string[]> = {
    NEW: ['REACHED', 'MISSED', 'SENT', 'INVITED'],
    SENT: ['INVITED', 'CONFIRMED', 'NEGOTIATING', 'RETARGET'],
    NEGOTIATING: ['REGISTERED', 'RETARGET', 'DONE'],
    MISSED: ['REACHED', 'MISSED', 'RETARGET'],
    REACHED: ['SENT', 'NEGOTIATING', 'CONFIRMED', 'INVITED', 'RETARGET'],
    INVITED: ['CONFIRMED', 'PRESENT', 'ABSENT', 'RETARGET'],
    CONFIRMED: ['PRESENT', 'ABSENT'],
    PRESENT: ['NEGOTIATING', 'REGISTERED', 'RETARGET', 'DONE'],
    REGISTERED: ['DONE'],
    ABSENT: ['RETARGET'],
    RETARGET: ['REACHED', 'MISSED', 'DONE'],
    DONE: ['REACHED', 'MISSED'],
}
export function validMove(from: string, to: string, workshop: string, previous: string) {
    return (
        !!transitions[from]?.includes(to) &&
        workshops.includes(workshop) &&
        (from === 'NEW' || to === 'REACHED' || to === 'MISSED' || workshop === previous)
    )
}

export const laneLabels = [
    'تماس اولیه',
    'نتیجه تماس',
    'دعوت به کارگاه',
    'حضور / غیبت',
    'مذاکره و پیگیری',
    'ثبت‌نام',
]
type LaneLead = { status?: string; workshop_stage?: string | null; movement?: unknown }
export function laneIndex(l: LaneLead) {
    const s = l.workshop_stage || 'NEW',
        m = l.movement as { contact?: string; sale?: string; invite?: string } | null
    if (l.status === 'CONVERTED' || s === 'REGISTERED' || m?.sale === 'انجام شد') return 5
    if (['NEGOTIATING', 'RETARGET', 'DONE'].includes(s)) return 4
    if (['PRESENT', 'ABSENT'].includes(s)) return 3
    if (['INVITED', 'CONFIRMED', 'SENT'].includes(s)) return 2
    if (l.status === 'IN_PROGRESS') return 4
    if (m?.invite === 'دعوت شد') return 2
    return s === 'MISSED' || s === 'REACHED' || m?.contact || l.status === 'CONTACTED' ? 1 : 0
}
export function laneLabel(l: LaneLead) {
    const i = laneIndex(l),
        s = l.workshop_stage || 'NEW'
    return i === 1
        ? (s !== 'NEW' ? stages[s] : (l.movement as { contact?: string })?.contact) || laneLabels[i]
        : i > 1 && i < 5 && s !== 'NEW'
          ? stages[s] || laneLabels[i]
          : laneLabels[i]
}
