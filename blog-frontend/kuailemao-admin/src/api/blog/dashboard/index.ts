// 仪表盘数据接口
import { message } from 'ant-design-vue'

export interface DashboardOverview {
  articleCount: number
  visitCount: number
  commentCount: number
  categoryCount: number
  tagCount: number
}

export interface TrendItem {
  date: string
  count: number
}

export interface RegionStat {
  province: string
  count: number
}

export interface CityStat {
  city: string
  count: number
}

// 获取概览指标
export async function getDashboardOverview() {
  return useGet<DashboardOverview>('/dashboard/overview').catch(msg => message.warn(msg))
}

// 获取访问量趋势
export async function getVisitTrend(days: number = 7) {
  return useGet<TrendItem[]>('/dashboard/visitTrend', null, {
    params: { days },
  }).catch(msg => message.warn(msg))
}

// 获取文章发布趋势（按月汇总最近 12 个月）
export async function getArticleTrend() {
  return useGet<TrendItem[]>('/dashboard/articleTrend').catch(msg => message.warn(msg))
}

// 获取访客地域分布（全量汇总，不限时间）
export async function getVisitorRegion() {
  return useGet<RegionStat[]>('/dashboard/visitor/region').catch(msg => message.warn(msg))
}

// 获取访客城市分布（全量汇总，不限时间）
export async function getVisitorCity() {
  return useGet<CityStat[]>('/dashboard/visitor/city').catch(msg => message.warn(msg))
}
