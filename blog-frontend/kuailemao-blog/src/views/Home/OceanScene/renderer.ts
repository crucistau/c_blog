import { getOceanTransition } from './transition';
import { drawBubbles } from './bubbles';

/**
 * 渲染缓冲相对 CSS 像素的上限倍率。掉帧时这是第一个应该往下调的旋钮
 * （桌面 1.5 → 1.25 → 1），它与画面观感的关系最直接。
 */
const DESKTOP_PIXEL_RATIO = 1.5;
const COMPACT_PIXEL_RATIO = 1.25;

const vertexSource = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
  gl_Position = vec4(position, 0., 1.);
}`;

// 复用真实海洋纹理：靠近海面、弯月水膜穿过镜头、入水后视线重新清晰。
const fragmentSource = `
precision mediump float;
varying vec2 uv;
uniform sampler2D surface;
uniform sampler2D underwater;
uniform vec2 resolution;
uniform vec2 surfaceSize;
uniform vec2 underwaterSize;
// immersion, depth, defocus, waterline（水线由 transition.ts 统一给出，着色器不再自行插值）
uniform vec4 phase;
// vignette, compact, fade, approach
uniform vec4 atmosphere;
uniform float time;

// 文章区背景色，海景在最后一段整体淡入它，避免被文章盖住时出现硬冻结。
const vec3 SETTLED = vec3(.0157, .1059, .1569);

vec2 cover(vec2 p, vec2 size) {
  float screenRatio = resolution.x / resolution.y;
  float imageRatio = size.x / size.y;
  vec2 scale = vec2(min(screenRatio / imageRatio, 1.), min(imageRatio / screenRatio, 1.));
  return (p - .5) * scale + .5;
}
void main() {
  float t = time;
  float immersion = phase.x;
  float depth = phase.y;
  float defocus = phase.z;
  float baseLine = phase.w;
  float vignette = atmosphere.x;
  float compact = atmosphere.y;
  float fade = atmosphere.z;
  float approach = atmosphere.w;
  float contact = sin(immersion * 3.141593);

  // 水膜两侧先接触镜头，中央略滞后；用宽缓的涌浪代替窄直线擦除。
  float wave = sin(uv.x * 7.5 + t * .65) * .022
             + sin(uv.x * 17. - t * .48) * .009
             + sin(uv.x * 31. + t * .8) * .003;
  float meniscus = (uv.x - .5) * (uv.x - .5) * .22 * contact;
  float waterline = baseLine + wave * (.45 + contact) - meniscus;
  float edge = uv.y - waterline;
  float filmWidth = .028 + contact * .048;
  float filmDistance = edge / filmWidth;
  float film = exp(-filmDistance * filmDistance);
  float submerged = smoothstep(-filmWidth * .65, filmWidth, edge);
  float under = max(edge, 0.);

  // 下潜前缓慢靠近浪面；图像和水膜一起折射，而非只改变遮罩位置。
  vec2 above = (uv - vec2(.78, .6)) / (1. + approach * .18) + vec2(.78, .6);
  above.y += approach * .045;
  float sea = smoothstep(.58, .78, above.y);
  above.x += sin(uv.y * 38. + t * .7) * .0025 * sea;
  above.y += sin(uv.x * 23. + uv.y * 19. - t * .8) * .0035 * sea;
  above += film * vec2(wave * .8, -.035 + sin(uv.x * 12. + t) * .012);
  vec2 surfaceUv = cover(above, surfaceSize);
  vec3 sky = texture2D(surface, surfaceUv).rgb;

  // 水下的顶面跟随水线抬升，保持边界两侧的空间关联，随后继续缓缓下潜。
  vec2 belowUv = (uv - .5) / (1.06 + depth * .1) + .5;
  float surfaceLift = .5 * (baseLine + sqrt(baseLine * baseLine + .0016));
  belowUv.y -= surfaceLift * .88;
  belowUv.y += depth * .09;
  belowUv.x += sin(uv.y * 13. + t * .5) * .004 + wave * film * .7;
  belowUv.y += sin(uv.x * 11. + t * .65) * .003 - film * .035;
  vec2 waterUv = cover(belowUv, underwaterSize);
  vec3 water = texture2D(underwater, waterUv).rgb;

  // 桌面从清晰到散焦再清晰；小屏按产品要求使用薄雾代替额外模糊采样。
  // 不对整页使用 CSS filter，标题和文章不会被一起模糊。
  if (compact < .5) {
    float blurStrength = max(film * .75, defocus);
    vec2 blur = vec2(4., 6.) / resolution * blurStrength;
    vec3 skyPlus = texture2D(surface, surfaceUv + blur).rgb;
    vec3 skyMinus = texture2D(surface, surfaceUv - blur).rgb;
    vec3 waterPlus = texture2D(underwater, waterUv + blur).rgb;
    vec3 waterMinus = texture2D(underwater, waterUv - blur).rgb;
    sky = mix(sky, (skyPlus + skyMinus) * .5, blurStrength * .7);
    water = mix(water, (waterPlus + waterMinus) * .5, blurStrength * .7);
    // 色散复用上面已取到的两个偏移样本：水膜处把 R/B 拉开，不增加任何纹理采样。
    sky.r = mix(sky.r, skyPlus.r, film * .5);
    sky.b = mix(sky.b, skyMinus.b, film * .5);
    water.r = mix(water.r, waterPlus.r, film * .5);
    water.b = mix(water.b, waterMinus.b, film * .5);
  }

  // 水膜透射部分海面颜色，消除原有黑色接缝；深度增加后暖光逐渐被蓝绿吸收。
  float transmission = exp(-under * 11.) * contact * .38;
  water = mix(water, sky * vec3(.65, .88, .93), transmission);

  // Snell 窗：水下向上看，整个天空被折射压进约 48.6 度的锥内，在水面下方形成一条亮带，
  // 锥外则是全内反射。这是两张素材之间唯一的几何关联，也是「真的进到水里」最强的线索。
  float snellSpan = mix(.34, .11, depth);
  float k = under / snellSpan;
  float snellMask = exp(-k * k * 2.2) * (1. - depth * .75);
  float mirrorY = waterline - pow(k, .55) * snellSpan * 1.9;
  vec3 snell = texture2D(surface, cover(vec2(above.x + wave * .35, mirrorY), surfaceSize)).rgb;
  water = mix(water, snell * vec3(.82, 1.02, 1.06) + .04, snellMask * .55);

  water *= mix(vec3(1.), vec3(.68, .86, .96), depth);
  water = mix(water, vec3(.025, .09, .17), depth * .16);
  water *= 1. + sin(uv.x * 11. + uv.y * 7. + t * .4) * .012;

  // 焦散：两层错频正弦取绝对值再锐化，模拟水面聚焦出的网状光斑。纯运算，不取纹理。
  // 没有它，深潜段就只是一张静止照片在慢慢变蓝。
  vec2 cp = vec2(uv.x * 6.5, uv.y * 4.2 - t * .16);
  float c1 = sin(cp.x + sin(cp.y * 1.7 + t * .5) * 1.3);
  float c2 = sin(cp.x * 1.43 - 2.1 + sin(cp.y * 2.3 - t * .37) * 1.1);
  float caustic = pow(max(0., 1. - abs(c1 + c2) * .5), 4.);
  water += vec3(.10, .17, .16) * caustic * (1. - smoothstep(0., .75, under)) * (1. - depth * .6);

  vec3 color = mix(sky, water, submerged);
  float haze = defocus * submerged * mix(.065, .16, compact);
  color = mix(color, vec3(.13, .34, .42), haze);
  // 暗角只在水下逐渐收拢，不覆盖 DOM，也不会在入水阈值突然开关。
  vec2 lens = (uv - vec2(.5, .46)) * vec2(1., .9);
  color *= 1. - smoothstep(.18, .68, length(lens)) * vignette * submerged;
  color = mix(color, SETTLED, fade);
  gl_FragColor = vec4(color, 1.);
}`;

export function createOceanRenderer(canvas: HTMLCanvasElement, bubbles: HTMLCanvasElement, images: [HTMLImageElement, HTMLImageElement]) {
  const bubbleContext = bubbles.getContext('2d');
  if (!bubbleContext) throw new Error('浏览器未提供气泡画布');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  // WebGL 是浏览器可选能力：不支持时由组件明确显示静态图和提示。
  if (!gl) throw new Error('浏览器未提供 WebGL');
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const dispose = () => {
    textures.forEach(texture => gl.deleteTexture(texture));
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
  try {
    if (!program || !buffer) throw new Error('无法分配海洋渲染资源');
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('无法创建海洋着色器');
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || '海洋着色器编译失败');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || '海洋渲染程序链接失败');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    images.forEach((image, index) => {
      const texture = gl.createTexture();
      if (!texture) throw new Error('无法创建海洋纹理');
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      const name = index === 0 ? 'surface' : 'underwater';
      gl.uniform1i(gl.getUniformLocation(program, name), index);
      gl.uniform2f(gl.getUniformLocation(program, `${name}Size`), image.naturalWidth, image.naturalHeight);
    });
    const phaseUniform = gl.getUniformLocation(program, 'phase');
    const atmosphereUniform = gl.getUniformLocation(program, 'atmosphere');
    const timeUniform = gl.getUniformLocation(program, 'time');
    const resolutionUniform = gl.getUniformLocation(program, 'resolution');
    let compact = false;
    let scale = 1;
    return {
      resize() {
        compact = canvas.clientWidth <= 768;
        // 原来固定按 1 CSS 像素渲染，在高密度屏上整张海景被合成器放大两倍，
        // 背景发虚、水线出现阶梯。这里在清晰度与填充率之间取一个上限，
        // 而不是无条件跟随设备像素比（手机上 3 倍像素不值得为装饰背景付出）。
        const limit = compact ? COMPACT_PIXEL_RATIO : DESKTOP_PIXEL_RATIO;
        scale = Math.min(window.devicePixelRatio || 1, limit);
        canvas.width = Math.round(canvas.clientWidth * scale);
        canvas.height = Math.round(canvas.clientHeight * scale);
        bubbles.width = canvas.width;
        bubbles.height = canvas.height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(resolutionUniform, canvas.width, canvas.height);
      },
      draw(progress: number, time: number, reducedMotion: boolean) {
        const transition = getOceanTransition(progress);
        gl.uniform4f(phaseUniform, transition.immersion, transition.depth, transition.defocus, transition.waterline);
        gl.uniform4f(atmosphereUniform, transition.vignette, compact ? 1 : 0, transition.fade, transition.approach);
        gl.uniform1f(timeUniform, time);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        drawBubbles(bubbleContext, transition, time, compact, reducedMotion, scale);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
