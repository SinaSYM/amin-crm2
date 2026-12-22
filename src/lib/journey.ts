export const workshops = ['جهش در کسب‌وکار', 'مدیریت مالی', 'هوش مصنوعی', 'تخصصی املاک']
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
    NEW: 'دعوت نشده',
    INVITED: 'دعوت شده',
    PRESENT: 'حاضر',
    ABSENT: 'غایب',
    RETARGET: 'هدف‌گیری مجدد',
    DONE: 'پایان پیگیری',
}
export const transitions: Record<string, string[]> = {
    NEW: ['INVITED'],
    INVITED: ['PRESENT', 'ABSENT'],
    PRESENT: ['RETARGET', 'DONE'],
    ABSENT: ['RETARGET'],
    RETARGET: ['INVITED', 'DONE'],
    DONE: ['INVITED'],
}
export function validMove(from: string, to: string, workshop: string, previous: string) {
    return (
        !!transitions[from]?.includes(to) &&
        workshops.includes(workshop) &&
        (to === 'INVITED' || workshop === previous)
    )
}
