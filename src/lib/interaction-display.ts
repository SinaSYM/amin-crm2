export function interactionText(item: {interaction_type: string; content: string}): string {
    if (item.interaction_type !== 'SYSTEM') return item.content
    const statuses: Record<string,string> = {NEW:'جدید',CONTACTED:'تماس گرفته شده',IN_PROGRESS:'در حال پیگیری',CONVERTED:'تبدیل شده',LOST:'ناموفق',QUALIFIED:'تأیید صلاحیت شده'}
    const status = /^Lead status changed from (\w+) to (\w+)$/.exec(item.content)
    if (status) return `وضعیت لید از «${statuses[status[1]] || status[1]}» به «${statuses[status[2]] || status[2]}» تغییر کرد.`
    const source = /^Lead created from source: (.+)$/.exec(item.content)
    if (source) {
        const sources: Record<string,string> = {manual:'دستی',website:'وب‌سایت',campaign:'کمپین',referral:'معرفی'}
        return `لید جدید از منبع «${sources[source[1]] || source[1]}» ثبت شد.`
    }
    return item.content
}
