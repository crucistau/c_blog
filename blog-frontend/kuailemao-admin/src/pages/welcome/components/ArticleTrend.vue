<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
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

function renderChart() {
  if (!containerRef.value) return

  plot?.destroy()

  // 补全最近 12 个月月份序列，无发布的月份填 0，保证图表始终渲染完整坐标轴
  const chartData = fillTrendMonths(props.data, TREND_MONTHS)

  plot = new Column(containerRef.value, {
    data: chartData,
    xField: 'date',
    yField: 'count',
    color: '#52c41a',
    columnStyle: { radius: [4, 4, 0, 0] },
    xAxis: {
      label: {
        formatter: (text: string) => `${Number(text.slice(5))}月`,
      },
    },
    yAxis: { min: 0 },
    tooltip: {
      formatter: (datum: any) => ({
        name: '发布数',
        value: datum.count,
      }),
    },
    animation: { appear: { animation: 'scale-in-y' } },
  })

  plot.render()
}

onMounted(renderChart)
watch(() => props.data, renderChart, { deep: true })
</script>

<template>
  <div class="trend-card">
    <div class="trend-header">
      <div class="trend-title">
        <BarChartOutlined /> 文章发布趋势（近12个月）
      </div>
    </div>
    <div ref="containerRef" class="chart-container" />
  </div>
</template>

<style scoped lang="less">
.trend-card {
  background: #fff;
  border-radius: 8px;
  border: 1px solid #f0f0f0;
  padding: 16px;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.trend-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  flex-shrink: 0;
}

.trend-title {
  font-size: 16px;
  font-weight: 600;
}

.chart-container {
  flex: 1;
  min-height: 0;
}
</style>
