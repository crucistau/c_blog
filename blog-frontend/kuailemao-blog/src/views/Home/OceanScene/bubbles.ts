import { smoothRange, type OceanTransition } from './transition';

// 固定的粒子分布避免每帧随机闪烁；桌面 18 个、小屏 7 个是本次动效的密度设置。
const particles = Array.from({ length: 18 }, (_, index) => ({
  x: ((index * 0.618034 + 0.13) % 1) * 0.88 + 0.06,
  phase: (index * 0.381966) % 1,
  duration: 5.5 + (index % 5) * 0.8,
  radius: 2.5 + (index % 4) * 1.7,
}));

/** 与海景共用绘制帧；气泡在水线下方出现、向上飘动，在阅读阶段完全消失。 */
export function drawBubbles(context: CanvasRenderingContext2D, transition: OceanTransition, time: number, compact: boolean, reducedMotion: boolean) {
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
    const x = particle.x * width + Math.sin(time * 0.7 + index * 2) * (compact ? 6 : 12);
    const radius = particle.radius * (compact ? 0.8 : 1) * (0.8 + life * 0.35);
    context.save();
    context.globalAlpha = opacity;
    context.translate(x, y * height);
    context.scale(1, 1.12);
    const shell = context.createRadialGradient(-radius * 0.2, -radius * 0.25, 0, 0, 0, radius);
    shell.addColorStop(0, 'rgba(165, 219, 235, 0.02)');
    shell.addColorStop(0.72, 'rgba(165, 219, 235, 0.04)');
    shell.addColorStop(0.9, 'rgba(201, 239, 248, 0.45)');
    shell.addColorStop(1, 'rgba(142, 201, 225, 0)');
    context.fillStyle = shell;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(226, 250, 255, 0.72)';
    context.lineWidth = 0.7;
    context.beginPath();
    context.arc(0, 0, radius * 0.8, Math.PI * 1.1, Math.PI * 1.65);
    context.stroke();
    context.restore();
  }
}
