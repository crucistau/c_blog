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
uniform float progress;
uniform float time;

vec2 cover(vec2 p, vec2 size) {
  float screenRatio = resolution.x / resolution.y;
  float imageRatio = size.x / size.y;
  vec2 scale = vec2(min(screenRatio / imageRatio, 1.), min(imageRatio / screenRatio, 1.));
  return (p - .5) * scale + .5;
}
void main() {
  float t = time;
  float approach = smoothstep(0., .42, progress);
  float immersion = smoothstep(.16, .78, progress);
  float depth = smoothstep(.62, 1., progress);
  float contact = sin(immersion * 3.141593);

  // 水膜两侧先接触镜头，中央略滞后；用宽缓的涌浪代替窄直线擦除。
  float wave = sin(uv.x * 7.5 + t * .65) * .022
             + sin(uv.x * 17. - t * .48) * .009
             + sin(uv.x * 31. + t * .8) * .003;
  float centerLine = mix(1.14, -.22, immersion);
  float meniscus = (uv.x - .5) * (uv.x - .5) * .22 * contact;
  float waterline = centerLine + wave * (.45 + contact) - meniscus;
  float edge = uv.y - waterline;
  float filmWidth = .028 + contact * .048;
  float filmDistance = edge / filmWidth;
  float film = exp(-filmDistance * filmDistance);
  float submerged = smoothstep(-filmWidth * .65, filmWidth, edge);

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
  vec2 below = (uv - .5) / (1.06 + depth * .05) + .5;
  float surfaceLift = .5 * (centerLine + sqrt(centerLine * centerLine + .0016));
  below.y -= surfaceLift * .88;
  below.y += depth * .045;
  below.x += sin(uv.y * 13. + t * .5) * .004 + wave * film * .7;
  below.y += sin(uv.x * 11. + t * .65) * .003 - film * .035;
  vec2 waterUv = cover(below, underwaterSize);
  vec3 water = texture2D(underwater, waterUv).rgb;

  // 镜头穿过水膜时短暂散焦，再恢复清晰；只模糊接触带，文字保持真实 DOM。
  vec2 blur = vec2(.008, .016) * film;
  vec3 softSky = (texture2D(surface, surfaceUv + blur).rgb
               + texture2D(surface, surfaceUv - blur).rgb) * .5;
  vec3 softWater = (texture2D(underwater, waterUv + blur).rgb
                 + texture2D(underwater, waterUv - blur).rgb) * .5;
  sky = mix(sky, softSky, film * .65);
  water = mix(water, softWater, film * .65);

  // 水膜透射部分海面颜色，消除原有黑色接缝；深度增加后暖光逐渐被蓝绿吸收。
  float transmission = exp(-max(edge, 0.) * 11.) * contact * .38;
  water = mix(water, sky * vec3(.65, .88, .93), transmission);
  water *= mix(vec3(1.), vec3(.86, .95, 1.), depth);
  water *= 1. + sin(uv.x * 11. + uv.y * 7. + t * .4) * .012;
  vec3 color = mix(sky, water, submerged);
  vec3 reflection = texture2D(surface, cover(vec2(above.x, .62 + wave), surfaceSize)).rgb;
  color = mix(color, reflection, film * contact * .12);
  gl_FragColor = vec4(color, 1.);
}`;

export function createOceanRenderer(canvas: HTMLCanvasElement, images: [HTMLImageElement, HTMLImageElement]) {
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
    const progressUniform = gl.getUniformLocation(program, 'progress');
    const timeUniform = gl.getUniformLocation(program, 'time');
    const resolutionUniform = gl.getUniformLocation(program, 'resolution');
    return {
      resize() {
        // 背景纹理按 CSS 像素渲染，避免高密度手机为装饰背景承担数倍像素开销。
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(resolutionUniform, canvas.width, canvas.height);
      },
      draw(progress: number, time: number) {
        gl.uniform1f(progressUniform, progress);
        gl.uniform1f(timeUniform, time);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
