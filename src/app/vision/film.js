// La cámara vista por un T-800: rojo, contraste, barrido y grano, en un único sombreador
const VERTEX = 'attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
// Con precisión media, muchos móviles pierden el grano y parte del detalle
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v; uniform sampler2D film; uniform vec2 crop, px; uniform float mirror, time, heat, slip, rows, low, high, noise;
float grey(vec2 p) { return dot(texture2D(film, p).rgb, vec3(0.3, 0.55, 0.15)); }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 s = vec2(mirror > 0.5 ? 1.0 - v.x : v.x, 1.0 - v.y);
  float band = step(0.94, grain(vec2(floor(v.y * 26.0), floor(time * 7.0)))) * slip;
  s.x += band * 0.006;
  // Interferencia: franjas que se desplazan, nieve y líneas perdidas, solo un instante
  float tick = floor(mod(time, 60.0) * 18.0);
  s.x += step(0.7, grain(vec2(floor(v.y * 18.0), tick))) * (grain(vec2(tick, floor(v.y * 18.0))) - 0.5) * 0.06 * noise;
  vec2 p = (s - 0.5) * crop + 0.5;
  float l = grey(p);
  float edge = abs(l - grey(p + vec2(px.x, 0.0))) + abs(l - grey(p + vec2(0.0, px.y)));
  // El borde débil es ruido del sensor: solo se marca el que destaca
  l = clamp((l - low) / (high - low), 0.0, 1.0) * 0.92 + max(edge - 0.05, 0.0) * 0.7;
  l = mix(l, smoothstep(0.03, 0.95, l), 0.45); // algo de contraste, sin perder los medios tonos de una cara
  vec3 c = mix(vec3(0.045, 0.0, 0.0), vec3(0.84, 0.045, 0.018), l);
  c = mix(c, vec3(1.0, 0.55, 0.42), smoothstep(0.8, 1.0, l) * 0.62);
  c *= 0.95 + 0.05 * sin(v.y * rows * 3.14159);
  c += (grain(v + fract(time)) - 0.5) * 0.025;
  c += (grain(v * 1.7 + fract(time * 3.0)) - 0.5) * 0.13 * noise;
  c *= 1.0 - 0.3 * noise * step(0.9, grain(vec2(floor(v.y * 80.0), tick + 7.0)));
  c += vec3(0.05, 0.0, 0.0) * smoothstep(0.02, 0.0, abs(v.y - (1.0 - fract(time * 0.16))));
  float far = distance(v, vec2(0.5));
  c *= 1.0 - smoothstep(0.38, 0.85, far) * 0.45;
  c += vec3(0.32, 0.0, 0.0) * heat * smoothstep(0.3, 0.75, far);
  gl_FragColor = vec4(c, 1.0);
}`;

export function createFilm(canvas) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const at = Object.fromEntries(['crop', 'px', 'mirror', 'time', 'heat', 'slip', 'rows', 'low', 'high', 'noise'].map((name) => [name, gl.getUniformLocation(program, name)]));
    return {
        draw(video, view, { mirror, time, heat, slip, low, high, noise }) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
            gl.uniform2f(at.crop, view.cropX, view.cropY);
            gl.uniform2f(at.px, 1.5 / video.videoWidth, 1.5 / video.videoHeight);
            gl.uniform1f(at.mirror, mirror ? 1 : 0);
            gl.uniform1f(at.time, time % 600);
            gl.uniform1f(at.heat, heat);
            gl.uniform1f(at.slip, slip);
            gl.uniform1f(at.rows, view.h / 3);
            gl.uniform1f(at.low, low);
            gl.uniform1f(at.high, high);
            gl.uniform1f(at.noise, noise);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        close: () => gl.getExtension('WEBGL_lose_context')?.loseContext()
    };
}

// Encaje de la imagen en la pantalla, a sangre: qué parte del vídeo se ve
export function viewOf(w, h, vw, vh) {
    const wide = w / h > vw / vh;
    return { w, h, cropX: wide ? 1 : ((w / h) * vh) / vw, cropY: wide ? vw / vh / (w / h) : 1 };
}
export const place = (view, mirror) => (p) => {
    const x = (p.x - 0.5) / view.cropX + 0.5;
    return { x: (mirror ? 1 - x : x) * view.w, y: ((p.y - 0.5) / view.cropY + 0.5) * view.h };
};
