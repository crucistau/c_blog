<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import surfaceUrl from '@/assets/images/ocean/surface.webp';
import underwaterUrl from '@/assets/images/ocean/underwater.webp';
import { createOceanRenderer } from './renderer';
import { getOceanTransition } from './transition';

const props = defineProps<{ progress: number; reducedMotion: boolean }>();
const canvas = ref<HTMLCanvasElement>();
const bubbles = ref<HTMLCanvasElement>();
const stillOpacity = computed(() => getOceanTransition(props.progress).immersion);
const ready = ref(false);
const errorMessage = ref('');
let renderer: ReturnType<typeof createOceanRenderer> | undefined;
let animation = 0;
let disposed = false;
let clock = 0;
let previousTime = 0;
let resizeObserver: ResizeObserver;
const images: HTMLImageElement[] = [];

function drawFrame(now: number) {
  animation = 0;
  if (!renderer || document.hidden || disposed) return;
  if (previousTime) clock += (now - previousTime) / 1000;
  previousTime = now;
  renderer.draw(props.progress, props.reducedMotion ? 0 : clock, props.reducedMotion);
  // 阅读阶段停止持续绘制，回到首屏时继续，后台标签页也暂停。
  if (props.progress < 1 && !props.reducedMotion) animation = requestAnimationFrame(drawFrame);
  else previousTime = 0;
}
function requestDraw() {
  if (renderer && !animation && !document.hidden) animation = requestAnimationFrame(drawFrame);
}
function onVisibilityChange() {
  cancelAnimationFrame(animation);
  animation = 0;
  previousTime = 0;
  if (!document.hidden) requestDraw();
}
function showFailure(error: unknown) {
  console.error('海洋动态场景不可用：', error);
  errorMessage.value = '海洋动画暂时不可用，仍可直接前往文章区。';
  ready.value = false;
  cancelAnimationFrame(animation);
  animation = 0;
  renderer?.dispose();
  renderer = undefined;
}
function onContextLost(event: Event) {
  event.preventDefault();
  showFailure(new Error('WebGL 上下文丢失'));
}
function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    images.push(image);
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`海洋图片加载失败：${url}`));
    image.src = url;
  });
}
watch(() => [props.progress, props.reducedMotion], requestDraw);

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisibilityChange);
  canvas.value?.addEventListener('webglcontextlost', onContextLost);
  resizeObserver = new ResizeObserver(() => { renderer?.resize(); requestDraw(); });
  if (canvas.value) resizeObserver.observe(canvas.value);
  try {
    const loaded = await Promise.all([loadImage(surfaceUrl), loadImage(underwaterUrl)]);
    if (disposed || !canvas.value || !bubbles.value) return;
    renderer = createOceanRenderer(canvas.value, bubbles.value, loaded as [HTMLImageElement, HTMLImageElement]);
    renderer.resize();
    renderer.draw(props.progress, 0, props.reducedMotion);
    ready.value = true;
    requestDraw();
  } catch (error) {
    if (!disposed) showFailure(error);
  }
});
onUnmounted(() => {
  disposed = true;
  cancelAnimationFrame(animation);
  resizeObserver.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  canvas.value?.removeEventListener('webglcontextlost', onContextLost);
  images.forEach(image => { image.onload = null; image.onerror = null; });
  renderer?.dispose();
});
</script>

<template>
  <div class="ocean-scene">
    <img class="ocean-still" :src="surfaceUrl" alt="" fetchpriority="high" aria-hidden="true" />
    <img class="ocean-still" :src="underwaterUrl" alt="" :style="{ opacity: stillOpacity }" aria-hidden="true" />
    <canvas ref="canvas" :class="{ ready }" aria-hidden="true" />
    <canvas ref="bubbles" :class="{ ready }" aria-hidden="true" />
    <span v-if="errorMessage" class="ocean-error" role="status">{{ errorMessage }}</span>
  </div>
</template>

<style scoped>
.ocean-scene { position: sticky; top: 0; height: 100svh; margin-bottom: -100svh; overflow: hidden; pointer-events: none; }
.ocean-still, canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
canvas { opacity: 0; }
canvas.ready { opacity: 1; }
.ocean-error { position: absolute; bottom: 80px; left: 7%; right: 7%; color: #fff; font-size: 12px; padding: 10px 16px; background: #163b4c; border-radius: 8px; }
</style>
