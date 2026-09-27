<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue';
import Main from '@/views/Home/Main/index.vue';
import OceanScene from './OceanScene/index.vue';
import useWebsiteStore from '@/store/modules/website';

const website = useWebsiteStore();
const journey = ref<HTMLElement>();
const reading = ref<HTMLElement>();
const progress = ref(0);
const reducedMotion = ref(false);
function fadeBetween(start: number, end: number) {
  const amount = Math.min(1, Math.max(0, (progress.value - start) / (end - start)));
  return amount * amount * (3 - 2 * amount);
}
const titleOpacity = computed(() => reducedMotion.value ? 1 : 1 - fadeBetween(0.12, 0.4));
const depthOpacity = computed(() => fadeBetween(0.78, 0.98));
const surfaceCaptionOpacity = computed(() => 1 - fadeBetween(0.25, 0.42));
const underwaterCaptionOpacity = computed(() => fadeBetween(0.72, 0.88));
let frame = 0;
let progressFrame = 0;
let targetProgress = 0;
let scrollDistance = 0;
let previousTime = 0;
let motionQuery: MediaQueryList;

// 120ms 跟随时间是入水动效参数，不修改页面滚动；文字和海景共用同一进度。
function animateProgress(now: number) {
  progressFrame = 0;
  const elapsed = (now - previousTime) / 1000;
  previousTime = now;
  progress.value += (targetProgress - progress.value) * (1 - Math.exp(-elapsed / 0.12));
  // 误差小于十分之一 CSS 像素时收敛，避免读文章期间保留无意义的更新循环。
  if (Math.abs(targetProgress - progress.value) * scrollDistance > 0.1) {
    progressFrame = requestAnimationFrame(animateProgress);
  } else {
    progress.value = targetProgress;
  }
}
// 按首屏容器的实际高度计算下潜进度，兼容窗口缩放和移动端横竖屏切换。
function measureProgress(immediate = false) {
  if (!journey.value) return;
  const rect = journey.value.getBoundingClientRect();
  scrollDistance = journey.value.offsetHeight - window.innerHeight;
  targetProgress = scrollDistance > 0 ? Math.min(1, Math.max(0, -rect.top / scrollDistance)) : Number(rect.top < 0);
  if (immediate || reducedMotion.value) {
    cancelAnimationFrame(progressFrame);
    progressFrame = 0;
    progress.value = targetProgress;
  } else if (!progressFrame && progress.value !== targetProgress && !document.hidden) {
    previousTime = performance.now();
    progressFrame = requestAnimationFrame(animateProgress);
  }
}
function scheduleMeasure() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; measureProgress(); });
}
function onVisibilityChange() {
  cancelAnimationFrame(frame);
  cancelAnimationFrame(progressFrame);
  frame = progressFrame = 0;
  if (!document.hidden) measureProgress(true);
}
function updateMotionPreference() {
  reducedMotion.value = motionQuery.matches;
  scheduleMeasure();
}
function dive() {
  reading.value?.scrollIntoView({ behavior: reducedMotion.value ? 'instant' : 'smooth', block: 'start' });
}
function focusReading() { reading.value?.focus({ preventScroll: true }); }

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  updateMotionPreference();
  motionQuery.addEventListener('change', updateMotionPreference);
  window.addEventListener('scroll', scheduleMeasure, { passive: true });
  window.addEventListener('resize', scheduleMeasure);
  document.addEventListener('visibilitychange', onVisibilityChange);
  measureProgress(true);
});
onUnmounted(() => {
  cancelAnimationFrame(frame);
  cancelAnimationFrame(progressFrame);
  motionQuery.removeEventListener('change', updateMotionPreference);
  window.removeEventListener('scroll', scheduleMeasure);
  window.removeEventListener('resize', scheduleMeasure);
  document.removeEventListener('visibilitychange', onVisibilityChange);
});
</script>

<template>
  <div class="ocean-home">
    <OceanScene :progress="progress" :reduced-motion="reducedMotion" />
    <section ref="journey" class="ocean-journey" aria-label="海洋首页">
      <div class="ocean-viewport">
        <div class="ocean-copy" :style="{ opacity: titleOpacity, transform: reducedMotion ? undefined : `translateY(${-32 * (1 - titleOpacity)}px)` }" :inert="titleOpacity === 0 || undefined">
          <p class="ocean-eyebrow"><template v-if="website.webInfo?.websiteName">{{ website.webInfo.websiteName }} · </template>在这里，让时间慢一点</p>
          <h1>向海而行，<br>向内探索。</h1>
          <p class="ocean-description">记录思考，也收藏生活。<br>每一次深入，都遇见新的可能。</p>
          <div class="ocean-actions">
            <button type="button" class="dive-button" @click="dive">潜入阅读 <ArrowRight aria-hidden="true" /></button>
            <a href="#ocean-articles" @click="focusReading">直接阅读文章</a>
          </div>
        </div>
        <div class="ocean-depth" :style="{ opacity: depthOpacity }" aria-hidden="true">
          <span>喧嚣渐远，思绪渐深。</span>
          <p>让好奇心，带你继续向下。</p>
        </div>
        <div class="ocean-caption" aria-hidden="true">
          <span class="ocean-caption-phases">
            <span :style="{ opacity: surfaceCaptionOpacity }">海面之上 · 与世界相遇</span>
            <span :style="{ opacity: underwaterCaptionOpacity }">海面之下 · 与自己对话</span>
          </span>
          <span class="scroll-hint">向下滚动，探索更多 <ArrowDown /></span>
        </div>
      </div>
    </section>
    <section id="ocean-articles" ref="reading" class="ocean-reading" tabindex="-1" aria-labelledby="ocean-reading-title">
      <header class="reading-heading">
        <p>文字，是思绪留下的涟漪</p>
        <h2 id="ocean-reading-title">潜入文字的海洋</h2>
        <span>关于技术、生活，以及一路上的发现。</span>
      </header>
      <Main />
    </section>
  </div>
</template>

<style scoped lang="scss">
.ocean-home { position: relative; isolation: isolate; background: #062433; color: #092e40; }
.ocean-journey { height: 240svh; position: relative; }
.ocean-viewport { position: sticky; top: 0; height: 100svh; overflow: hidden; }
.ocean-copy { position: absolute; top: 22%; left: max(7vw, calc((100vw - 1400px) / 2)); right: 6vw; max-width: 720px; will-change: opacity; }
.ocean-eyebrow { font-size: 12px; letter-spacing: .24em; line-height: 1.7; margin-bottom: 24px; }
h1 { font-family: 'Noto Serif SC', 'Songti SC', 'SimSun', serif; font-size: clamp(44px, 5.6vw, 88px); font-weight: 400; line-height: 1.2; letter-spacing: -.04em; }
.ocean-description { font-size: clamp(14px, 1.15vw, 18px); line-height: 1.9; margin-top: 24px; }
.ocean-actions { display: flex; align-items: center; gap: 28px; margin-top: 30px; font-size: 14px; }
.dive-button { display: inline-flex; align-items: center; gap: 28px; padding: 15px 25px; border-radius: 30px; background: #0a3043; color: #fff; border: 1px solid #0a3043; cursor: pointer; transition: background .2s, transform .2s; }
.dive-button:hover { background: #164b60; transform: translateY(-2px); }
.dive-button svg, .scroll-hint svg { width: 18px; height: 18px; }
.ocean-actions a { text-underline-offset: 6px; text-decoration: underline; }
.ocean-actions :focus-visible { outline: 2px solid #123f53; outline-offset: 6px; }
.ocean-depth { position: absolute; top: 56%; left: 7%; right: 7%; text-align: center; color: #effaff; pointer-events: none; }
.ocean-depth span { font-family: 'Songti SC', 'SimSun', serif; font-size: clamp(24px, 3vw, 42px); letter-spacing: .12em; }
.ocean-depth p { margin-top: 20px; font-size: 14px; letter-spacing: .2em; color: #c0dce7; }
.ocean-caption { position: absolute; bottom: 42px; left: 7%; right: 7%; display: flex; justify-content: space-between; gap: 24px; color: #e3f3f9; font-size: 11px; letter-spacing: .14em; }
.scroll-hint { display: flex; gap: 15px; align-items: center; }
.ocean-caption-phases { display: grid; }
.ocean-caption-phases > span { grid-area: 1 / 1; }
.ocean-reading {
  position: relative; padding: 80px 0 64px; background: rgba(4, 27, 40, .95);
  border-top: 1px solid rgba(179, 221, 239, .18); border-radius: 36px 36px 0 0;
  color: #e4f2f7; scroll-margin-top: 64px;
  --el-bg-color: #102f40; --el-bg-color-overlay: #163c50;
  --el-text-color-primary: #e4f2f7; --el-text-color-regular: #c7dce5; --el-text-color-secondary: #b2cad5;
  --el-border-color: #2a4b5c; --el-border-color-lighter: #264759;
  --el-fill-color: #204458; --el-fill-color-light: #1a3c50; --el-fill-color-lighter: #17384b; --el-fill-color-blank: #102f40;
  --themeColor: #dcebf2; --ocean-article-summary: #b6cdd7;
}
.ocean-reading:focus { outline: none; }
.reading-heading { width: 83%; max-width: 1400px; margin: 0 auto 52px; }
.reading-heading p { color: #a8cbd9; font-size: 12px; letter-spacing: .2em; margin-bottom: 18px; }
.reading-heading h2 { font-family: 'Songti SC', 'SimSun', serif; font-size: clamp(28px, 3vw, 44px); font-weight: 400; margin-bottom: 18px; }
.reading-heading > span { font-size: 14px; color: #aec6d2; }
.ocean-reading :deep(.content_container) { background: transparent; box-shadow: none; }
.ocean-reading :deep(.card) { background: var(--el-bg-color); border: 1px solid var(--el-border-color); box-shadow: none; }
.ocean-reading :deep(.tag-list-container .tag-item) { background: #1a4054; border-color: #36596b; }
.ocean-reading :deep(.tag-name) { text-shadow: none; }
.ocean-reading :deep(.card .content) { color: #b6cdd7; }
.ocean-reading :deep(.announcement) { border-color: #36576a; }
.ocean-reading :deep(.el-divider__text) { background: #082331; color: #dcebf2; }
.ocean-reading :deep(.anime-girl) { display: none; }
.ocean-reading :deep(.announcement-container) { margin-top: 24px; }
@media (max-width: 910px) {
  .ocean-copy { left: 7%; top: 21%; }
  .ocean-reading { padding: 48px 16px; border-radius: 24px 24px 0 0; }
  .reading-heading { width: 100%; margin-bottom: 32px; }
}
@media (max-width: 540px) {
  .ocean-journey { height: 220svh; }
  .ocean-copy { top: 20%; }
  .ocean-eyebrow { font-size: 10px; letter-spacing: .12em; margin-bottom: 18px; }
  .ocean-description { margin-top: 20px; }
  .ocean-actions { gap: 18px; font-size: 12px; flex-wrap: wrap; }
  .dive-button { padding: 13px 21px; gap: 14px; }
  .ocean-caption { bottom: 28px; font-size: 10px; justify-content: flex-end; }
  .ocean-caption > span:first-child { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ocean-journey { height: 100svh; }
  .ocean-viewport { position: relative; }
  .ocean-depth { display: none; }
  .dive-button { transition: none; }
}
@media (max-height: 600px) and (min-width: 540px) {
  .ocean-copy { top: 20%; }
  h1 { font-size: 42px; line-height: 1.12; }
  .ocean-eyebrow { margin-bottom: 10px; }
  .ocean-description { margin-top: 12px; font-size: 13px; }
  .ocean-actions { margin-top: 16px; }
  .dive-button { padding: 10px 20px; }
  .ocean-caption { bottom: 20px; }
}
</style>
