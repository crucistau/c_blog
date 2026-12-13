import dayjs from 'dayjs'
import type { TrendItem } from '~/api/blog/dashboard'

/**
 * 将趋势数据补全为最近 days 天的完整日期序列，缺失日期填 fillValue（默认 0）。
 * 用于文章/访问趋势图：即使无数据也渲染完整坐标轴，而非整图空白。
 */
export function fillTrendDates(data: TrendItem[], days: number, fillValue = 0): TrendItem[] {
  const today = dayjs()
  const countMap = new Map(data.map(item => [item.date, item.count]))
  return Array.from({ length: days }, (_, i) => {
    const date = today.subtract(days - 1 - i, 'day').format('YYYY-MM-DD')
    return { date, count: countMap.get(date) ?? fillValue }
  })
}

/**
 * 将按月趋势数据补全为最近 months 个月（含当月）的完整序列，缺失月份填 fillValue（默认 0）。
 * 用于文章发布趋势图（按月汇总，months 需与后端 SQL 的统计窗口一致）。
 */
export function fillTrendMonths(data: TrendItem[], months: number, fillValue = 0): TrendItem[] {
  const start = dayjs().subtract(months - 1, 'month').startOf('month')
  const countMap = new Map(data.map(item => [item.date, item.count]))
  return Array.from({ length: months }, (_, i) => {
    const date = start.add(i, 'month').format('YYYY-MM')
    return { date, count: countMap.get(date) ?? fillValue }
  })
}
