<template>
  <div class="loading loading-active" v-if="visible">
    <div class="load-box">
      <img class="loading-img" src="https://image.kuailemao.xyz/blog/loading/loading-gif.gif" alt="Loading">
      <span>比卡丘正在带着数据走向你~~</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, onUnmounted, watch} from 'vue';
import {useRoute} from 'vue-router';
import useLoadingStore from "@/store/modules/loading.ts";
const loadingStore = useLoadingStore()
// 海洋首页的本地场景不依赖网站信息接口，内容组件各自展示加载状态。
const route = useRoute()
const visible = computed(() => loadingStore.isLoading && route.matched.length > 0 && route.name !== 'home')
const scrollLockClass = 'blog-loading-scroll-locked'

// 只有实际显示全屏加载层时才锁滚动；专属类名不覆盖播放器、相册等组件的内联样式。
watch(visible, (show) => {
  document.body.classList.toggle(scrollLockClass, show)
}, {immediate: true, flush: 'sync'})

onUnmounted(() => document.body.classList.remove(scrollLockClass))
</script>

<style>
body.blog-loading-scroll-locked { overflow: hidden; }
</style>

<style scoped lang="scss">

.loading {
  width: 100%;
  height: 100%;
  position: fixed;
  background: var(--el-bg-color);
  top: 0;
  left: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 999;

  .load-box{
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;

    .loading-img{
      // 不可拖动
      user-select: none;
      -webkit-user-drag: none;
    }

    span{
      margin-top: 1rem;
      font-size: 1rem;
      font-weight: bold;
    }
  }
}
</style>
