<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Column } from '@antv/g2plot'
import type { TrendItem } from '~/api/blog/dashboard'
import { fillTrendMonths } from '../utils'

// 与后端 selectArticleTrend 的统计窗口保持一致（最近 12 个月，含当月）
const TREND_MONTHS = 12

const props = defineProps<{
  data: TrendItem[]
}>()

const containerRef = ref<HTMLDivElement>()
let plot: Column | null = null

const chartData = computed(() => fillTrendMonths(props.data, TREND_MONTHS))

const totalPublished = computed(() =>
  chartData.value.reduce((sum, item) => sum + (item.count ?? 0), 0),
)

function renderChart() {
  if (!containerRef.value) return

  plot?.destroy()

  plot = new Column(containerRef.value, {
    data: chartData.value,
    xField: 'date',
    yField: 'count',
    padding: [24, 16, 28, 32],
    maxColumnWidth: 28,
    color: 'l(270) 0:#60a5fa 1:#4f46e5',
    columnStyle: {
      radius: [6, 6, 0, 0],
    },
    label: {
      position: 'top',
      offset: 6,
      style: {
        fill: '#64748b',
        fontSize: 11,
        fontWeight: 600,
      },
      formatter: (datum: any) => (datum.count > 0 ? String(datum.count) : ''),
    },
    xAxis: {
      line: { style: { stroke: '#e2e8f0' } },
      tickLine: null,
      label: {
        style: { fill: '#64748b', fontSize: 11 },
        formatter: (text: string) => `${Number(text.slice(5))}月`,
      },
    },
    yAxis: {
      min: 0,
      minLimit: 0,
      grid: {
        line: {
          style: { stroke: '#f1f5f9', lineDash: [4, 4] },
        },
      },
      label: {
        style: { fill: '#64748b', fontSize: 11 },
        formatter: (val: string) => (Number.isInteger(Number(val)) ? val : ''),
      },
    },
    tooltip: {
      formatter: (datum: any) => ({
        name: '发布文章',
        value: `${datum.count} 篇`,
      }),
    },
    animation: { appear: { animation: 'scale-in-y', duration: 600 } },
  })

  plot.render()
}

onMounted(renderChart)
onBeforeUnmount(() => {
  plot?.destroy()
  plot = null
})
watch(() => props.data, renderChart, { deep: true })
</script>

<template>
  <div class="trend-card">
    <div class="trend-header">
      <div class="trend-title">
        <span class="title-icon"><BarChartOutlined /></span>
        <span>文章发布趋势</span>
      </div>
      <span class="summary-chip">
        近 12 个月共 <strong>{{ totalPublished }}</strong> 篇
      </span>
    </div>
    <div ref="containerRef" class="chart-container" />
  </div>
</template>

<style scoped lang="less">
.trend-card {
  background: var(--ant-color-bg-container, #ffffff);
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 360px;
}

.trend-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.trend-title {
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
  background: rgba(79, 70, 229, 0.1);
  color: #4f46e5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}

.summary-chip {
  font-size: 12px;
  color: #64748b;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 2px 10px;
  font-variant-numeric: tabular-nums;

  strong {
    color: #0f172a;
    font-weight: 600;
    margin: 0 2px;
  }
}

.chart-container {
  flex: 1;
  min-height: 280px;
}

:global([data-theme='dark']) {
  .trend-card {
    background: #1f1f1f;
    border-color: rgba(255, 255, 255, 0.08);
  }

  .trend-title {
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
}
</style>
