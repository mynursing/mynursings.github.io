/* MyNursings 3D anatomy viewer. Own WebGL2 code, no libraries except the MIT-licensed meshopt decoder.
   Model data: Z-Anatomy / BodyParts3D, CC BY-SA 4.0 (see CREDITS.txt). */
import { MeshoptDecoder } from './meshopt_decoder.js';

const $ = (s) => document.querySelector(s);
const cv = $('#cv'), stage = $('#stage'), info = $('#info'), pick = $('#picked'), msg = $('#msg');
const base = new URL('.', import.meta.url).href, V = '?v=1';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const bi = (e, h) => `<span class="en">${e}</span>` + (h ? `<span class="hi" lang="hi">${h}</span>` : '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const gl = cv.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
if (!gl) fail('This phone or browser cannot show 3D. Please try the latest Chrome.', 'यह फ़ोन या ब्राउज़र 3D नहीं दिखा सकता। कृपया नया Chrome आज़माएँ।');
else start().catch((e) => { console.error(e); fail('The 3D model could not load. Check your internet and reload the page.', '3D मॉडल लोड नहीं हुआ। इंटरनेट जाँचें और पेज फिर खोलें।'); });
function fail(e, h) { msg.hidden = false; msg.innerHTML = bi(e, h); }

async function start() {
  /* ---------- shaders ---------- */
  const VS = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  layout(location=0) in vec3 p; layout(location=1) in uint q; layout(location=2) in vec3 n;
  uniform mat4 M; uniform mat3 R; uniform vec3 mn; uniform float sc, bias; uniform int pass; uniform sampler2D st;
  out vec3 vn; out vec3 vc; out float vh; flat out int vid;
  void main(){
    int id=int(q&32767u); vec4 a=texelFetch(st,ivec2(id,0),0), b=texelFetch(st,ivec2(id,1),0);
    bool ghost=a.a>.2&&a.a<.8, solid=a.a>=.8; vid=id+1;
    if(pass==0?!solid:pass==3?!solid:!ghost){gl_Position=vec4(2.,2.,2.,1.);return;}
    vn=R*n; vc=(q&32768u)!=0u?mix(vec3(.90,.86,.77),a.rgb,b.g):a.rgb; vh=b.r;
    gl_Position=M*vec4(p*sc*65535.+mn+n*bias,1.);
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp int;
  in vec3 vn; in vec3 vc; in float vh; flat in int vid; uniform int pass; out vec4 o;
  void main(){
    if(pass==3){o=vec4(float(vid&255)/255.,float(vid>>8)/255.,0.,1.);return;}
    vec3 n=normalize(vn); if(!gl_FrontFacing)n=-n; if(n.z<0.)n.z=-n.z*.3; n=normalize(n);
    if(pass==2){float f=pow(1.-clamp(n.z,0.,1.),1.6);o=vec4(mix(vc,vec3(.75,.86,1.),.5),(.16+.5*f));return;}
    vec3 L=normalize(vec3(-.45,.62,.72)),F=normalize(vec3(.8,-.05,.45));
    float d=max(dot(n,L),0.),f=max(dot(n,F),0.),sky=.5+.5*n.y;
    vec3 c=pow(vc,vec3(2.2)); c=mix(c,vec3(.12,.62,.50),vh*.82);
    vec3 col=c*(d*1.25+f*.28+mix(vec3(.10,.09,.13),vec3(.30,.32,.38),sky));
    col+=pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),28.)*.10; 
    col*=mix(.32,1.,smoothstep(0.,.62,n.z)); col+=vh*pow(1.-n.z,2.)*vec3(.2,.7,.55);
    o=vec4(pow(col,vec3(1./2.2)),1.);
  }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
  const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pg);
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const U = Object.fromEntries(['M', 'R', 'mn', 'sc', 'bias', 'pass', 'st'].map((k) => [k, gl.getUniformLocation(pg, k)]));

  /* ---------- data ---------- */
  const get = async (f, on) => {
    const r = await fetch(base + f + V); if (!r.ok) throw Error(f + ' ' + r.status);
    if (!on || !r.body) return new Uint8Array(await r.arrayBuffer());
    const rd = r.body.getReader(), out = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; on(n); }
    const u = new Uint8Array(n); n = 0; for (const c of out) { u.set(c, n); n += c.length; } return u;
  };
  const bonesP = get('bones.bin'), [data] = await Promise.all([fetch(base + 'data.json' + V).then((r) => r.json()), MeshoptDecoder.ready]);
  const { parts, info: I, layers } = data, N = parts.length;
  I.forEach((x, i) => { x.id = i; x.parts = []; x.att = []; x.s = slug(x.t); });
  parts.forEach((p, i) => { if (p[0] === 'a') p[3].forEach((k) => I[k].att.push(i)); else I[p[3]].parts.push(i); });
  const st = new Uint8Array(N * 8), tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(U.st, 0); gl.uniform3fv(U.mn, data.mn); gl.uniform1f(U.sc, data.sc);

  const mesh = {};
  function build(name, buf) {
    const l = layers[name], v = new Uint8Array(l.v * 8), ib = new Uint8Array(l.i * 4);
    MeshoptDecoder.decodeVertexBuffer(v, l.v, 8, buf.subarray(0, l.vb)); MeshoptDecoder.decodeIndexBuffer(ib, l.i, 4, buf.subarray(l.vb, l.vb + l.ib));
    const P = new Uint16Array(v.buffer), X = new Uint32Array(ib.buffer), nf = new Float32Array(l.v * 3), nb = new Int8Array(l.v * 4);
    for (let i = 0; i < X.length; i += 3) {
      const a = X[i] * 4, b = X[i + 1] * 4, c = X[i + 2] * 4, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (let k = 0; k < 3; k++) { const q = X[i + k] * 3; nf[q] += x; nf[q + 1] += y; nf[q + 2] += z; }
    }
    for (let i = 0; i < l.v; i++) { const x = nf[i * 3], y = nf[i * 3 + 1], z = nf[i * 3 + 2], m = 127 / (Math.hypot(x, y, z) || 1); nb[i * 4] = x * m; nb[i * 4 + 1] = y * m; nb[i * 4 + 2] = z * m; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, P, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 8, 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, nb, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 4, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, X, gl.STATIC_DRAW); gl.bindVertexArray(null);
    mesh[name] = { vao, n: X.length }; dirty = true;
  }

  /* ---------- state ---------- */
  const S = { mode: 'both', depth: 1, sel: -1, side: '', solo: false, oi: false, hidden: new Set(), quiz: null };
  let dirty = true;
  const hash = (i) => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); };
  function shown(i) {
    const p = parts[i]; if (p[0] === 'a' || S.hidden.has(i)) return false;
    if (p[0] === 'b') return true;
    if (S.mode === 'bones') return false; if (S.mode === 'both' && p[2] === 'l') return false;
    return I[p[3]].d >= S.depth;
  }
  function paint() {
    const sel = S.sel >= 0 ? I[S.sel] : null, oi = S.oi && sel;
    for (let i = 0; i < N; i++) {
      const p = parts[i], o = i * 4, h = N * 4 + o; let r, g, b, a = 0, hl = 0, keep = 0; const mine = sel && p[0] !== 'a' && p[3] === S.sel;
      if (p[0] === 'a') { const on = oi && p[3].includes(S.sel); [r, g, b] = p[4] === 'o' ? [226, 48, 48] : [38, 104, 232]; a = on ? 255 : 0; }
      else if (p[0] === 'b') { const v = hash(p[3] + 7) * 12, c = /disc|cartilage|menisc|symphysis/i.test(I[p[3]].t); [r, g, b] = c ? [168, 196, 208] : [232 - v, 219 - v, 190 - v]; keep = 0; a = shown(i) ? 255 : 0; if (S.solo && !oi && !mine) a = a && 128; }
      else { const v = hash(p[3]), w = hash(i); r = 158 + v * 34; g = 66 + v * 20 + w * 8; b = 58 + v * 18; a = shown(i) ? 255 : 0; if ((S.solo || oi) && !mine) a = 0; if (oi && mine) a = 128; }
      if (mine) { if (!S.hidden.has(i)) a = Math.max(a, oi && p[0] === 'm' ? 128 : 255); if (S.mode === 'both' && p[2] === 'l' && p[0] === 'm') a = 0; hl = oi ? 0 : 255; keep = 90; }
      st[o] = r; st[o + 1] = g; st[o + 2] = b; st[o + 3] = a; st[h] = hl; st[h + 1] = keep;
    }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, st); dirty = true;
  }

  /* ---------- camera ---------- */
  const HOME = { x: 0, y: .86, z: 0, yaw: 0, pitch: 0, d: 1.05 }, cam = { ...HOME }, FOV = 26 * Math.PI / 180; let fly = null;
  const fit = () => { const a = cv.width / cv.height, t = Math.tan(FOV / 2); return Math.max(.92 / t, .40 / (t * a)); };
  const M = new Float32Array(16), R = new Float32Array(9);
  function matrices(w, h) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), D = cam.d * fit();
    const r = [cy, 0, -sy], u = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp];
    for (let i = 0; i < 3; i++) { R[i * 3] = r[i]; R[i * 3 + 1] = u[i]; R[i * 3 + 2] = f[i]; }
    const T = [cam.x, cam.y, cam.z], dot = (v) => v[0] * T[0] + v[1] * T[1] + v[2] * T[2], tx = -dot(r), ty = -dot(u), tz = -dot(f) - D;
    const t = 1 / Math.tan(FOV / 2), nr = Math.max(.02, D - 1.3), fr = D + 1.3, A = (fr + nr) / (nr - fr), B = 2 * fr * nr / (nr - fr), ax = t * h / w;
    for (let i = 0; i < 3; i++) { M[i * 4] = r[i] * ax; M[i * 4 + 1] = u[i] * t; M[i * 4 + 2] = f[i] * A; M[i * 4 + 3] = -f[i]; }
    M[12] = tx * ax; M[13] = ty * t; M[14] = tz * A + B; M[15] = -tz;
  }
  function go(to) {
    let y = to.yaw ?? cam.yaw; while (y - cam.yaw > Math.PI) y -= 2 * Math.PI; while (y - cam.yaw < -Math.PI) y += 2 * Math.PI;
    const b = { ...cam, ...to, yaw: y }; if (calm) { Object.assign(cam, b); dirty = true; return; } fly = { a: { ...cam }, b, t: performance.now() };
  }
  function focus(k, side) {
    const x = I[k]; let ps = x.parts.filter((i) => !side || !parts[i][2] || parts[i][2] === side); if (!ps.length) ps = x.parts;
    const lo = [9, 9, 9], hi = [-9, -9, -9]; ps.forEach((i) => { const [, , , , c, r] = parts[i]; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], c[j] - r * .8); hi[j] = Math.max(hi[j], c[j] + r * .8); } });
    const c = lo.map((v, j) => (v + hi[j]) / 2), rad = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    const v = (x.v || 0) * Math.PI / 180, d = Math.min(1, Math.max(.16, rad * 1.9)); go({ x: c[0], y: c[1] - d * .12, z: c[2], yaw: side === 'l' ? -v : v, pitch: 0, d });
  }

  /* ---------- drawing ---------- */
  function size() { const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(stage.clientWidth * k), h = Math.round(stage.clientHeight * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; dirty = true; } }
  function layer(n, pass, bias) { const m = mesh[n]; if (!m) return; gl.uniform1i(U.pass, pass); gl.uniform1f(U.bias, bias || 0); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
  function draw() {
    size(); matrices(cv.width, cv.height); gl.viewport(0, 0, cv.width, cv.height); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.uniformMatrix4fv(U.M, false, M); gl.uniformMatrix3fv(U.R, false, R);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    layer('bones', 0); if (S.mode !== 'bones' || S.sel >= 0) layer('muscles', 0); if (S.oi) layer('attach', 0, .0018);
    if (S.oi || S.solo) for (const n of S.oi ? ['muscles'] : ['bones']) { gl.colorMask(false, false, false, false); layer(n, 1); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); layer(n, 2); gl.disable(gl.BLEND); }
  }
  const pb = { f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer(), w: 0, h: 0 };
  function ids(w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, pb.f);
    if (pb.w !== w || pb.h !== h) { gl.bindRenderbuffer(gl.RENDERBUFFER, pb.c); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pb.c); gl.bindRenderbuffer(gl.RENDERBUFFER, pb.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pb.d); pb.w = w; pb.h = h; }
    gl.viewport(0, 0, w, h); matrices(cv.width, cv.height); gl.uniformMatrix4fv(U.M, false, M); gl.uniformMatrix3fv(U.R, false, R);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); layer('bones', 3); layer('muscles', 3);
  }
  function hit(cx, cy) {
    const b = cv.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height), x = Math.round(cx - b.left), y = Math.round(h - (cy - b.top)), r = 5, px = new Uint8Array((2 * r + 1) ** 2 * 4);
    ids(w, h); gl.readPixels(x - r, y - r, 2 * r + 1, 2 * r + 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirty = true;
    let best = -1, bd = 1e9; for (let j = 0; j <= 2 * r; j++) for (let i = 0; i <= 2 * r; i++) { const o = (j * (2 * r + 1) + i) * 4, id = px[o] + px[o + 1] * 256 - 1, d = (i - r) ** 2 + (j - r) ** 2; if (id >= 0 && d < bd) { bd = d; best = id; } } return best;
  }
  function tick(t) {
    if (fly) { const k = Math.min(1, (t - fly.t) / 650), e = 1 - (1 - k) ** 3; for (const p in fly.b) cam[p] = fly.a[p] + (fly.b[p] - fly.a[p]) * e; dirty = true; if (k === 1) fly = null; }
    if (dirty) { dirty = false; draw(); } requestAnimationFrame(tick);
  }

  /* ---------- information panel ---------- */
  const row = (e, h, v) => v ? `<div class="r"><dt>${bi(e, h)}</dt><dd>${v}</dd></div>` : '';
  const SIDE = { l: ['Left', 'बायाँ'], r: ['Right', 'दायाँ'], '': ['', ''] };
  function panel(part) {
    const x = S.sel >= 0 ? I[S.sel] : null; $('#intro').hidden = !!x; info.hidden = !x; pick.hidden = !x || !!S.quiz; if (!x) return;
    const p = part >= 0 ? parts[part] : null, sd = p ? SIDE[p[2]] : SIDE[''], sub = p && (p[1] !== x.t || p[2]) ? `<p class="sub">${esc((sd[0] ? sd[0] + ' · ' : '') + p[1])}</p>` : '';
    info.innerHTML = `<h2>${esc(x.t)}</h2><p class="hn" lang="hi">${x.h}</p>${sub}` +
      (x.k === 'm' ? `<dl>${row('Origin', 'उद्गम', `<i class="dot o"></i>` + x.o)}${row('Insertion', 'निवेश', `<i class="dot n"></i>` + x.i)}${row('Nerve supply', 'तंत्रिका', x.n)}${row('Action', 'कार्य', bi(x.a, x.ah))}</dl>`
        : `<dl>${row('Type', 'प्रकार', x.y)}${row('Key points', 'मुख्य बातें', bi(x.a, x.ah))}</dl>`) +
      (x.c ? `<div class="nurse"><b>${bi('For nurses', 'नर्स के लिए')}</b><p>${bi(x.c, x.ch)}</p></div>` : '');
    $('#pn').textContent = x.t; $('#oi').hidden = x.k !== 'm' || !x.att.length; $('#oi').setAttribute('aria-pressed', S.oi); $('#solo').setAttribute('aria-pressed', S.solo);
    $('#key').hidden = !S.oi; if (S.oi) for (const e of ['o', 'i']) $('#k' + e).hidden = !x.att.some((i) => parts[i][4] === e);
  }
  function select(k, part = -1, opt = {}) {
    S.sel = k; S.oi = false; if (k < 0) S.solo = false; S.part = part;
    if (k >= 0 && opt.reveal) { const x = I[k]; if (x.k === 'm') { if (S.mode === 'bones') S.mode = 'muscles'; if (x.d < S.depth || opt.peel) S.depth = x.d; } else S.mode = 'bones'; x.parts.forEach((i) => S.hidden.delete(i)); sync(); }
    paint(); panel(part); if (opt.reveal) focus(k, k >= 0 ? 'r' : '');
    if (k >= 0 && !S.quiz) history.replaceState(null, '', '#' + I[k].s);
  }
  function sync() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
    document.querySelectorAll('[data-depth]').forEach((b) => { b.setAttribute('aria-pressed', +b.dataset.depth === S.depth); }); $('#depth').hidden = S.mode === 'bones'; $('#unhide').hidden = !S.hidden.size;
  }

  /* ---------- touch and mouse ---------- */
  const pt = new Map(); let moved = 0, down = 0, gap = 0, mid = null;
  const pan = (dx, dy) => { const k = 2 * Math.tan(FOV / 2) * cam.d * fit() / cv.clientHeight, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch); cam.x += (-dx * cy - dy * sy * sp) * k; cam.z += (dx * sy - dy * cy * sp) * k; cam.y = Math.max(-.05, Math.min(1.85, cam.y + dy * cp * k)); cam.x = Math.max(-.6, Math.min(.6, cam.x)); cam.z = Math.max(-.5, Math.min(.5, cam.z)); };
  const zoom = (f) => { fly = null; cam.d = Math.max(.07, Math.min(1.5, cam.d * f)); dirty = true; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); fly = null; if (pt.size === 1) { moved = 0; down = performance.now(); } else { moved = 99; mid = null; } $('#hint').hidden = true; });
  cv.addEventListener('pointermove', (e) => {
    const o = pt.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; pt.set(e.pointerId, [e.clientX, e.clientY]);
    if (pt.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return; if (e.shiftKey || e.buttons === 2) pan(dx, dy); else { const s = .008 * Math.max(.35, Math.min(1, cam.d * 1.4)); cam.yaw -= dx * s; cam.pitch = Math.max(-1.3, Math.min(1.3, cam.pitch + dy * s)); } }
    else { const [a, b] = [...pt.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (mid) { zoom(gap / g); pan(m[0] - mid[0], m[1] - mid[1]); } gap = g; mid = m; }
    dirty = true;
  });
  const up = (e) => { if (!pt.delete(e.pointerId)) return; mid = null; if (e.type === 'pointerup' && !pt.size && moved < 6 && performance.now() - down < 600) tap(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey && document.activeElement !== cv && !down) return; e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004)); }, { passive: false });
  cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [.15, 0], ArrowRight: [-.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key]; if (k) { cam.yaw += k[0]; cam.pitch = Math.max(-1.3, Math.min(1.3, cam.pitch + k[1])); dirty = true; e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(.85); else if (e.key === '-') zoom(1.18); else if (e.key === 'Escape') select(-1); });
  function tap(x, y) {
    const i = hit(x, y); if (S.quiz) return answer(i); if (i < 0) { select(-1); history.replaceState(null, '', location.pathname); return; }
    const keepSolo = S.solo; select(parts[i][3], i); if (keepSolo) { S.solo = true; paint(); panel(i); }
  }

  /* ---------- buttons ---------- */
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { if (S.quiz) endQuiz(); S.mode = b.dataset.mode; select(-1); sync(); });
  document.querySelectorAll('[data-depth]').forEach((b) => b.onclick = () => { S.depth = +b.dataset.depth; select(-1); sync(); });
  document.querySelectorAll('[data-yaw]').forEach((b) => b.onclick = () => go({ yaw: b.dataset.yaw * Math.PI / 180, pitch: 0 }));
  $('#zin').onclick = () => zoom(.75); $('#zout').onclick = () => zoom(1.33);
  $('#reset').onclick = () => { S.hidden.clear(); S.depth = 1; if (S.quiz) endQuiz(); select(-1); sync(); go(HOME); history.replaceState(null, '', location.pathname); };
  $('#hide').onclick = () => { const p = S.part; (p >= 0 ? [p] : I[S.sel].parts).forEach((i) => S.hidden.add(i)); select(-1); sync(); };
  $('#unhide').onclick = () => { S.hidden.clear(); sync(); paint(); };
  $('#solo').onclick = () => { S.solo = !S.solo; S.oi = false; paint(); panel(S.part); };
  $('#oi').onclick = () => { S.oi = !S.oi; S.solo = false; paint(); panel(S.part); };
  $('#more').onclick = () => info.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  document.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { const k = I.findIndex((x) => x.s === b.dataset.go); if (k < 0) return; if (S.quiz) endQuiz(); select(k, -1, { reveal: true, peel: true }); if (stage.getBoundingClientRect().top < 0 || innerWidth < 900) stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); });

  /* search: groups first, then single parts */
  const q = $('#q'), res = $('#res'), index = []; const seen = new Set();
  I.forEach((x) => index.push({ t: x.t, h: x.h, k: x.id, p: -1, s: (x.t + ' ' + x.h).toLowerCase() }));
  parts.forEach((p, i) => { if (p[0] === 'a' || p[2] === 'l' || seen.has(p[1]) || I[p[3]].t === p[1]) return; seen.add(p[1]); index.push({ t: p[1], h: '', k: p[3], p: i, s: p[1].toLowerCase() }); });
  const find = () => { const w = q.value.trim().toLowerCase(); if (w.length < 2) { res.hidden = true; return; } const f = index.filter((x) => w.split(/\s+/).every((y) => x.s.includes(y))).sort((a, b) => b.s.startsWith(w) - a.s.startsWith(w)).slice(0, 8); res.innerHTML = f.length ? f.map((x) => `<button type="button" data-k="${x.k}" data-p="${x.p}">${esc(x.t)}${x.h ? `<small lang="hi">${x.h}</small>` : ''}</button>`).join('') : `<p>${bi('No match. Try another spelling.', 'नहीं मिला। दूसरी स्पेलिंग आज़माएँ।')}</p>`; res.hidden = false; };
  q.oninput = find; q.onfocus = find; q.onkeydown = (e) => { if (e.key === 'Escape') res.hidden = true; if (e.key === 'Enter') { e.preventDefault(); const b = res.querySelector('button'); if (b && !res.hidden) b.click(); } };
  res.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (S.quiz) endQuiz(); res.hidden = true; q.value = ''; q.blur(); select(+b.dataset.k, +b.dataset.p, { reveal: true }); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.srch')) res.hidden = true; });

  /* ---------- quiz ---------- */
  const SKIP = /Palatine|Vomer|Lacrimal|Ethmoid|Sphenoid|concha|cartilage|Teeth|disc|membrane|Menisci|Sesamoid|symphysis|Hyoid|sphincter|brow and nose|lower lip|upper lip|Zygomatic bone|Nasal bone/i, qz = $('#quiz');
  function startQuiz(kind) {
    const pool = I.filter((x) => x.k === kind && !SKIP.test(x.t) && (kind === 'b' || x.d === 1)).sort(() => Math.random() - .5).slice(0, 10);
    S.hidden.clear(); S.depth = 1; S.mode = kind === 'm' ? 'muscles' : 'bones'; S.quiz = { pool, n: 0, ok: 0, done: false, kind }; select(-1); sync(); go(HOME); ask(); stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  }
  function ask() { const z = S.quiz; if (z.n >= z.pool.length) { qz.innerHTML = `<b>${bi(`Score: ${z.ok} / ${z.pool.length}`, `स्कोर: ${z.ok} / ${z.pool.length}`)}</b><span class="qb"><button type="button" data-q="again">${bi('Play again', 'फिर खेलें')}</button><button type="button" data-q="end">${bi('Close', 'बंद करें')}</button></span>`; z.done = true; return; }
    z.done = false; select(-1); const x = z.pool[z.n]; qz.hidden = false; qz.innerHTML = `<small>${z.n + 1} / ${z.pool.length}</small><b>${bi('Tap: ', 'टैप करें: ')}${esc(x.t)}</b><span class="qb"><button type="button" data-q="show">${bi('Show me', 'दिखाएँ')}</button><button type="button" data-q="end">${bi('Stop', 'रोकें')}</button></span>`; }
  function answer(i) { const z = S.quiz; if (z.done || i < 0) return; const x = z.pool[z.n], k = parts[i][3]; z.done = true; if (k === x.id) { z.ok++; select(k, i); result(true, ''); } else { select(x.id); focus(x.id, 'r'); result(false, I[k].t); } }
  function result(ok, was) { const x = S.quiz.pool[S.quiz.n]; qz.innerHTML = `<small class="${ok ? 'ok' : 'no'}">${ok ? bi('Correct', 'सही') : was ? bi('You tapped: ' + esc(was), 'आपने टैप किया: ' + esc(was)) : bi('Answer', 'उत्तर')}</small><b>${esc(x.t)}</b><span class="qb"><button type="button" data-q="next">${bi('Next', 'अगला')}</button><button type="button" data-q="end">${bi('Stop', 'रोकें')}</button></span>`; }
  function endQuiz() { S.quiz = null; qz.hidden = true; select(-1); }
  qz.onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; const z = S.quiz, a = b.dataset.q; if (a === 'end') endQuiz(); else if (a === 'again') startQuiz(z.kind); else if (a === 'show') { z.done = true; const x = z.pool[z.n]; select(x.id); focus(x.id, 'r'); result(false, ''); } else { z.n++; go(HOME); ask(); } };
  document.querySelectorAll('[data-quiz]').forEach((b) => b.onclick = () => startQuiz(b.dataset.quiz));

  /* ---------- load: bones first, then muscles ---------- */
  paint(); sync(); size(); build('bones', await bonesP); requestAnimationFrame(tick); addEventListener('resize', () => { dirty = true; });
  new ResizeObserver(() => { dirty = true; }).observe(stage);
  const total = layers.muscles.vb + layers.muscles.ib;
  build('muscles', await get('muscles.bin', (n) => { $('#pct').textContent = Math.min(99, Math.round(n / total * 100)) + '%'; }));
  $('#load').hidden = true; stage.classList.add('ready');
  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)), k = I.findIndex((x) => x.s === h); if (k >= 0) select(k, -1, { reveal: true }); }; fromHash(); addEventListener('hashchange', fromHash);
  build('attach', await get('attach.bin'));
  window.mnAnatomy = { S, I, parts, cam, paint, draw, ids, sync, select, fit, mark: () => { dirty = true; } };
}
