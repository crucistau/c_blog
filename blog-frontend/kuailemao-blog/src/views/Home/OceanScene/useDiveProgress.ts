import { onMounted, onUnmounted, ref, shallowRef, type Ref } from 'vue';
import { COPY_FADE_END, SCENE_SETTLED } from './transition';

/** 粗粒度阶段。全程只变化两三次，用于 inert、合成层释放这类开关，不参与逐帧更新。 */
export type DivePhase = 'surface' | 'diving' | 'settled';

/** 每帧回调。progress 为下潜进度 [0,1]，clock 为动画秒数（减少动态效果时恒为 0）。 */
export type DiveFrame = (progress: number, clock: number) => void;

/**
 * 跟随时间常数（秒）。约 184ms 跟到目标差值的 90%。
 * 只用来吸收滚轮的离散步进，不接管页面滚动，也不改变任何滚动距离。
 */
const FOLLOW_TIME = 0.08;

/**
 * 下潜进度的唯一驱动源。
 *
 * 改造前场景与文案各有一个 requestAnimationFrame 循环，靠 props + watch 耦合，
 * 帧内回调注册顺序不确定，canvas 与 DOM 文字会错开一帧并随机抖动。
 * 这里收敛为单一循环：所有 registerFrame 回调在同一 tick 内按注册顺序同步执行。
 */
export function useDiveProgress(journey: Ref<HTMLElement | undefined>) {
  const phase = shallowRef<DivePhase>('surface');
  const reducedMotion = ref(false);
  const frames = new Set<DiveFrame>();

  let raf = 0;
  let clock = 0;
  let lastTime = 0;
  let progress = 0;
  let target = 0;
  /** 粘滞行程（CSS 像素）。只在尺寸变化时测量，滚动帧不再读 offsetHeight。 */
  let travel = 0;
  /** 画布内容可能已被清空或从未画过，下一帧必须执行绘制回调。 */
  let dirty = true;
  let motionQuery: MediaQueryList | undefined;
  let resizeObserver: ResizeObserver | undefined;

  // 尺寸测量会触发强制同步布局，因此与逐帧读取分开：这里只在 resize/ResizeObserver 时跑。
  function measureSize() {
    const element = journey.value;
    if (!element) return;
    // 使用同为 svh 的首屏实测高度，避免手机地址栏收起时 innerHeight 改变进度分母。
    const viewport = element.firstElementChild as HTMLElement | null;
    travel = element.offsetHeight - (viewport?.offsetHeight ?? 0);
  }

  // 逐帧只读一次 getBoundingClientRect，且发生在 rAF 回调内，由浏览器批处理。
  function readTarget() {
    const element = journey.value;
    if (!element) return;
    const top = element.getBoundingClientRect().top;
    target = travel > 0 ? Math.min(1, Math.max(0, -top / travel)) : Number(top < 0);
  }

  function updatePhase() {
    const next: DivePhase =
      progress >= SCENE_SETTLED ? 'settled' : progress >= COPY_FADE_END ? 'diving' : 'surface';
    if (phase.value !== next) phase.value = next;
  }

  // 阅读阶段停止持续绘制，回到首屏时继续；减少动态效果时不做持续动画。
  function needsLoop() {
    return progress !== target || (!reducedMotion.value && progress < 1);
  }

  function tick(now: number) {
    raf = 0;
    if (document.hidden) return;
    const elapsed = lastTime ? (now - lastTime) / 1000 : 0;
    lastTime = now;
    if (!reducedMotion.value) clock += elapsed;

    readTarget();
    const before = progress;
    if (progress !== target) {
      if (reducedMotion.value) {
        progress = target;
      } else {
        // 与帧率无关的指数跟随。
        progress += (target - progress) * (1 - Math.exp(-elapsed / FOLLOW_TIME));
        // 误差小于十分之一 CSS 像素时收敛，避免阅读阶段保留无意义的更新循环。
        if (Math.abs(target - progress) * travel <= 0.1) progress = target;
      }
    }

    // 只在画面真的会变化时执行绘制回调：进度在动、水线动画仍在进行，或画布被
    // resize 清空过。阅读阶段的滚动事件只读一次位置，不再触发整帧 WebGL 绘制。
    const animating = !reducedMotion.value && progress < 1;
    if (dirty || progress !== before || animating) {
      dirty = false;
      updatePhase();
      for (const frame of frames) frame(progress, clock);
    }

    if (needsLoop()) raf = requestAnimationFrame(tick);
    else lastTime = 0;
  }

  /** 请求至少绘制一帧。已在循环中时是空操作。 */
  function requestFrame() {
    if (!raf && !document.hidden) {
      lastTime = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  /** 注册每帧回调，返回注销函数。注册后会立即安排一帧，保证首次绘制。 */
  function registerFrame(frame: DiveFrame) {
    frames.add(frame);
    requestFrame();
    return () => frames.delete(frame);
  }

  function stopLoop() {
    cancelAnimationFrame(raf);
    raf = 0;
    lastTime = 0;
  }

  function onScroll() {
    requestFrame();
  }

  function onResize() {
    measureSize();
    // resize 会清空画布内容（包括 OceanScene 内部对 backing store 的重分配），
    // 即使进度没变也必须重画一帧。
    dirty = true;
    requestFrame();
  }

  function onVisibilityChange() {
    stopLoop();
    if (!document.hidden) onResize();
  }

  function onMotionChange() {
    reducedMotion.value = motionQuery?.matches ?? false;
    onResize();
  }

  onMounted(() => {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion.value = motionQuery.matches;
    motionQuery.addEventListener('change', onMotionChange);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    // 手机地址栏收起、横竖屏切换都会改变 svh，ResizeObserver 比 resize 事件更可靠。
    if (journey.value) {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(journey.value);
    }
    measureSize();
    readTarget();
    progress = target;
    updatePhase();
    requestFrame();
    document.addEventListener('visibilitychange', onVisibilityChange);
  });

  onUnmounted(() => {
    stopLoop();
    frames.clear();
    resizeObserver?.disconnect();
    motionQuery?.removeEventListener('change', onMotionChange);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  return { phase, reducedMotion, registerFrame, requestFrame };
}
