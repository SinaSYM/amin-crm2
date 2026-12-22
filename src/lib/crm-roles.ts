export const SIGNUP_ROLES = ['SALES_AGENT', 'SALES_MANAGER', 'DEPT_MANAGER', 'ADMIN'] as const

export const CRM_ROLE_LABELS = {
  ADMIN: 'مدیر کل',
  DEPT_MANAGER: 'مدیر دپارتمان',
  SALES_MANAGER: 'مدیر پروژه',
  SALES_AGENT: 'کارشناس فروش',
} as const

export const SALES_DEPARTMENT_LABELS: Record<string, string> = {
  MANAGEMENT: 'مدیریت',
  LAW: 'حقوق',
  REAL_ESTATE: 'املاک',
  EXECUTIVE: 'اجرایی',
  AI: 'هوش مصنوعی',
  FINANCE: 'مالی',
}
