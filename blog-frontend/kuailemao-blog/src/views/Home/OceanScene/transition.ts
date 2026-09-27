/** 将同一滚动进度映射为相互重叠的下潜阶段，供画面、气泡和文字共同使用。 */
export function smoothRange(start: number, end: number, value: number) {
  const amount = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return amount * amount * (3 - 2 * amount);
}

// —— 下潜节奏参数。中段观感全部由这几个数决定，调参只改这里。——

/** 水膜穿过画面的进度区间。占比越大，水线走得越慢。 */
const CROSSING_START = 0.04;
const CROSSING_END = 0.84;
/**
 * 两端加减速占穿越区间的比例；0 为纯线性，0.5 退化为类 smoothstep。
 * 取 0.08 是为了让两段加减速恰好发生在水线仍处屏幕外的余量里，
 * 于是整个可见的穿越过程都落在恒速段内。
 */
const CROSSING_EASE = 0.08;
/** 水线起止位置（1 为屏幕底、0 为屏幕顶）。屏外余量只够水膜完全进出，不浪费行程。 */
const WATERLINE_FROM = 1.08;
const WATERLINE_TO = -0.1;

/** 首屏文案完全淡出的进度。之后主标题与按钮不可见，需要同步移出可聚焦序列。 */
export const COPY_FADE_END = 0.3;
/** 海景完全交给文章区背景的进度。之后可以停帧并释放全屏合成层。 */
export const SCENE_SETTLED = 0.999;

/**
 * 梯形速度曲线：两端各占 ease 比例做加减速，中间恒速。
 *
 * smoothstep 的导数是 6t(1-t)，两端为 0、中间峰值 1.5，用它驱动水线会让水线在
 * 中段以 30 倍于两端的速度掠过，匀速滚动时观感是「卡一下、甩过去、再卡一下」。
 * 这条曲线在 [ease, 1-ease] 区间内导数恒为 1/(1-ease)，滚动匀速则水线匀速。
 */
export function plateau(value: number, ease = CROSSING_EASE) {
  const t = Math.min(1, Math.max(0, value));
  const speed = 1 / (1 - ease);
  if (t < ease) return (speed * t * t) / (2 * ease);
  if (t > 1 - ease) {
    const tail = 1 - t;
    return 1 - (speed * tail * tail) / (2 * ease);
  }
  return speed * (t - ease / 2);
}

function span(start: number, end: number, value: number) {
  return Math.min(1, Math.max(0, (value - start) / (end - start)));
}

export function getOceanTransition(progress: number) {
  const immersion = plateau(span(CROSSING_START, CROSSING_END, progress));
  // 最后一段把海景交给文章区：画面本身不再变化，只整体淡入深蓝，避免出现硬冻结。
  const fade = smoothRange(0.9, 1, progress);
  return {
    approach: smoothRange(0, 0.18, progress),
    immersion,
    waterline: WATERLINE_FROM + (WATERLINE_TO - WATERLINE_FROM) * immersion,
    depth: smoothRange(0.62, 0.94, progress),
    // 水膜经过视线后仍保留一小段适应时间，最终清晰度恢复，不把文章一起模糊。
    defocus: smoothRange(0.34, 0.6, progress) * (1 - smoothRange(0.66, 0.88, progress)),
    // 气泡覆盖到最深处：原来在 0.84 就散尽，深潜段整屏没有任何运动，画面是死的。
    bubbles: smoothRange(0.26, 0.5, progress) * (1 - smoothRange(0.94, 1, progress)),
    vignette: smoothRange(0.44, 0.9, progress) * 0.32,
    fade,
    copyOut: smoothRange(0.04, COPY_FADE_END, progress),
    depthOpacity: smoothRange(0.72, 0.86, progress) * (1 - smoothRange(0.93, 1, progress)),
    surfaceCaptionOpacity: 1 - smoothRange(0.18, 0.36, progress),
    underwaterCaptionOpacity: smoothRange(0.62, 0.8, progress) * (1 - fade),
  };
}

export type OceanTransition = ReturnType<typeof getOceanTransition>;
