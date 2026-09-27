const vertexSource = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
  gl_Position = vec4(position, 0., 1.);
}`;

// 真实海洋图像负责场景细节，着色器只做动态折射、水线遮罩和视角位移。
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
  float descent = smoothstep(.08, .94, progress);
  float wave = sin(uv.x * 13. + t * .8) * .012
             + sin(uv.x * 29. - t * .55) * .006
             + sin(uv.x * 5. + t * .37) * .013;
  float waterline = mix(1.10, -.16, descent) + wave;
  float edge = uv.y - waterline;
  float crossing = exp(-abs(edge) * 60.);
  float sea = smoothstep(.59, .77, uv.y);
  vec2 above = (uv - .5) / (1. + descent * .12) + .5;
  above.x += sin(uv.y * 65. + t * .7) * .0025 * sea;
  above.y += sin(uv.x * 32. + uv.y * 24. - t) * .003 * sea;
  above.y += crossing * wave * 1.5;
  vec3 sky = texture2D(surface, cover(above, surfaceSize)).rgb;
  vec2 below = uv;
  below.y = (below.y - .5) / (1.08 + descent * .06) + .5;
  below.x += sin(uv.y * 14. + t * .5) * .006 + sin(uv.x * 23. - t * .4) * .002;
  below.y += sin(uv.x * 12. + t * .65) * .004;
  below.y += crossing * .025;
  vec3 water = texture2D(underwater, cover(below, underwaterSize)).rgb;
  water *= 1. + sin(uv.x * 11. + uv.y * 7. + t * .4) * .018;
  vec3 color = mix(sky, water, smoothstep(-.008, .014, edge));
  color *= 1. - crossing * .16;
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
