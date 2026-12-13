<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
  value: number | string
  color: string
  bgTint: string
  icon: string
  loading?: boolean
  clickable?: boolean
}>()

const emit = defineEmits<{
  (e: 'click'): void
}>()
</script>

<template>
  <div
    class="stat-card"
    :class="{ 'is-clickable': clickable }"
    :style="{ '--accent-color': color, '--accent-bg': bgTint }"
    @click="clickable && emit('click')"
  >
    <div class="stat-top">
      <div class="stat-meta">
        <div class="stat-title">{{ title }}</div>
        <div v-if="subtitle" class="stat-subtitle">{{ subtitle }}</div>
      </div>
      <div class="stat-icon">
        <component :is="icon" />
      </div>
    </div>

    <div class="stat-bottom">
      <a-skeleton-input v-if="loading" active size="small" :style="{ width: '88px', height: '32px' }" />
      <div v-else class="stat-value">
        {{ typeof value === 'number' ? value.toLocaleString() : value }}
      </div>
      <span v-if="clickable" class="stat-arrow">
        <RightOutlined />
      </span>
    </div>
  </div>
</template>

<style scoped lang="less">
.stat-card {
  position: relative;
  overflow: hidden;
  background: var(--ant-color-bg-container, #ffffff);
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: var(--accent-color);
    opacity: 0.85;
  }

  &.is-clickable {
    cursor: pointer;
  }

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(22, 119, 255, 0.22);
    box-shadow: 0 10px 24px -8px rgba(15, 23, 42, 0.12);

    .stat-arrow {
      opacity: 1;
      transform: translateX(2px);
    }
  }
}

.stat-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.stat-meta {
  min-width: 0;
}

.stat-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  line-height: 1.4;
}

.stat-subtitle {
  font-size: 12px;
  color: #94a3b8;
  margin-top: 2px;
}

.stat-icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--accent-bg);
  color: var(--accent-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  flex-shrink: 0;
}

.stat-bottom {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.15;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.stat-arrow {
  font-size: 12px;
  color: #94a3b8;
  opacity: 0;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

:global([data-theme='dark']) {
  .stat-card {
    background: #1f1f1f;
    border-color: rgba(255, 255, 255, 0.08);
  }

  .stat-title {
    color: rgba(255, 255, 255, 0.85);
  }

  .stat-value {
    color: rgba(255, 255, 255, 0.95);
  }

  .stat-subtitle {
    color: rgba(255, 255, 255, 0.45);
  }
}
</style>
