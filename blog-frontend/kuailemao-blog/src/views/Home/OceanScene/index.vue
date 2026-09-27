<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import surfaceUrl from '@/assets/images/ocean/surface.webp';
import underwaterUrl from '@/assets/images/ocean/underwater.webp';
import { createOceanRenderer } from './renderer';
import { getOceanTransition } from './transition';
import type { DivePhase, DiveFrame } from './useDiveProgress';

const props = defineProps<{
  phase: DivePhase;
  reducedMotion: boolean;
  /** 由 useDiveProgress 提供的注册函数。场景不再自己驱动 requestAnimationFrame。 */
  registerFrame: (frame: DiveFrame) => () => void;
  requestFrame: () => void;
}>();

const scene = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const bubbles = ref<HTMLCanvasElement>();
const ready = ref(false);
const errorMessage = ref('');
let renderer: ReturnType<typeof createOceanRenderer> | undefined;
let stopFrame: (() => void) | undefined;
let disposed = false;
let resizeObserver: ResizeObserver;
const images: HTMLImageElement[] = [];

function showFailure(error: unknown) {
  console.error('海洋动态场景不可用：', error);
  errorMessage.value = '海洋动画暂时不可用，仍可直接前往文章区。';
  ready.value = false;
  renderer?.dispose();
  renderer = undefined;
  props.requestFrame();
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

onMounted(async () => {
  canvas.value?.addEventListener('webglcontextlost', onContextLost);
  resizeObserver = new ResizeObserver(() => {
    renderer?.resize();
    props.requestFrame();
  });
  if (canvas.value) resizeObserver.observe(canvas.value);

  // 与首屏文案共用同一个 rAF 循环，画面与文字永远处在同一帧。
  // 渲染器就绪前（以及 WebGL 不可用时）同一个回调负责推进静态兜底图的交叉淡入。
  stopFrame = props.registerFrame((progress, clock) => {
    if (renderer) {
      renderer.draw(progress, clock, props.reducedMotion);
      // 首帧真正画完之后再切换，避免空白 canvas 盖住兜底图闪一帧。
      if (!ready.value) ready.value = true;
      return;
    }
    scene.value?.style.setProperty('--immersion', String(getOceanTransition(progress).immersion));
  });

  try {
    const loaded = await Promise.all([loadImage(surfaceUrl), loadImage(underwaterUrl)]);
    if (disposed || !canvas.value || !bubbles.value) return;
    renderer = createOceanRenderer(canvas.value, bubbles.value, loaded as [HTMLImageElement, HTMLImageElement]);
    renderer.resize();
    props.requestFrame();
  } catch (error) {
    if (!disposed) showFailure(error);
  }
});
onUnmounted(() => {
  disposed = true;
  stopFrame?.();
  resizeObserver.disconnect();
  canvas.value?.removeEventListener('webglcontextlost', onContextLost);
  images.forEach(image => { image.onload = null; image.onerror = null; });
  renderer?.dispose();
});
</script>

<template>
  <!-- 完全进入文章区后隐藏：sticky 的包含块覆盖整个页面，否则读文章时全屏合成层一直存在。 -->
  <div ref="scene" class="ocean-scene" :class="{ settled: phase === 'settled' }">
    <!-- 仅在 WebGL 不可用或尚未画出首帧时作为兜底。之后 canvas 不透明，保留它们只会白白参与合成。 -->
    <template v-if="!ready">
      <img class="ocean-still" :src="surfaceUrl" alt="" fetchpriority="high" aria-hidden="true" />
      <img class="ocean-still ocean-still-deep" :src="underwaterUrl" alt="" aria-hidden="true" />
    </template>
    <canvas ref="canvas" :class="{ ready }" aria-hidden="true" />
    <canvas ref="bubbles" :class="{ ready }" aria-hidden="true" />
    <span v-if="errorMessage" class="ocean-error" role="status">{{ errorMessage }}</span>
  </div>
</template>

<style scoped>
.ocean-scene { --immersion: 0; position: sticky; top: 0; height: 100svh; margin-bottom: -100svh; overflow: hidden; pointer-events: none; }
.ocean-scene.settled { visibility: hidden; }
.ocean-still, canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ocean-still-deep { opacity: var(--immersion); }
canvas { opacity: 0; }
canvas.ready { opacity: 1; }
.ocean-error { position: absolute; bottom: 80px; left: 7%; right: 7%; color: #fff; font-size: 12px; padding: 10px 16px; background: #163b4c; border-radius: 8px; }
</style>
