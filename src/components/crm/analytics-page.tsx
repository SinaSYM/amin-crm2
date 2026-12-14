'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LeadExcelDialog } from '@/components/crm/lead-excel-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Progress } from '@/components/ui/progress'
import { Distribution, RankedBars } from './report-charts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts'
import {
  TrendingUp,
  DollarSign,
  MessageSquare,
  UserCheck,
  BarChart3,
  PieChart as PieChartIcon,
  Activity,
  GraduationCap,
  ArrowUpRight,
  Users,
  Printer,
  FileDown,
} from 'lucide-react'
import { motion } from 'framer-motion'

// ─── Types ───────────────────────────────────────────────────────────────────

interface LeadFunnel {
  total: number
  new: number
  contacted: number
  inProgress: number
  converted: number
  conversionRate: string
}

interface InteractionDistribution {
  call: number
  note: number
  system: number
  total: number
}

interface AgentPerformance {
  id: string
  name: string
  role: string
  totalAssigned: number
  converted: number
  conversionRate: string
  interactionsCount: number
}

interface CourseAnalytics {
  id: string
  title: string
  price: number
  isActive: boolean
  enrollmentCount: number
  leadCount: number
  revenue: number
  popularity: number
}

interface SourceEffectiveness {
  total: number
  converted: number
  rate: string
}

interface MonthlyTrend {
  month: string
  monthShort: string
  count: number
}

interface PaymentSummary {
  paid: number
  installment: number
  total: number
}

interface AnalyticsData {
  leadFunnel: LeadFunnel
  interactionDistribution: InteractionDistribution
  agentPerformance: AgentPerformance[]
  courseAnalytics: CourseAnalytics[]
  sourceEffectiveness: Record<string, SourceEffectiveness>
  monthlyTrend: MonthlyTrend[]
  paymentSummary: PaymentSummary
  revenueByCourse: CourseAnalytics[]
  totalRevenue: number
}

// ─── Chart Configs ───────────────────────────────────────────────────────────

const monthlyChartConfig: ChartConfig = {
  count: { label: 'تعداد ثبت‌نام', color: 'var(--chart-2)' },
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const sourceLabels: Record<string, string> = {
  website: 'وبسایت',
  manual: 'دستی',
  campaign: 'کمپین',
  referral: 'معرفی',
}

function formatPersianNumber(value: number): string {
  return value.toLocaleString('fa-IR')
}

function formatPrice(value: number): string {
  return value.toLocaleString('fa-IR') + ' تومان'
}

function getConversionRateColor(rate: number): string {
  if (rate > 30) return 'text-foreground dark:text-foreground'
  if (rate > 15) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function getConversionRateBg(rate: number): string {
  if (rate > 30) return 'bg-muted/60 text-foreground border-border dark:bg-muted/20 dark:text-foreground dark:border-border'
  if (rate > 15) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800'
  return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800'
}

// ─── Animation Variants ──────────────────────────────────────────────────────

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' as const } },
}

// Section slide variants for different directions
const slideFromRight = {
  hidden: { opacity: 0, x: 30 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: 'easeOut' as const } },
}

const slideFromLeft = {
  hidden: { opacity: 0, x: -30 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: 'easeOut' as const } },
}

const slideFromBottom = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' as const } },
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    async function fetchData() {
      try {
        setLoading(true)
        setError(null)
        const res = await fetch('/api/analytics', { cache: 'no-store' })
        if (!res.ok) throw new Error('خطا در دریافت اطلاعات')
        const json = await res.json()
        if (active) setData(json)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'خطای ناشناخته')
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchData()
    return () => { active = false }
  }, [refreshKey])

  const handleExportCsv = () => {
    if (!data) return
    const rows: Array<Array<string | number>> = [
      ['نوع داده', 'نام', 'لید/ثبت‌نام', 'تبدیل/سرنخ', 'نرخ/درآمد (تومان)', 'تعاملات'],
      ['خلاصه', 'کل لیدها', data.leadFunnel.total, '', '', ''],
      ['خلاصه', 'نرخ تبدیل', `${data.leadFunnel.conversionRate}%`, '', '', ''],
      ['خلاصه', 'درآمد وصول‌شده', data.totalRevenue, '', '', ''],
      ['خلاصه', 'تعاملات', data.interactionDistribution.total, '', '', ''],
      ['خلاصه', 'ثبت‌نام‌ها', data.paymentSummary.total, '', '', ''],
      ...data.agentPerformance.map((agent) => ['کارشناس', agent.name, agent.totalAssigned, agent.converted, `${agent.conversionRate}%`, agent.interactionsCount]),
      ...data.courseAnalytics.map((course) => ['دوره', course.title, course.enrollmentCount, course.leadCount, course.revenue, '']),
      ...Object.entries(data.sourceEffectiveness).map(([source, values]) => ['منبع لید', sourceLabels[source] || source, values.total, values.converted, `${values.rate}%`, '']),
    ]
    const escapeCell = (value: string | number) => {
      const text = String(value)
      const safe = typeof value === 'string' && /^[=+@\-]/.test(text) ? `'${text}` : text
      return `"${safe.replaceAll('"', '""')}"`
    }
    const csv = rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `amincrm-report-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <Card className="w-full max-w-md border-destructive/50">
          <CardContent className="p-6 text-center">
            <p className="text-destructive font-medium">{error}</p>
            <p className="text-muted-foreground text-sm mt-2">دریافت اطلاعات گزارش با مشکل روبه‌رو شد.</p>
            <Button className="mt-4" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
              تلاش دوباره
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Derived Data ────────────────────────────────────────────────────────

  const funnelData = data
    ? [
        { stage: 'جدید', count: data.leadFunnel.new, status: 'NEW' },
        { stage: 'تماس گرفته شده', count: data.leadFunnel.contacted, status: 'CONTACTED' },
        { stage: 'در حال پیگیری', count: data.leadFunnel.inProgress, status: 'IN_PROGRESS' },
        { stage: 'تبدیل شده', count: data.leadFunnel.converted, status: 'CONVERTED' },
      ]
    : []

  const funnelColors: Record<string, string> = {
    NEW: 'var(--amin-blue)',
    CONTACTED: 'var(--amin-gold)',
    IN_PROGRESS: 'var(--amin-purple)',
    CONVERTED: 'var(--amin-green)',
  }

  const sourceData = data
    ? Object.entries(data.sourceEffectiveness).map(([key, val]) => ({
        source: sourceLabels[key] || key,
        sourceKey: key,
        rate: parseFloat(val.rate),
        total: val.total,
        converted: val.converted,
      }))
    : []

  const paymentData = data ? [
    { label: 'پرداخت کامل', value: data.paymentSummary.paid, color: 'var(--chart-3)' },
    { label: 'اقساطی', value: data.paymentSummary.installment, color: 'var(--chart-5)' },
  ] : []

  const revenueByCourseData = data
    ? data.revenueByCourse.map((c) => ({
        title: c.title,
        revenue: c.revenue,
      }))
    : []

  const maxCourseRevenue = data
    ? Math.max(...data.courseAnalytics.map((c) => c.revenue), 1)
    : 1

  const maxPopularity = data
    ? Math.max(...data.courseAnalytics.map((c) => c.popularity), 1)
    : 1

  const sortedCourses = data
    ? [...data.courseAnalytics].sort((a, b) => b.revenue - a.revenue)
    : []

  // ─── Stat Cards Config ───────────────────────────────────────────────────

  const statCards = [
    {
      title: 'نرخ تبدیل',
      value: data ? `${data.leadFunnel.conversionRate}٪` : '—',
      icon: TrendingUp,
      gradient: 'from-neutral-500 to-neutral-800',
      lightBg: 'bg-muted/60 dark:bg-muted/20',
      iconBg: 'bg-muted/60 dark:bg-muted/20',
      iconColor: 'text-foreground dark:text-foreground',
    },
    {
      title: 'درآمد وصول‌شده',
      value: data ? formatPrice(data.totalRevenue) : '—',
      icon: DollarSign,
      gradient: 'from-neutral-500 to-neutral-800',
      lightBg: 'bg-muted/60 dark:bg-muted/20',
      iconBg: 'bg-muted/60 dark:bg-muted/20',
      iconColor: 'text-foreground dark:text-foreground',
    },
    {
      title: 'تعداد تعاملات',
      value: data ? formatPersianNumber(data.interactionDistribution.total) : '—',
      icon: MessageSquare,
      gradient: 'from-amber-500 to-neutral-800',
      lightBg: 'bg-amber-50 dark:bg-amber-950/30',
      iconBg: 'bg-amber-100 dark:bg-amber-900/50',
      iconColor: 'text-amber-600 dark:text-amber-400',
    },
    {
      title: 'ثبت‌نام‌ها',
      value: data ? formatPersianNumber(data.paymentSummary.total) : '—',
      icon: UserCheck,
      gradient: 'from-neutral-500 to-neutral-800',
      lightBg: 'bg-muted/60 dark:bg-muted/20',
      iconBg: 'bg-muted/60 dark:bg-muted/20',
      iconColor: 'text-foreground dark:text-foreground',
    },
  ]

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <motion.div
      className="v4-report-page space-y-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <motion.div variants={itemVariants} className="v4-report-heading">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center h-10 w-10 rounded-xl bg-muted/60 dark:bg-muted/20">
              <BarChart3 className="h-5 w-5 text-foreground dark:text-foreground" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">گزارش‌ها و تحلیل</h1>
              <p className="text-muted-foreground text-sm">تحلیل جامع عملکرد فروش و ثبت‌نام</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => window.print()}
            >
              <Printer className="size-4" />
              چاپ گزارش
            </Button>
            <LeadExcelDialog report />
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={handleExportCsv}
              disabled={!data || loading}
            >
              <FileDown className="size-4" />
              خروجی CSV
            </Button>
          </div>
        </div>
      </motion.div>

      {/* ── Key Metrics Row ──────────────────────────────────────────────── */}
      <motion.div variants={slideFromBottom}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card, index) => (
            <Card
              key={index}
              className="v4-report-metric group relative overflow-hidden border border-border transition-all duration-300 hover:-translate-y-0.5 hover:border-input"
            >
              <CardContent className="relative p-5">
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">{card.title}</p>
                    {loading ? (
                      <Skeleton className="h-8 w-24" />
                    ) : (
                      <p className="text-2xl font-bold tabular-nums count-animate">{card.value}</p>
                    )}
                  </div>
                  <div className={`v4-icon v4-${['green', 'purple', 'gold', 'blue'][index]}`}>
                    <card.icon className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </motion.div>

      {/* ── Lead Funnel ──────────────────────────────────────────────────── */}
      <motion.div variants={slideFromRight}>
        <Card className="border-0 shadow-sm relative overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Activity className="h-5 w-5 text-foreground" />
              قیف لیدها
              {data && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                  {formatPersianNumber(data.leadFunnel.total)} لید
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : funnelData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Activity className="h-12 w-12 mb-3 opacity-30" />
                <p>داده‌ای برای نمایش قیف لیدها وجود ندارد</p>
              </div>
            ) : (
              <div className="v4-funnel-report" aria-label="توزیع وضعیت لیدها">
                <div className="v4-funnel" aria-hidden="true">{funnelData.map((entry) => <span key={entry.status} style={{ flex: entry.count, background: funnelColors[entry.status] }} />)}</div>
                {funnelData.map((entry) => <div className="v4-source v4-row" key={entry.status}>
                  <span><i style={{ background: funnelColors[entry.status] }} />{entry.stage}</span>
                  <strong>{formatPersianNumber(entry.count)} <span className="v4-muted">· {formatPersianNumber(data?.leadFunnel.total ? Math.round(entry.count / data.leadFunnel.total * 100) : 0)}٪</span></strong>
                </div>)}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Agent Performance + Source Effectiveness ─────────────────────── */}
      <motion.div variants={slideFromLeft}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Agent Performance Table */}
          <Card className="border-0 shadow-sm relative overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5 text-foreground" />
                عملکرد کارشناسان
                {data && data.agentPerformance.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                    {formatPersianNumber(data.agentPerformance.length)} نفر
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              ) : !data?.agentPerformance || data.agentPerformance.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Users className="h-12 w-12 mb-3 opacity-30" />
                  <p>کارشناسی یافت نشد</p>
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">نام</TableHead>
                        <TableHead className="text-right">لیدهای اختصاصی</TableHead>
                        <TableHead className="text-right">تبدیل شده</TableHead>
                        <TableHead className="text-right">نرخ تبدیل</TableHead>
                        <TableHead className="text-right">تعاملات</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.agentPerformance.map((agent) => {
                        const rate = parseFloat(agent.conversionRate)
                        return (
                          <TableRow key={agent.id}>
                            <TableCell className="font-medium">{agent.name}</TableCell>
                            <TableCell>{formatPersianNumber(agent.totalAssigned)}</TableCell>
                            <TableCell>{formatPersianNumber(agent.converted)}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={getConversionRateBg(rate)}
                              >
                                {agent.conversionRate}٪
                              </Badge>
                            </TableCell>
                            <TableCell>{formatPersianNumber(agent.interactionsCount)}</TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Source Effectiveness */}
          <Card className="border-0 shadow-sm relative overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <ArrowUpRight className="h-5 w-5 text-foreground" />
                اثربخشی منابع لید
                {data && sourceData.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                    {formatPersianNumber(sourceData.length)} منبع
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <Skeleton className="h-56 w-full rounded-lg" />
                </div>
              ) : sourceData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <ArrowUpRight className="h-12 w-12 mb-3 opacity-30" />
                  <p>داده‌ای برای نمایش منابع لید وجود ندارد</p>
                </div>
              ) : (
                <RankedBars unit="٪" ceiling={100} items={sourceData.map(item => ({
                  label: item.source, value: item.rate || 0,
                  detail: formatPersianNumber(item.converted) + ' از ' + formatPersianNumber(item.total),
                }))} />
              )}
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* ── Course Analytics ─────────────────────────────────────────────── */}
      <motion.div variants={slideFromRight}>
        <Card className="border-0 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-l from-neutral-500 to-neutral-800 gradient-border-animated" />
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-foreground" />
              تحلیل دوره‌ها
              {data && sortedCourses.length > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                  {formatPersianNumber(sortedCourses.length)} دوره
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-40 w-full rounded-xl" />
                ))}
              </div>
            ) : sortedCourses.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <GraduationCap className="h-12 w-12 mb-3 opacity-30" />
                <p>دوره‌ای برای نمایش وجود ندارد</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedCourses.map((course) => {
                  const popularityPercent = Math.round(
                    (course.popularity / maxPopularity) * 100
                  )
                  return (
                    <div
                      key={course.id}
                      className="p-4 rounded-xl border border-border/50 bg-card hover:border-border dark:hover:border-border transition-all duration-200 hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <h3 className="font-semibold text-sm leading-tight line-clamp-2">
                          {course.title}
                        </h3>
                        <Badge
                          variant={course.isActive ? 'default' : 'secondary'}
                          className="text-[10px] mr-2 shrink-0"
                        >
                          {course.isActive ? 'فعال' : 'غیرفعال'}
                        </Badge>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">قیمت</span>
                          <span className="font-medium">{formatPrice(course.price)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">ثبت‌نام</span>
                          <span className="font-medium">{formatPersianNumber(course.enrollmentCount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">لیدها</span>
                          <span className="font-medium">{formatPersianNumber(course.leadCount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">درآمد</span>
                          <span className="font-bold text-foreground dark:text-foreground">
                            {formatPrice(course.revenue)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 space-y-1">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>محبوبیت</span>
                          <span>{formatPersianNumber(popularityPercent)}٪</span>
                        </div>
                        <Progress
                          value={popularityPercent}
                          className="h-2 bg-muted/60 dark:bg-muted/20"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Monthly Enrollment Trend + Payment Distribution ──────────────── */}
      <motion.div variants={slideFromBottom}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Monthly Enrollment Trend */}
          <Card className="border-0 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-l from-neutral-500 to-neutral-800 gradient-border-animated" />
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-foreground" />
                روند ماهانه ثبت‌نام
                {data && data.monthlyTrend.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                    {formatPersianNumber(data.monthlyTrend.length)} ماه
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <Skeleton className="h-56 w-full rounded-lg" />
                </div>
              ) : !data?.monthlyTrend || data.monthlyTrend.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <TrendingUp className="h-12 w-12 mb-3 opacity-30" />
                  <p>داده‌ای برای نمایش روند ماهانه وجود ندارد</p>
                </div>
              ) : (
                <ChartContainer dir="ltr" config={monthlyChartConfig} className="h-60 w-full min-w-0 aspect-auto">
                  <AreaChart data={data.monthlyTrend} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <defs>
                      <linearGradient id="monthlyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                    <XAxis dataKey="monthShort" tickLine={false} axisLine={false} minTickGap={14} tickMargin={8} />
                    <YAxis width={40} allowDecimals={false} tickLine={false} axisLine={false} tickFormatter={formatPersianNumber} />
                    <ChartTooltip content={<ChartTooltipContent formatter={v => formatPersianNumber(Number(v)) + ' ثبت‌نام'} />} />
                    <Area type="monotone" dataKey="count" stroke="var(--chart-2)" strokeWidth={3} fill="url(#monthlyFill)"
                      dot={{ fill: 'var(--chart-2)', r: 3, stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 5 }} animationDuration={350} />
                  </AreaChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          {/* Payment Distribution */}
          <Card className="border-0 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-l from-neutral-500 to-neutral-800 gradient-border-animated" />
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <PieChartIcon className="h-5 w-5 text-foreground" />
                ترکیب روش پرداخت ثبت‌نام‌ها
                {data && data.paymentSummary.total > 0 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                    {formatPersianNumber(data.paymentSummary.total)} ثبت‌نام
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <Skeleton className="h-56 w-56 rounded-full" />
                </div>
              ) : paymentData.length === 0 || (paymentData[0]?.value === 0 && paymentData[1]?.value === 0) ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <PieChartIcon className="h-12 w-12 mb-3 opacity-30" />
                  <p>داده‌ای برای نمایش توزیع پرداخت وجود ندارد</p>
                </div>
              ) : (
                <Distribution items={paymentData} title="کل ثبت‌نام‌ها" />
              )}
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* ── Revenue by Course ────────────────────────────────────────────── */}
      <motion.div variants={slideFromLeft}>
        <Card className="border-0 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-l from-neutral-500 to-neutral-800 gradient-border-animated" />
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-foreground" />
              درآمد وصول‌شده به تفکیک دوره
              {data && revenueByCourseData.length > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mr-1">
                  {formatPersianNumber(revenueByCourseData.length)} دوره
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : revenueByCourseData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <DollarSign className="h-12 w-12 mb-3 opacity-30" />
                <p>داده‌ای برای نمایش درآمد دوره‌ها وجود ندارد</p>
              </div>
            ) : (
              <RankedBars unit="تومان" items={revenueByCourseData.map(item => ({ label: item.title, value: item.revenue }))} />
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  )
}
