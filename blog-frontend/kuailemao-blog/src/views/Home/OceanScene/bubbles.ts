import { smoothRange, type OceanTransition } from './transition';

// 固定的粒子分布避免每帧随机闪烁；桌面 18 个、小屏 7 个是本次动效的密度设置。
const particles = Array.from({ length: 18 }, (_, index) => ({
  x: ((index * 0.618034 + 0.13) % 1) * 0.88 + 0.06,
  phase: (index * 0.381966) % 1,
  duration: 5.5 + (index % 5) * 0.8,
  radius: 2.5 + (index % 4) * 1.7,
}));

/**
 * 气泡精灵缓存。
 *
 * 改造前每帧都为每个粒子 createRadialGradient，18 个粒子 60fps 就是每秒一千多个
 * 渐变对象的分配与回收，是这条绘制路径上唯一的持续堆压力。半径只有四种取值，
 * 预渲染一次后逐帧只做 drawImage 即可。
 */
const sprites = new Map<string, HTMLCanvasElement>();

/**
 * 精灵按设备像素绘制，缓存键带上倍率，分辨率变化时自然生成新的一份。
 *
 * 只按粒子的基准半径缓存（四种取值），生命周期内的涨缩交给 drawImage 的目标尺寸，
 * 否则连续变化的半径会让缓存无限增长。
 */
function getSprite(radius: number, scale: number) {
  const key = `${radius.toFixed(2)}@${scale.toFixed(2)}`;
  const cached = sprites.get(key);
  if (cached) return cached;

  const device = radius * scale;
  // 纵向被拉伸 1.12 倍，再留出描边与外缘渐变的余量，避免精灵被自身边界裁掉。
  const half = Math.ceil(device * 1.12 + 2);
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = half * 2;
  const context = sprite.getContext('2d');
  if (!context) return sprite;

  context.translate(half, half);
  context.scale(1, 1.12);
  const shell = context.createRadialGradient(-device * 0.2, -device * 0.25, 0, 0, 0, device);
  shell.addColorStop(0, 'rgba(165, 219, 235, 0.02)');
  shell.addColorStop(0.72, 'rgba(165, 219, 235, 0.04)');
  shell.addColorStop(0.9, 'rgba(201, 239, 248, 0.45)');
  shell.addColorStop(1, 'rgba(142, 201, 225, 0)');
  context.fillStyle = shell;
  context.beginPath();
  context.arc(0, 0, device, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(226, 250, 255, 0.72)';
  context.lineWidth = 0.7 * scale;
  context.beginPath();
  context.arc(0, 0, device * 0.8, Math.PI * 1.1, Math.PI * 1.65);
  context.stroke();

  sprites.set(key, sprite);
  return sprite;
}

/** 与海景共用绘制帧；气泡在水线下方出现、向上飘动，在阅读阶段完全消失。 */
export function drawBubbles(
  context: CanvasRenderingContext2D,
  transition: OceanTransition,
  time: number,
  compact: boolean,
  reducedMotion: boolean,
  scale: number,
) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  if (reducedMotion || transition.bubbles === 0) return;
  const count = compact ? 7 : particles.length;
  for (let index = 0; index < count; index++) {
    const particle = particles[index];
    const life = (time / particle.duration + particle.phase) % 1;
    const y = 1.1 - life * 1.25;
    // 使用水线最高可能位置的安全间距，仅屏蔽尚未入水的像素，不在天空生成气泡。
    const underwater = smoothRange(transition.waterline + 0.12, transition.waterline + 0.22, y);
    const fade = smoothRange(0, 0.12, life) * (1 - smoothRange(0.78, 1, life));
    const opacity = transition.bubbles * underwater * fade * 0.48;
    if (opacity === 0) continue;
    const sprite = getSprite(particle.radius * (compact ? 0.8 : 1), scale);
    // 生命周期内气泡略微涨大；横向摆动幅度以 CSS 像素给出，需换算到设备像素。
    const grow = 0.8 + life * 0.35;
    const spriteWidth = sprite.width * grow;
    const spriteHeight = sprite.height * grow;
    const x = particle.x * width + Math.sin(time * 0.7 + index * 2) * (compact ? 6 : 12) * scale;
    context.globalAlpha = opacity;
    context.drawImage(sprite, x - spriteWidth / 2, y * height - spriteHeight / 2, spriteWidth, spriteHeight);
  }
  context.globalAlpha = 1;
}
