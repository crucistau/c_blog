<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Area } from '@antv/g2plot'
import type { TrendItem } from '~/api/blog/dashboard'
import { fillTrendDates } from '../utils'

const props = defineProps<{
  data: TrendItem[]
  days: number
}>()

const emit = defineEmits<{
  (e: 'update:days', days: number): void
}>()

const containerRef = ref<HTMLDivElement>()
let plot: Area | null = null

const chartData = computed(() => fillTrendDates(props.data, props.days))

const totalVisits = computed(() =>
  chartData.value.reduce((sum, item) => sum + (item.count ?? 0), 0),
)

const avgVisits = computed(() => {
  if (!props.days) return '0'
  return (totalVisits.value / props.days).toFixed(1)
})

function renderChart() {
  if (!containerRef.value) return

  plot?.destroy()

  plot = new Area(containerRef.value, {
    data: chartData.value,
    xField: 'date',
    yField: 'count',
    smooth: false,
    padding: [16, 16, 28, 36],
    color: '#2563eb',
    line: {
      size: 2.5,
      color: '#2563eb',
    },
    areaStyle: () => ({
      fill: 'l(270) 0:rgba(37,99,235,0.02) 0.5:rgba(37,99,235,0.14) 1:rgba(37,99,235,0.32)',
    }),
    point: {
      size: props.days <= 7 ? 4 : 3,
      shape: 'circle',
      style: {
        fill: '#ffffff',
        stroke: '#2563eb',
        lineWidth: 2,
      },
    },
    xAxis: {
      range: [0.02, 0.98],
      line: { style: { stroke: '#e2e8f0' } },
      tickLine: null,
      label: {
        style: { fill: '#64748b', fontSize: 11 },
        formatter: (text: string) => text.slice(5),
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
      showMarkers: true,
      formatter: (datum: any) => ({
        name: '当日访问量',
        value: `${datum.count} 次`,
      }),
    },
    animation: { appear: { animation: 'wave-in', duration: 600 } },
  })

  plot.render()
}

onMounted(renderChart)
onBeforeUnmount(() => {
  plot?.destroy()
  plot = null
})
watch([() => props.data, () => props.days], renderChart, { deep: true })
</script>

<template>
  <div class="trend-card">
    <div class="trend-header">
      <div class="trend-heading">
        <div class="trend-title">
          <span class="title-icon"><LineChartOutlined /></span>
          <span>访问量趋势</span>
        </div>
        <div class="trend-summary">
          <span class="summary-chip">
            近 {{ days }} 天累计 <strong>{{ totalVisits.toLocaleString() }}</strong>
          </span>
          <span class="summary-chip">
            日均 <strong>{{ avgVisits }}</strong>
          </span>
        </div>
      </div>
      <div class="trend-tabs">
        <button
          type="button"
          class="tab-pill"
          :class="{ active: days === 7 }"
          @click="emit('update:days', 7)"
        >
          近 7 天
        </button>
        <button
          type="button"
          class="tab-pill"
          :class="{ active: days === 30 }"
          @click="emit('update:days', 30)"
        >
          近 30 天
        </button>
      </div>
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
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.trend-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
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
  background: rgba(37, 99, 235, 0.1);
  color: #2563eb;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}

.trend-summary {
  display: flex;
  align-items: center;
  gap: 8px;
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
    margin-left: 2px;
  }
}

.trend-tabs {
  display: inline-flex;
  align-items: center;
  background: #f1f5f9;
  padding: 3px;
  border-radius: 8px;
  gap: 2px;
}

.tab-pill {
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    color: #0f172a;
  }

  &.active {
    background: #ffffff;
    color: #2563eb;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
  }
}

.chart-container {
  flex: 1;
  min-height: 260px;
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

  .trend-tabs {
    background: rgba(255, 255, 255, 0.08);
  }

  .tab-pill {
    color: rgba(255, 255, 255, 0.65);

    &.active {
      background: #2563eb;
      color: #ffffff;
    }
  }
}
</style>
