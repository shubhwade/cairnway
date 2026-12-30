/**
 * The homepage figure: a cairn drawn the way an engraver would, with nothing but fine lines.
 * Each stone is a solid cut into parallel slices, and light sets the weight of each line.
 * The lines on the ground are the paths of a current around the pile. One of them is the way.
 */
const STONES = [ // width, height, depth, x, z, tilt, turn, the angle of its lines, how close they sit
  [1.62, 0.46, 1.3, 0, 0, 0.02, 0.3, 0.32, 21],
  [1.16, 0.33, 1.0, -0.12, 0.03, -0.05, 1.1, -0.5, 25],
  [0.94, 0.45, 0.8, 0.1, -0.02, 0.07, 2.2, 0.95, 23],
  [0.62, 0.25, 0.56, -0.04, 0.04, -0.08, 0.7, -0.12, 30],
  [0.37, 0.24, 0.33, 0.03, 0, 0.1, 1.7, 0.6, 32],
];
const ACROSS = 128, DOWN = 72;

/** A river stone: a flattened ball, slightly squared, with a few broad dents. */
function mesh([a, b, c], seed) {
  const place = (u, v) => {
    const x = Math.sin(v) * Math.cos(u), y = Math.cos(v), z = Math.sin(v) * Math.sin(u);
    const r = (Math.abs(x) ** 2.5 + Math.abs(y) ** 2.5 + Math.abs(z) ** 2.5) ** (-1 / 2.5);
    const dent = 1 + 0.055 * Math.sin(2 * u + seed * 2.1 + y) * Math.sin(v) + 0.04 * Math.sin(3 * u - seed + 2 * y) * Math.sin(v) + 0.03 * Math.cos(2.2 * v + seed * 3 + x);
    return [x * r * dent * a, y * r * b * (1 + 0.05 * Math.sin(x * 2.4 + seed)), z * r * dent * c];
  };
  const points = [], order = [], e = 1e-3;
  for (let j = 0; j <= DOWN; j += 1) for (let i = 0; i <= ACROSS; i += 1) {
    const u = (i / ACROSS) * Math.PI * 2, v = 0.004 + (j / DOWN) * (Math.PI - 0.008);
    const p = place(u, v), q = place(u + e, v), s = place(u, v + e);
    const [ax, ay, az] = q.map((n, k) => n - p[k]), [bx, by, bz] = s.map((n, k) => n - p[k]);
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], far = Math.hypot(...n) || 1;
    const out = n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0 ? -1 : 1;
    points.push(...p, ...n.map((k) => (k * out) / far));
    if (j < DOWN && i < ACROSS) {
      const at = j * (ACROSS + 1) + i, below = at + ACROSS + 1;
      order.push(at, below, at + 1, at + 1, below, below + 1);
    }
  }
  return { points: new Float32Array(points), order: new Uint16Array(order) };
}

const VERTEX = `#version 300 es
in vec3 at; in vec3 face; uniform mat4 view; uniform vec3 spot; uniform vec2 pose; uniform float ground;
out vec3 local; out vec3 world; out vec3 normal;
vec3 turn(vec3 p){float c=cos(pose.y),s=sin(pose.y);p.xz=mat2(c,s,-s,c)*p.xz;c=cos(pose.x);s=sin(pose.x);p.xy=mat2(c,s,-s,c)*p.xy;return p;}
void main(){local=at;world=ground>.5?at:turn(at)+spot;normal=ground>.5?vec3(0,1,0):turn(face);gl_Position=view*vec4(world,1);}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 local; in vec3 world; in vec3 normal;
uniform vec3 eye, light, ink, paper, accent, line; uniform vec4 cut; uniform vec2 size; uniform float ground, glow, dense, way;
out vec4 colour;
// A line of a given width in pixels, wherever s passes a whole number.
float stroke(float s, float width){float d=abs(fract(s-.5)-.5),w=fwidth(s);float a=1.-smoothstep(width*.5-.5,width*.5+.5,d/max(w,1e-5));return mix(a,min(.8,width*w),smoothstep(.28,.62,w));}
void main(){
  vec3 n=normalize(normal),v=normalize(eye-world);
  if(ground>.5){
    vec2 p=world.xz;float r=length(p*vec2(1.,1.18));
    float around=p.y*(1.-2.35/max(r*r,.6))+.07*sin(p.x*.55+1.)*smoothstep(2.,7.,r);
    float s=around*3.1+.5;
    float far=1.-smoothstep(5.,15.,length(p));
    vec2 fall=p+light.xz*1.35;float shade=smoothstep(1.5,1.62,r)*smoothstep(.75,2.5,length(fall*vec2(.8,1.)));
    // Keep the page's words clear of the ground.
    vec2 px=gl_FragCoord.xy/size;float quiet=size.x>size.y?mix(.22,1.,smoothstep(.3,.56,px.x)):mix(1.,.15,smoothstep(.5,.68,px.y));
    float major=1.-step(.5,mod(floor(s+.5),4.));
    float a=stroke(s,mix(1.,1.35,major))*far*mix(.3,.62,major)*mix(.12,1.,shade);
    a*=quiet;
    float mine=1.-step(.5,abs(floor(s+.5)-2.));
    float drawn=smoothstep(1.5,1.62,r)*(1.-smoothstep(way-.5,way,p.x));
    float hot=stroke(s,2.6)*mine*drawn*mix(.45,1.,quiet)*(1.-smoothstep(9.,17.,length(p)));
    colour=vec4(mix(paper,line,a),1.);colour.rgb=mix(colour.rgb,accent,hot);
    return;
  }
  float lit=max(0.,dot(n,light)),edge=1.-max(0.,dot(n,v));
  float fill=.5+.5*dot(n,normalize(vec3(-light.x,.15,-light.z)));
  float under=smoothstep(-1.,-.1,n.y);
  // The lines are ink, so they thicken in the shade.
  float tone=clamp(1.08-.95*pow(lit,.8)-.12*fill+.3*(1.-under),0.,1.);
  float s=dot(local,cut.xyz)*dense+cut.w;
  float a=stroke(s,mix(.7,2.5,tone))*clamp(.34+tone,0.,1.);
  a=max(a,smoothstep(.86,.985,edge)*.7);
  vec3 body=mix(vec3(.88,.92,.89),vec3(1),.2+.8*lit);
  colour=vec4(mix(paper,mix(body,ink,a),glow),1.);
}`;

const sub = (a, b) => a.map((n, i) => n - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((n) => n / Math.hypot(...a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A camera at `eye` looking at `to`. `shift` slides the picture across the canvas. */
function camera(eye, to, fov, aspect, shift) {
  const z = unit(sub(eye, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
  const f = 1 / Math.tan(fov / 2), near = 0.5, far = 60;
  const row = (axis) => [...axis, -dot(axis, eye)];
  const X = row(x), Y = row(y), Z = row(z), out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    out[c * 4] = (f / aspect) * X[c] - shift[0] * Z[c];
    out[c * 4 + 1] = f * Y[c] - shift[1] * Z[c];
    out[c * 4 + 2] = ((far + near) / (near - far)) * Z[c] + (c === 3 ? (2 * far * near) / (near - far) : 0);
    out[c * 4 + 3] = -Z[c];
  }
  return out;
}

export const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);

/** Draws into a canvas. Returns null where the browser has no WebGL, and the page reads fine without it. */
export function cairnIn(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const spot = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
    const { name } = gl.getActiveUniform(program, i);
    spot[name] = gl.getUniformLocation(program, name);
  }
  const load = ({ points, order }) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    for (const [name, from] of [["at", 0], ["face", 12]]) {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 24, from);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    return { vao, n: order.length };
  };
  const stones = STONES.map((s, i) => load(mesh(s, i + 1)));
  const G = 18;
  const ground = load({ points: new Float32Array([-G, 0, -G, 0, 1, 0, G, 0, -G, 0, 1, 0, -G, 0, G, 0, 1, 0, G, 0, G, 0, 1, 0]), order: new Uint16Array([0, 1, 2, 2, 1, 3]) });
  gl.enable(gl.DEPTH_TEST);

  /** One frame. `drop` holds how far each stone still has to fall, `glow` how brightly each is drawn. */
  return ({ around, up, away, aim, shift, sun, apart, drop, glow, way, ink, line, paper, accent }) => {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    gl.uniform2f(spot.size, w, h);
    gl.uniform3fv(spot.ink, ink);
    gl.uniform3fv(spot.paper, paper);
    gl.uniform3fv(spot.accent, accent);
    gl.uniform3fv(spot.line, line);
    gl.clearColor(...paper, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = [Math.sin(around) * Math.cos(up) * away, aim + Math.sin(up) * away, Math.cos(around) * Math.cos(up) * away];
    gl.uniformMatrix4fv(spot.view, false, camera(eye, [0, aim, 0], 0.5, w / h, shift));
    gl.uniform3fv(spot.eye, eye);
    gl.uniform3fv(spot.light, unit([Math.sin(sun), 0.85, Math.cos(sun)]));
    gl.uniform1f(spot.ground, 0);
    let floor = 0;
    STONES.forEach(([, b, , x, z, tilt, turned, angle, dense], i) => {
      const y = floor + b + i * apart + drop[i];
      floor += b * 2 * 0.925;
      gl.uniform3f(spot.spot, x, y, z);
      gl.uniform2f(spot.pose, tilt, turned);
      // The slices lean over, so no two stones carry the same lines.
      gl.uniform4f(spot.cut, Math.cos(angle) * 0.86, 0.5, Math.sin(angle) * 0.86, i * 0.37);
      gl.uniform1f(spot.dense, dense);
      gl.uniform1f(spot.glow, glow[i]);
      gl.bindVertexArray(stones[i].vao);
      gl.drawElements(gl.TRIANGLES, stones[i].n, gl.UNSIGNED_SHORT, 0);
    });
    gl.uniform1f(spot.ground, 1);
    gl.uniform1f(spot.way, way);
    gl.bindVertexArray(ground.vao);
    gl.drawElements(gl.TRIANGLES, ground.n, gl.UNSIGNED_SHORT, 0);
  };
}
