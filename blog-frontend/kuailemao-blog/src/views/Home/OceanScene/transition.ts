/** 将同一滚动进度映射为相互重叠的下潜阶段，供画面、气泡和文字共同使用。 */
export function smoothRange(start: number, end: number, value: number) {
  const amount = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return amount * amount * (3 - 2 * amount);
}

export function getOceanTransition(progress: number) {
  const immersion = smoothRange(0.28, 0.76, progress);
  return {
    approach: smoothRange(0, 0.4, progress),
    immersion,
    waterline: 1.14 - 1.36 * immersion,
    depth: smoothRange(0.62, 1, progress),
    // 水膜经过视线后仍保留一小段适应时间，最终清晰度恢复，不把文章一起模糊。
    defocus: smoothRange(0.38, 0.62, progress) * (1 - smoothRange(0.67, 0.92, progress)),
    bubbles: smoothRange(0.44, 0.62, progress) * (1 - smoothRange(0.84, 1, progress)),
    vignette: smoothRange(0.4, 0.84, progress) * 0.32,
    titleOpacity: 1 - smoothRange(0.16, 0.42, progress),
    depthOpacity: smoothRange(0.88, 1, progress),
    surfaceCaptionOpacity: 1 - smoothRange(0.28, 0.44, progress),
    underwaterCaptionOpacity: smoothRange(0.8, 0.94, progress),
  };
}

export type OceanTransition = ReturnType<typeof getOceanTransition>;
