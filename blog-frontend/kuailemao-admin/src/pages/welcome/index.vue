<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import StatCard from './components/StatCard.vue'
import VisitTrend from './components/VisitTrend.vue'
import ArticleTrend from './components/ArticleTrend.vue'
import VisitorMap from './components/VisitorMap.vue'
import SystemMonitor from './components/SystemMonitor.vue'
import {
  getArticleTrend,
  getDashboardOverview,
  getVisitTrend,
  getVisitorCity,
  getVisitorRegion,
} from '~/api/blog/dashboard'
import type { CityStat, DashboardOverview, RegionStat, TrendItem } from '~/api/blog/dashboard'
import type { MenuData } from '~@/layouts/basic-layout/typing'

const router = useRouter()
const userStore = useUserStore()

const overview = ref<DashboardOverview>()
const visitTrend = ref<TrendItem[]>([])
const articleTrend = ref<TrendItem[]>([])
const regionData = ref<RegionStat[]>([])
const cityData = ref<CityStat[]>([])
const loading = ref(true)
const refreshing = ref(false)
const monitorRef = ref<InstanceType<typeof SystemMonitor>>()

const visitDays = ref(7)

const greeting = computed(() => {
  const hour = dayjs().hour()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const todayText = computed(() => {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  const now = dayjs()
  return `${now.format('YYYY年MM月DD日')} · ${weekdays[now.day()]}`
})

function findMenuPath(menus: MenuData, matcher: (path: string) => boolean): string | undefined {
  for (const item of menus) {
    if (item.path && matcher(item.path))
      return item.path
    if (item.children?.length) {
      const found = findMenuPath(item.children, matcher)
      if (found) return found
    }
  }
  return undefined
}

const publishPath = computed(() => findMenuPath(userStore.menuData, p => p.includes('publish')))
const articleListPath = computed(() => findMenuPath(userStore.menuData, p => p.includes('essay/list') || p.endsWith('/article')))
const commentPath = computed(() => findMenuPath(userStore.menuData, p => p.includes('comment')))
const categoryPath = computed(() => findMenuPath(userStore.menuData, p => p.includes('category')))
const tagPath = computed(() => findMenuPath(userStore.menuData, p => p.includes('tag')))

function navigateTo(path?: string) {
  if (path) router.push(path)
}

async function loadOverview() {
  const res = await getDashboardOverview()
  if (res?.data) overview.value = res.data
}

async function loadVisitTrend(days: number) {
  visitDays.value = days
  const res = await getVisitTrend(days)
  visitTrend.value = res?.data ?? []
}

async function loadArticleTrend() {
  const res = await getArticleTrend()
  articleTrend.value = res?.data ?? []
}

async function loadRegion() {
  const res = await getVisitorRegion()
  regionData.value = res?.data ?? []
}

async function loadCity() {
  const res = await getVisitorCity()
  cityData.value = res?.data ?? []
}

async function loadAll() {
  await Promise.all([
    loadOverview(),
    loadVisitTrend(visitDays.value),
    loadArticleTrend(),
    loadRegion(),
    loadCity(),
  ])
}

async function handleRefresh() {
  refreshing.value = true
  try {
    await Promise.all([
      loadAll(),
      monitorRef.value?.fetchData(),
    ])
  }
  finally {
    refreshing.value = false
  }
}

onMounted(async () => {
  await loadAll()
  loading.value = false
})
</script>

<template>
  <div class="dashboard">
    <!-- 顶部欢迎栏 -->
    <div class="welcome-banner">
      <div class="welcome-left">
        <div class="welcome-title">
          {{ greeting }}，{{ userStore.nickname || '管理员' }}
        </div>
        <div class="welcome-meta">
          <span>{{ todayText }}</span>
          <span class="meta-divider">·</span>
          <span>Crux-blog 站点运行概览</span>
        </div>
      </div>
      <div class="welcome-actions">
        <a-button :loading="refreshing" @click="handleRefresh">
          <template #icon><ReloadOutlined /></template>
          刷新数据
        </a-button>
        <a-button v-if="publishPath" type="primary" @click="navigateTo(publishPath)">
          <template #icon><EditOutlined /></template>
          写新文章
        </a-button>
      </div>
    </div>

    <!-- 第一行：核心指标卡片 -->
    <div class="stat-row">
      <StatCard
        title="文章总数"
        subtitle="已发布内容"
        :value="overview?.articleCount ?? 0"
        color="#4f46e5"
        bg-tint="rgba(79, 70, 229, 0.1)"
        icon="FileTextOutlined"
        :loading="loading"
        :clickable="Boolean(articleListPath)"
        @click="navigateTo(articleListPath)"
      />
      <StatCard
        title="总访问量"
        subtitle="全站累计浏览"
        :value="overview?.visitCount ?? 0"
        color="#0284c7"
        bg-tint="rgba(2, 132, 199, 0.1)"
        icon="EyeOutlined"
        :loading="loading"
      />
      <StatCard
        title="评论数"
        subtitle="读者互动留言"
        :value="overview?.commentCount ?? 0"
        color="#10b981"
        bg-tint="rgba(16, 185, 129, 0.1)"
        icon="MessageOutlined"
        :loading="loading"
        :clickable="Boolean(commentPath)"
        @click="navigateTo(commentPath)"
      />
      <StatCard
        title="分类数"
        subtitle="内容专栏"
        :value="overview?.categoryCount ?? 0"
        color="#f59e0b"
        bg-tint="rgba(245, 158, 11, 0.12)"
        icon="AppstoreOutlined"
        :loading="loading"
        :clickable="Boolean(categoryPath)"
        @click="navigateTo(categoryPath)"
      />
      <StatCard
        title="标签数"
        subtitle="文章话题索引"
        :value="overview?.tagCount ?? 0"
        color="#8b5cf6"
        bg-tint="rgba(139, 92, 246, 0.1)"
        icon="TagsOutlined"
        :loading="loading"
        :clickable="Boolean(tagPath)"
        @click="navigateTo(tagPath)"
      />
    </div>

    <!-- 第二行：访问量趋势 + 系统状态 -->
    <div class="grid-row grid-main-side">
      <VisitTrend
        :data="visitTrend"
        :days="visitDays"
        @update:days="loadVisitTrend"
      />
      <SystemMonitor ref="monitorRef" />
    </div>

    <!-- 第三行：访客地域分布 + 文章发布趋势 -->
    <div class="grid-row grid-map-trend">
      <VisitorMap
        :data="regionData"
        :city-data="cityData"
      />
      <ArticleTrend
        :data="articleTrend"
      />
    </div>
  </div>
</template>

<style scoped lang="less">
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 12px;
}

.welcome-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px 20px;
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.06) 0%, rgba(99, 102, 241, 0.05) 55%, rgba(255, 255, 255, 0.9) 100%);
  border: 1px solid rgba(37, 99, 235, 0.1);
}

.welcome-title {
  font-size: 18px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.35;
}

.welcome-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  font-size: 13px;
  color: #64748b;
}

.meta-divider {
  color: #cbd5e1;
}

.welcome-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stat-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}

.grid-row {
  display: grid;
  gap: 16px;
  align-items: stretch;
}

.grid-main-side {
  grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
}

.grid-map-trend {
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
}

@media (max-width: 1280px) {
  .stat-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1024px) {
  .grid-main-side,
  .grid-map-trend {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .stat-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

:global([data-theme='dark']) {
  .welcome-banner {
    background: linear-gradient(135deg, rgba(37, 99, 235, 0.16) 0%, rgba(99, 102, 241, 0.1) 60%, rgba(31, 31, 31, 0.95) 100%);
    border-color: rgba(99, 102, 241, 0.22);
  }

  .welcome-title {
    color: rgba(255, 255, 255, 0.92);
  }

  .welcome-meta {
    color: rgba(255, 255, 255, 0.55);
  }
}
</style>
