<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue';
import Main from '@/views/Home/Main/index.vue';
import OceanScene from './OceanScene/index.vue';
import { getOceanTransition } from './OceanScene/transition';
import { useDiveProgress } from './OceanScene/useDiveProgress';
import useWebsiteStore from '@/store/modules/website';

const website = useWebsiteStore();
const journey = ref<HTMLElement>();
const reading = ref<HTMLElement>();

// 整页只有这一个 requestAnimationFrame 循环，海景与文案在同一帧内更新。
const { phase, reducedMotion, registerFrame, requestFrame } = useDiveProgress(journey);

// 首屏文案完全淡出后移出可聚焦序列。phase 是粗粒度状态，全程只变化两三次。
const copyHidden = computed(() => !reducedMotion.value && phase.value !== 'surface');

onMounted(() => {
  // 逐帧只往一个元素写四个自定义属性，不触发组件 patch，也不重算 computed。
  // 改造前这里是「computed 重算 + 五处内联样式 diff + 子组件 props 更新」，每帧一次。
  registerFrame(progress => {
    const element = journey.value;
    if (!element) return;
    const transition = getOceanTransition(progress);
    element.style.setProperty('--copy-out', String(reducedMotion.value ? 0 : transition.copyOut));
    element.style.setProperty('--depth-in', String(transition.depthOpacity));
    element.style.setProperty('--caption-surface', String(transition.surfaceCaptionOpacity));
    element.style.setProperty('--caption-deep', String(transition.underwaterCaptionOpacity));
  });
});

function dive() {
  reading.value?.scrollIntoView({ behavior: reducedMotion.value ? 'instant' : 'smooth', block: 'start' });
}
function focusReading() { reading.value?.focus({ preventScroll: true }); }
</script>

<template>
  <div class="ocean-home">
    <OceanScene
      :phase="phase"
      :reduced-motion="reducedMotion"
      :register-frame="registerFrame"
      :request-frame="requestFrame"
    />
    <section ref="journey" class="ocean-journey" aria-label="海洋首页">
      <div class="ocean-viewport">
        <div class="ocean-copy" :inert="copyHidden || undefined">
          <p class="ocean-eyebrow"><template v-if="website.webInfo?.websiteName">{{ website.webInfo.websiteName }} · </template>在这里，让时间慢一点</p>
          <h1>向海而行，<br>向内探索。</h1>
          <p class="ocean-description">记录思考，也收藏生活。<br>每一次深入，都遇见新的可能。</p>
          <div class="ocean-actions">
            <button type="button" class="dive-button" @click="dive">潜入阅读 <ArrowRight aria-hidden="true" /></button>
            <a href="#ocean-articles" @click="focusReading">直接阅读文章</a>
          </div>
        </div>
        <div class="ocean-depth" aria-hidden="true">
          <span>喧嚣渐远，思绪渐深。</span>
          <p>让好奇心，带你继续向下。</p>
        </div>
        <div class="ocean-caption" aria-hidden="true">
          <span class="ocean-caption-phases">
            <span class="caption-surface">海面之上 · 与世界相遇</span>
            <span class="caption-deep">海面之下 · 与自己对话</span>
          </span>
          <span class="scroll-hint">向下滚动，探索更多 <ArrowDown /></span>
        </div>
      </div>
    </section>
    <section id="ocean-articles" ref="reading" class="ocean-reading" tabindex="-1" aria-labelledby="ocean-reading-title">
      <header v-slide-in class="reading-heading">
        <p>文字，是思绪留下的涟漪</p>
        <h2 id="ocean-reading-title">潜入文字的海洋</h2>
        <span>关于技术、生活，以及一路上的发现。</span>
      </header>
      <Main />
    </section>
  </div>
</template>

<style scoped lang="scss">
/* 与着色器最后淡入的颜色、文章区渐变终点保持一致，海景隐藏时不出现背景跳色。 */
.ocean-home { position: relative; isolation: isolate; background: #041b28; color: #092e40; }
.ocean-journey {
  height: 260svh; position: relative;
  --copy-out: 0; --depth-in: 0; --caption-surface: 1; --caption-deep: 0;
}
.ocean-viewport { position: sticky; top: 0; height: 100svh; overflow: hidden; }
/* 下潜阶段的透明度与位移全部由上面四个自定义属性驱动，逐帧不经过 Vue。 */
.ocean-copy {
  position: absolute; top: 22%; left: max(7vw, calc((100vw - 1400px) / 2)); right: 6vw; max-width: 720px;
  opacity: calc(1 - var(--copy-out)); transform: translateY(calc(var(--copy-out) * -70px));
  will-change: opacity, transform;
}
.ocean-eyebrow { font-size: 12px; letter-spacing: .24em; line-height: 1.7; margin-bottom: 24px; }
h1 { font-family: 'Noto Serif SC', 'Songti SC', 'SimSun', serif; font-size: clamp(44px, 5.6vw, 88px); font-weight: 400; line-height: 1.2; letter-spacing: -.04em; }
.ocean-description { font-size: clamp(14px, 1.15vw, 18px); line-height: 1.9; margin-top: 24px; }
.ocean-actions { display: flex; align-items: center; gap: 28px; margin-top: 30px; font-size: 14px; }
.dive-button { display: inline-flex; align-items: center; gap: 28px; padding: 15px 25px; border-radius: 30px; background: #0a3043; color: #fff; border: 1px solid #0a3043; cursor: pointer; transition: background .2s, transform .2s; }
.dive-button:hover { background: #164b60; transform: translateY(-2px); }
.dive-button svg, .scroll-hint svg { width: 18px; height: 18px; }
.ocean-actions a { text-underline-offset: 6px; text-decoration: underline; }
.ocean-actions :focus-visible { outline: 2px solid #123f53; outline-offset: 6px; }
.ocean-depth {
  position: absolute; top: 56%; left: 7%; right: 7%; text-align: center; color: #effaff; pointer-events: none;
  opacity: var(--depth-in); transform: translateY(calc((1 - var(--depth-in)) * 24px));
  will-change: opacity, transform;
}
.ocean-depth span { font-family: 'Songti SC', 'SimSun', serif; font-size: clamp(24px, 3vw, 42px); letter-spacing: .12em; }
.ocean-depth p { margin-top: 20px; font-size: 14px; letter-spacing: .2em; color: #c0dce7; }
.ocean-caption { position: absolute; bottom: 42px; left: 7%; right: 7%; display: flex; justify-content: space-between; gap: 24px; color: #e3f3f9; font-size: 11px; letter-spacing: .14em; }
.scroll-hint { display: flex; gap: 15px; align-items: center; }
.ocean-caption-phases { display: grid; }
.ocean-caption-phases > span { grid-area: 1 / 1; }
.caption-surface { opacity: var(--caption-surface); }
.caption-deep { opacity: var(--caption-deep); }
.ocean-reading {
  position: relative; padding: 80px 0 64px;
  background: linear-gradient(180deg, rgba(4, 27, 40, 0), rgba(4, 27, 40, .86) 26svh, #041b28 64svh);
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
  .ocean-reading { padding: 48px 16px; }
  .reading-heading { width: 100%; margin-bottom: 32px; }
}
@media (max-width: 540px) {
  .ocean-journey { height: 240svh; }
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
  .ocean-copy { will-change: auto; }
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
