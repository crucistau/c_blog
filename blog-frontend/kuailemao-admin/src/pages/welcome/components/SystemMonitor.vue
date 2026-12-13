<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { getServiceMonitorData } from '~/api/server'

interface SysInfo {
  cpu: { cpuNum: number; used: number; sys: number; free: number }
  mem: { total: number; used: number; free: number; usage?: number }
  jvm: { total: number; free: number; used?: number; runTime?: string }
  sys: { computerName: string; computerIp: string; osName?: string }
  sysFiles: { usage: number; used?: string; total?: string }[]
}

const serverInfo = ref<SysInfo>()
const refreshing = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

async function fetchData() {
  refreshing.value = true
  try {
    const res = await getServiceMonitorData()
    if (res?.data)
      serverInfo.value = res.data
  }
  finally {
    refreshing.value = false
  }
}

onMounted(() => {
  fetchData()
  timer = setInterval(fetchData, 30000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

function clampPercent(val: number): number {
  if (!Number.isFinite(val)) return 0
  return Math.min(100, Math.max(0, Number(val.toFixed(1))))
}

function getStatusColor(percent: number): string {
  if (percent >= 85) return '#ef4444'
  if (percent >= 65) return '#f59e0b'
  return '#10b981'
}

const cpuPercent = computed(() => clampPercent(serverInfo.value?.cpu?.used ?? 0))

const memPercent = computed(() => {
  const m = serverInfo.value?.mem
  if (!m || !m.total) return 0
  return clampPercent((m.used / m.total) * 100)
})

const jvmPercent = computed(() => {
  const j = serverInfo.value?.jvm
  if (!j || !j.total) return 0
  const used = j.used ?? (j.total - j.free)
  return clampPercent((used / j.total) * 100)
})

const diskPercent = computed(() => {
  const files = serverInfo.value?.sysFiles
  if (!files?.length) return 0
  return clampPercent(Math.max(...files.map(f => f.usage ?? 0)))
})

const metrics = computed(() => {
  const info = serverInfo.value
  if (!info) return []
  const jvmUsed = info.jvm.used ?? Number((info.jvm.total - info.jvm.free).toFixed(1))
  return [
    {
      label: 'CPU',
      detail: info.cpu.cpuNum ? `${info.cpu.cpuNum} 核` : '',
      percent: cpuPercent.value,
      color: getStatusColor(cpuPercent.value),
    },
    {
      label: '内存',
      detail: `${info.mem.used} / ${info.mem.total} GB`,
      percent: memPercent.value,
      color: getStatusColor(memPercent.value),
    },
    {
      label: 'JVM',
      detail: `${jvmUsed} / ${info.jvm.total} MB`,
      percent: jvmPercent.value,
      color: jvmPercent.value >= 85 ? '#ef4444' : jvmPercent.value >= 65 ? '#f59e0b' : '#2563eb',
    },
    {
      label: '磁盘',
      detail: '最高分区占用',
      percent: diskPercent.value,
      color: getStatusColor(diskPercent.value),
    },
  ]
})

defineExpose({ fetchData })
</script>

<template>
  <div class="monitor-card">
    <div class="monitor-header">
      <div class="monitor-title">
        <span class="title-icon"><DashboardOutlined /></span>
        <span>系统状态</span>
      </div>
      <div class="monitor-actions">
        <span class="status-badge">
          <span class="status-dot" />
          运行正常
        </span>
        <a-tooltip title="刷新监控数据">
          <button
            type="button"
            class="icon-btn"
            :class="{ spinning: refreshing }"
            @click="fetchData"
          >
            <ReloadOutlined />
          </button>
        </a-tooltip>
      </div>
    </div>

    <div class="monitor-body">
      <template v-if="serverInfo">
        <div class="metrics-list">
          <div v-for="item in metrics" :key="item.label" class="monitor-item">
            <div class="item-label">
              <div class="label-left">
                <span class="label-name">{{ item.label }}</span>
                <span v-if="item.detail" class="label-detail">{{ item.detail }}</span>
              </div>
              <span class="item-value" :style="{ color: item.color }">{{ item.percent }}%</span>
            </div>
            <a-progress
              :percent="item.percent"
              :show-info="false"
              :stroke-width="7"
              :stroke-color="item.color"
              trail-color="rgba(148, 163, 184, 0.16)"
            />
          </div>
        </div>

        <div class="monitor-footer">
          <div class="info-cell">
            <span class="info-label">主机</span>
            <span class="info-val" :title="serverInfo.sys.computerName">{{ serverInfo.sys.computerName }}</span>
          </div>
          <div class="info-cell">
            <span class="info-label">IP</span>
            <span class="info-val">{{ serverInfo.sys.computerIp }}</span>
          </div>
          <div v-if="serverInfo.jvm.runTime" class="info-cell info-cell-full">
            <span class="info-label">运行时长</span>
            <span class="info-val">{{ serverInfo.jvm.runTime }}</span>
          </div>
        </div>
      </template>
      <a-skeleton v-else active :paragraph="{ rows: 5 }" />
    </div>
  </div>
</template>

<style scoped lang="less">
.monitor-card {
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

.monitor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  flex-shrink: 0;
}

.monitor-title {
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
  background: rgba(16, 185, 129, 0.12);
  color: #10b981;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}

.monitor-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #059669;
  background: rgba(16, 185, 129, 0.1);
  padding: 2px 9px;
  border-radius: 999px;
  font-weight: 500;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.25);
}

.icon-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
  background: transparent;
  color: #64748b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    color: #2563eb;
    border-color: rgba(37, 99, 235, 0.35);
    background: rgba(37, 99, 235, 0.05);
  }

  &.spinning :deep(.anticon) {
    animation: spin 0.8s linear infinite;
  }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.monitor-body {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  flex: 1;
  min-height: 0;
}

.metrics-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.monitor-item {
  :deep(.ant-progress) {
    margin-bottom: 0;
    line-height: 1;
  }

  .item-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 4px;
    font-size: 13px;
  }

  .label-left {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .label-name {
    font-weight: 600;
    color: #334155;
  }

  .label-detail {
    font-size: 11px;
    color: #94a3b8;
    font-variant-numeric: tabular-nums;
  }

  .item-value {
    font-weight: 700;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
}

.monitor-footer {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #f1f5f9;
  flex-shrink: 0;
}

.info-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
}

.info-cell-full {
  grid-column: 1 / -1;
}

.info-label {
  color: #94a3b8;
  flex-shrink: 0;
}

.info-val {
  color: #475569;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

:global([data-theme='dark']) {
  .monitor-card {
    background: #1f1f1f;
    border-color: rgba(255, 255, 255, 0.08);
  }

  .monitor-title {
    color: rgba(255, 255, 255, 0.9);
  }

  .monitor-item .label-name {
    color: rgba(255, 255, 255, 0.85);
  }

  .monitor-footer {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(255, 255, 255, 0.06);
  }

  .info-val {
    color: rgba(255, 255, 255, 0.78);
  }

  .icon-btn {
    border-color: rgba(255, 255, 255, 0.14);
    color: rgba(255, 255, 255, 0.65);
  }
}
</style>
