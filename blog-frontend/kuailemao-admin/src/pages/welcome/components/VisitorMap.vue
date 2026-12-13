<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as echarts from 'echarts/core'
import { EffectScatterChart, MapChart, ScatterChart } from 'echarts/charts'
import { GeoComponent, TitleComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsType } from 'echarts/core'
import type { CityStat, RegionStat } from '~/api/blog/dashboard'
import chinaGeo from '~/assets/geo/china.json'
import geoCoordMap from '~/assets/geo/city2coord.json'

echarts.use([
  MapChart,
  ScatterChart,
  EffectScatterChart,
  GeoComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
])

function getPolygonMaxLat(coords: unknown): number {
  let maxLat = -Infinity
  const walk = (node: unknown) => {
    if (!Array.isArray(node) || node.length === 0) return
    if (typeof node[0] === 'number' && typeof node[1] === 'number') {
      if (node[1] > maxLat) maxLat = node[1]
      return
    }
    for (const child of node) walk(child)
  }
  walk(coords)
  return maxLat
}

/**
 * 清理 GeoJSON 中南沙远海散点与重复九段线（ECharts 注册 'china' 时会自动在右下角绘制标准南海诸岛插图），
 * 避免原始包围盒拉长至北纬 3° 导致中国大陆主体在容器内显示过小。
 */
function buildChinaGeoJson(raw: any) {
  return {
    ...raw,
    features: (raw.features || [])
      .filter((feature: any) => Boolean(feature?.properties?.name))
      .map((feature: any) => {
        if (feature.properties.name === '海南省' && feature.geometry?.type === 'MultiPolygon') {
          const mainlandHainan = feature.geometry.coordinates.filter(
            (polygon: unknown) => getPolygonMaxLat(polygon) >= 17.5,
          )
          return {
            ...feature,
            geometry: {
              ...feature.geometry,
              coordinates: mainlandHainan,
            },
          }
        }
        return feature
      }),
  }
}

echarts.registerMap('china', buildChinaGeoJson(chinaGeo) as any)

const CHINA_PROVINCES: string[] = (chinaGeo as any).features
  .map((f: any) => f?.properties?.name as string | undefined)
  .filter((name: string | undefined): name is string => Boolean(name))

const PROVINCE_SUFFIX_RE = /(特别行政区|回族自治区|壮族自治区|维吾尔自治区|自治区|省|市)$/

const PROVINCE_ALIAS_MAP = new Map<string, string>()
for (const fullName of CHINA_PROVINCES) {
  PROVINCE_ALIAS_MAP.set(fullName, fullName)
  PROVINCE_ALIAS_MAP.set(fullName.replace(PROVINCE_SUFFIX_RE, ''), fullName)
}

function normalizeChinaProvince(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const direct = PROVINCE_ALIAS_MAP.get(trimmed)
  if (direct) return direct
  const stripped = trimmed.replace(PROVINCE_SUFFIX_RE, '')
  if (stripped.length < 2) return null
  return PROVINCE_ALIAS_MAP.get(stripped) ?? null
}

// 补充 city2coord.json 中缺失的港澳台及常见省直辖县级市坐标
const EXTRA_CITY_COORDS: Record<string, [string, string]> = {
  香港: ['114.165460', '22.275340'],
  澳门: ['113.549130', '22.198750'],
  台湾: ['121.520076', '25.030724'],
  仙桃市: ['113.454500', '30.362500'],
  潜江市: ['112.899300', '30.402100'],
  天门市: ['113.166100', '30.663400'],
  神农架林区: ['110.675800', '31.744400'],
  石河子市: ['86.080400', '44.305300'],
}

const CITY_ALIAS_MAP: Record<string, string> = {
  台湾省: '台湾',
}

const ALL_CITY_COORDS: Record<string, string[]> = {
  ...(geoCoordMap as Record<string, string[]>),
  ...EXTRA_CITY_COORDS,
}
const ALL_CITY_KEYS = Object.keys(ALL_CITY_COORDS)
const CITY_SUFFIX_RE = /(特别行政区|自治州|自治县|地区|林区|新区|盟|州|市|区|县)$/

function resolveDomesticCity(raw?: string): { canonical: string; coord: [number, number] } | null {
  const rawTrimmed = raw?.trim()
  if (!rawTrimmed) return null
  const trimmed = CITY_ALIAS_MAP[rawTrimmed] ?? rawTrimmed

  const toPair = (key: string): { canonical: string; coord: [number, number] } => {
    const pair = ALL_CITY_COORDS[key]
    return {
      canonical: key,
      coord: [Number.parseFloat(pair[0]), Number.parseFloat(pair[1])],
    }
  }

  if (trimmed in ALL_CITY_COORDS)
    return toPair(trimmed)

  const stripped = trimmed.replace(CITY_SUFFIX_RE, '')
  if (stripped.length >= 2) {
    if (stripped in ALL_CITY_COORDS)
      return toPair(stripped)
    if (`${stripped}市` in ALL_CITY_COORDS)
      return toPair(`${stripped}市`)
    const prefixMatch = ALL_CITY_KEYS.find(k => k.startsWith(stripped))
    if (prefixMatch)
      return toPair(prefixMatch)
  }

  for (const key of ALL_CITY_KEYS) {
    if (key.length >= 2 && trimmed.includes(key))
      return toPair(key)
  }

  return null
}

const props = defineProps<{
  data: RegionStat[]
  cityData: CityStat[]
}>()

const containerRef = ref<HTMLDivElement>()
const chartRef = shallowRef<EChartsType | null>(null)
let resizeObserver: ResizeObserver | undefined

interface DomesticCityPoint {
  name: string
  count: number
  value: [number, number, number]
}

interface RankItem {
  name: string
  count: number
  percent: number
}

// 仅保留国内省份数据，并归一化名称以精准匹配中国地图底图
const domesticProvinces = computed<RegionStat[]>(() => {
  const map = new Map<string, number>()
  for (const item of props.data) {
    if (!item.count || item.count <= 0) continue
    const province = normalizeChinaProvince(item.province)
    if (!province) continue
    map.set(province, (map.get(province) ?? 0) + item.count)
  }
  return Array.from(map.entries())
    .map(([province, count]) => ({ province, count }))
    .sort((a, b) => b.count - a.count)
})

// 仅保留国内城市数据，过滤海外城市/国家并合并同城别名
const domesticCities = computed<DomesticCityPoint[]>(() => {
  const map = new Map<string, DomesticCityPoint>()
  for (const item of props.cityData) {
    if (!item.count || item.count <= 0) continue
    const resolved = resolveDomesticCity(item.city)
    if (!resolved) continue

    const existing = map.get(resolved.canonical)
    if (existing) {
      existing.count += item.count
      existing.value[2] = existing.count
    }
    else {
      map.set(resolved.canonical, {
        name: resolved.canonical,
        count: item.count,
        value: [resolved.coord[0], resolved.coord[1], item.count],
      })
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count)
})

const rankingList = computed<RankItem[]>(() => {
  const source = domesticCities.value.length
    ? domesticCities.value.map(c => ({ name: c.name, count: c.count }))
    : domesticProvinces.value.map(r => ({ name: r.province, count: r.count }))

  const topItems = source.slice(0, 8)
  const maxCount = topItems[0]?.count || 1
  return topItems.map(item => ({
    name: item.name,
    count: item.count,
    percent: Math.max(8, Math.round((item.count / maxCount) * 100)),
  }))
})

const rankingTitle = computed(() => (domesticCities.value.length ? '国内热门城市 Top' : '国内热门省份 Top'))

function renderChart() {
  if (!containerRef.value) return
  if (!containerRef.value.clientWidth || !containerRef.value.clientHeight) return
  if (!chartRef.value) chartRef.value = echarts.init(containerRef.value)

  const sortedCities = domesticCities.value
  const top5 = sortedCities.slice(0, 5)
  const rest = sortedCities.slice(5)

  const provinceMap = new Map<string, number>()
  domesticProvinces.value.forEach(d => provinceMap.set(d.province, d.count))
  const maxProvinceCount = Math.max(1, ...domesticProvinces.value.map(d => d.count))

  chartRef.value.setOption({
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(15, 23, 42, 0.9)',
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#fff', fontSize: 12 },
      formatter: (params: any) => {
        if (params.seriesType === 'effectScatter' || params.seriesType === 'scatter')
          return `${params.name}<br/>累计访客：<strong>${params.value[2]}</strong>`
        if (params.seriesType === 'map') {
          const count = provinceMap.get(params.name) ?? 0
          return `${params.name}<br/>累计访客：<strong>${count}</strong>`
        }
        return ''
      },
    },
    visualMap: {
      show: false,
      min: 0,
      max: maxProvinceCount,
      seriesIndex: [0],
      inRange: {
        color: ['#eef2f7', '#dbeafe', '#93c5fd', '#3b82f6'],
      },
    },
    geo: {
      map: 'china',
      roam: true,
      top: 4,
      bottom: 4,
      left: 4,
      right: 4,
      zoom: 1.04,
      scaleLimit: { min: 0.9, max: 6 },
      itemStyle: {
        areaColor: '#eef2f7',
        borderColor: '#cbd5e1',
        borderWidth: 0.8,
      },
      emphasis: {
        itemStyle: { areaColor: '#bfdbfe' },
        label: { show: true, color: '#0f172a', fontSize: 11 },
      },
    },
    series: [
      {
        type: 'map',
        geoIndex: 0,
        data: domesticProvinces.value.map(d => ({ name: d.province, value: d.count })),
      },
      {
        type: 'scatter',
        coordinateSystem: 'geo',
        data: rest.map(d => ({ name: d.name, value: d.value })),
        symbolSize: (val: number[]) => Math.min(16, Math.max(6, Math.sqrt(val[2]) * 3)),
        itemStyle: {
          color: '#2563eb',
          opacity: 0.82,
        },
        label: { show: false },
        emphasis: {
          itemStyle: { opacity: 1 },
          label: { show: true, formatter: '{b}', fontSize: 11, color: '#0f172a' },
        },
      },
      {
        type: 'effectScatter',
        coordinateSystem: 'geo',
        data: top5.map(d => ({ name: d.name, value: d.value })),
        symbolSize: (val: number[]) => Math.min(22, Math.max(10, Math.sqrt(val[2]) * 4.5)),
        showEffectOn: 'render',
        rippleEffect: {
          brushType: 'stroke',
          scale: 3.2,
          period: 4,
        },
        itemStyle: {
          color: '#f43f5e',
          shadowBlur: 12,
          shadowColor: 'rgba(244, 63, 94, 0.45)',
        },
        label: {
          show: true,
          position: 'top',
          distance: 6,
          formatter: '{b}',
          fontSize: 11,
          fontWeight: 500,
          color: '#1e293b',
          backgroundColor: 'rgba(255, 255, 255, 0.86)',
          borderColor: 'rgba(15, 23, 42, 0.08)',
          borderWidth: 1,
          padding: [2, 5],
          borderRadius: 4,
        },
        labelLayout: {
          hideOverlap: true,
        },
      },
    ],
  }, true)
}

function handleRankHover(name: string) {
  if (!chartRef.value) return
  if (domesticCities.value.length) {
    const idx = domesticCities.value.findIndex(c => c.name === name)
    if (idx === -1) return
    const seriesIndex = idx < 5 ? 2 : 1
    const dataIndex = idx < 5 ? idx : idx - 5
    chartRef.value.dispatchAction({ type: 'showTip', seriesIndex, dataIndex })
  }
  else {
    chartRef.value.dispatchAction({ type: 'showTip', seriesIndex: 0, name })
  }
}

function handleRankLeave() {
  chartRef.value?.dispatchAction({ type: 'hideTip' })
}

function handleResize() {
  renderChart()
  chartRef.value?.resize()
}

onMounted(() => {
  nextTick(() => {
    if (!containerRef.value) return
    resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(containerRef.value)
    renderChart()
  })
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  resizeObserver?.disconnect()
  chartRef.value?.dispose()
  chartRef.value = null
})

watch([() => props.data, () => props.cityData], handleResize, { deep: true })
</script>

<template>
  <div class="map-card">
    <div class="map-header">
      <div class="map-title">
        <span class="title-icon"><EnvironmentOutlined /></span>
        <span>访客地域分布</span>
      </div>
      <div v-if="domesticProvinces.length || domesticCities.length" class="map-chips">
        <span v-if="domesticProvinces.length" class="summary-chip">
          覆盖 <strong>{{ domesticProvinces.length }}</strong> 省
        </span>
        <span v-if="domesticCities.length" class="summary-chip">
          <strong>{{ domesticCities.length }}</strong> 城
        </span>
      </div>
    </div>

    <div class="map-body" :class="{ 'has-ranking': rankingList.length > 0 }">
      <div ref="containerRef" class="chart-container" />

      <div v-if="rankingList.length" class="ranking-panel">
        <div class="ranking-title">{{ rankingTitle }}</div>
        <div class="ranking-list">
          <div
            v-for="(item, idx) in rankingList"
            :key="item.name"
            class="ranking-item"
            @mouseenter="handleRankHover(item.name)"
            @mouseleave="handleRankLeave"
          >
            <div class="ranking-row">
              <span class="rank-index" :class="`top-${idx + 1}`">{{ idx + 1 }}</span>
              <span class="rank-name" :title="item.name">{{ item.name }}</span>
              <span class="rank-count">{{ item.count }}</span>
            </div>
            <div class="rank-bar-track">
              <div
                class="rank-bar-fill"
                :class="{ 'is-top': idx < 3 }"
                :style="{ width: `${item.percent}%` }"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="!domesticProvinces.length && !domesticCities.length" class="empty-hint">
      暂无国内访客地域数据，产生国内访问后将按省市自动聚合展示。
    </div>
  </div>
</template>

<style scoped lang="less">
.map-card {
  background: var(--ant-color-bg-container, #ffffff);
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 440px;
}

.map-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.map-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
}

.title-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(244, 63, 94, 0.1);
  color: #f43f5e;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}

.map-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.summary-chip {
  font-size: 12px;
  color: #64748b;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 2px 10px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;

  strong {
    color: #0f172a;
    font-weight: 600;
  }
}

.map-body {
  flex: 1;
  min-height: 360px;
  display: flex;
  gap: 18px;
}

.chart-container {
  flex: 1;
  min-width: 0;
  min-height: 360px;
}

.ranking-panel {
  width: 210px;
  flex-shrink: 0;
  border-left: 1px solid #f1f5f9;
  padding-left: 18px;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.ranking-title {
  font-size: 13px;
  font-weight: 600;
  color: #475569;
  margin-bottom: 14px;
  letter-spacing: 0.02em;
}

.ranking-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ranking-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 3px 6px;
  margin: 0 -6px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgba(37, 99, 235, 0.05);
  }
}

.ranking-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.rank-index {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #64748b;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  &.top-1 {
    background: rgba(244, 63, 94, 0.14);
    color: #e11d48;
  }

  &.top-2 {
    background: rgba(245, 158, 11, 0.14);
    color: #d97706;
  }

  &.top-3 {
    background: rgba(37, 99, 235, 0.12);
    color: #2563eb;
  }
}

.rank-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #334155;
  font-weight: 500;
}

.rank-count {
  color: #0f172a;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.rank-bar-track {
  height: 5px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
}

.rank-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: #93c5fd;
  transition: width 0.35s ease;

  &.is-top {
    background: linear-gradient(90deg, #3b82f6, #6366f1);
  }
}

.empty-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #94a3b8;
  text-align: center;
}

@media (max-width: 768px) {
  .map-body.has-ranking {
    flex-direction: column;
  }

  .ranking-panel {
    width: 100%;
    border-left: none;
    border-top: 1px solid #f1f5f9;
    padding-left: 0;
    padding-right: 0;
    padding-top: 14px;
  }
}

:global([data-theme='dark']) {
  .map-card {
    background: #1f1f1f;
    border-color: rgba(255, 255, 255, 0.08);
  }

  .map-title {
    color: rgba(255, 255, 255, 0.9);
  }

  .summary-chip {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.65);

    strong {
      color: rgba(255, 255, 255, 0.92);
    }
  }

  .ranking-panel {
    border-color: rgba(255, 255, 255, 0.08);
  }

  .ranking-title {
    color: rgba(255, 255, 255, 0.72);
  }

  .ranking-item:hover {
    background: rgba(255, 255, 255, 0.05);
  }

  .rank-name {
    color: rgba(255, 255, 255, 0.8);
  }

  .rank-count {
    color: rgba(255, 255, 255, 0.92);
  }

  .rank-index {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.65);
  }

  .rank-bar-track {
    background: rgba(255, 255, 255, 0.08);
  }
}
</style>
