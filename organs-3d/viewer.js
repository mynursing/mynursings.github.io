/* MyNursings 3D organ viewer. Own WebGL2 PBR renderer, no libraries except the MIT-licensed meshopt decoder.
   Models: Z-Anatomy / BodyParts3D (CC BY-SA 4.0) and Human Reference Atlas (CC BY 4.0), see CREDITS.txt. */
import { MeshoptDecoder } from './meshopt_decoder.js';

const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
const cv = $('#cv'), stage = $('#stage'), info = $('#info'), pick = $('#picked'), msg = $('#msg');
const base = new URL('.', import.meta.url).href, V = '?v=1';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const bi = (e, h) => `<span class="en">${e}</span>` + (h ? `<span class="hi" lang="hi">${h}</span>` : '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const gl = cv.getContext('webgl2', { antialias: true, alpha: true, stencil: true, depth: true, powerPreference: 'high-performance' });
function fail(e, h) { msg.hidden = false; msg.innerHTML = bi(e, h); $('#load').hidden = true; }

/* ---------- tissue materials: texture layer order, tiles per metre, normal strength, roughness, wet coat, light bleed ---------- */
const MATS = ['muscle', 'lung', 'liver', 'serosa', 'mucosa', 'kidney', 'brain', 'fat', 'gland', 'fibrous', 'vessel', 'bone'];
const TILE = [19, 10, 11, 13, 17, 15, 13, 17, 24, 26, 30, 22];
/*            normal  rough  coat  bleed */
const MAT = [[.42, .95, .55, .30], [.34, 1.0, .42, .42], [.34, .95, .80, .18], [.50, .95, .75, .40], [.34, .95, .85, .42], [.45, .95, .75, .22], [.55, 1.0, .70, .40], [.42, 1.0, .55, .45], [.42, 1.0, .50, .34], [.40, 1.0, .35, .34], [.50, .95, .60, .32], [.25, .85, .30, .22]];
const TSC = { eye: 3.2, ear: 3.4, endo: 2.2, male: 1.5, breast: 1.3, female: 1.5, willis: 1.6, nodes: 1.4 };

const DEFS = `
uniform vec4 clip; uniform sampler2D st; uniform int want; uniform float ymin;
`;
const VS = (d) => `#version 300 es
${d}
precision highp float; precision highp int; precision highp sampler2D;
#ifdef CAP
uniform int capId; uniform vec3 cO,cU,cW;
#else
layout(location=0) in vec3 p; layout(location=1) in uint q; layout(location=2) in vec3 n; layout(location=3) in float a;
#endif
uniform mat3 R; uniform vec3 T,mn,mot; uniform float D,sc,vy; uniform vec4 pj; uniform mat4 SM; uniform int motion; ${DEFS}
out vec3 vP,vN,vV; out vec4 vS; out float vA,vF; flat out int vid;
vec3 move(vec3 P){
  if((motion&1)!=0){ vec3 a=(P-vec3(.030,1.275,.092))/vec3(.060,.056,.056), b=(P-vec3(.004,1.318,.062))/vec3(.050,.036,.045);
    P-=(P-vec3(.030,1.275,.092))*exp(-dot(a,a)*1.1)*mot.x*.16; P-=(P-vec3(.004,1.318,.062))*exp(-dot(b,b)*1.3)*mot.y*.12; }
  if((motion&2)!=0){ float w=smoothstep(1.47,1.19,P.y); P.y-=w*mot.z*.013; P.xz+=(P.xz-vec2(0.,.045))*w*mot.z*.055; }
  return P; }
void main(){
#ifdef CAP
  int id=capId; vF=0.; vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec3 P=cO+cU*c.x+cW*c.y; vec3 nn=clip.xyz; if(texelFetch(st,ivec2(id,2),0).a>1.5)nn.x=-nn.x; float ao=1.;
#else
  int id=int(q&511u); vF=float(q>>9)/127.; vec3 P=p*sc*65535.+mn; vec3 nn=n; float ao=a;
#endif
  vec4 s0=texelFetch(st,ivec2(id,0),0), s2=texelFetch(st,ivec2(id,2),0);
#ifndef CAP
  if(int(s0.a+.5)!=want){gl_Position=vec4(2.,2.,2.,1.);return;}
#endif
  vid=id; vP=P; vN=nn; vA=ao; vec3 Q=move(P)+s2.xyz;
#ifdef SHADOW
  gl_Position=SM*vec4(Q,1.);
#else
  vV=R*(Q-T)-vec3(0.,0.,D); vS=SM*vec4(Q,1.);
  gl_Position=vec4(vV.x*pj.x,vV.y*pj.y-vV.z*vy,vV.z*pj.z+pj.w,-vV.z);
#endif
}`;
const FSMIN = (body) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vP; flat in int vid; ${DEFS} uniform int gid; out vec4 o;
void main(){ if(vP.y<ymin)discard;
#ifndef NOCLIP
  float cf=texelFetch(st,ivec2(vid,2),0).a; if(cf>.5&&dot(cf>1.5?vec3(-vP.x,vP.yz):vP,clip.xyz)>clip.w)discard;
#endif
  ${body} }`;
const FS = (d) => `#version 300 es
${d}
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 vP,vN,vV; in vec4 vS; in float vA,vF; flat in int vid; out vec4 o;
uniform int fat; uniform mat3 R; ${DEFS} uniform sampler2DArray tc,tn; uniform sampler2DShadow sm; uniform vec4 mt[12]; uniform vec3 Lk; uniform float cut,dim,shOn;
const float PI=3.14159265;
float ggx(float h,float r){float a=r*r;a*=a;float d=h*h*(a-1.)+1.;return a/(PI*d*d+1e-6);}
float vis(float l,float v,float r){float k=(r+1.);k=k*k/8.;return .25/((l*(1.-k)+k)*(v*(1.-k)+k)+1e-5);}
float box(vec3 d,vec3 c,vec3 x,vec2 s,float e){float z=dot(d,c);vec3 y=cross(c,x);vec2 p=vec2(dot(d,x),dot(d,y))/max(z,.05);vec2 m=smoothstep(s+e,max(s-e,vec2(0.)),abs(p));return z>0.?m.x*m.y:0.;}
/* studio: soft sky, warm floor bounce, one big window, two strip lights; blur grows with roughness */
vec3 env(vec3 d,float r){
  float e=.03+r*1.15,g=1./(1.+r*r*5.);
  vec3 c=mix(vec3(.15,.105,.095),vec3(.30,.35,.45),smoothstep(-.7,.9,d.y)); 
  c+=vec3(1.,.965,.92)*5.2*g*box(d,Lk,normalize(vec3(.78,.0,.58)),vec2(.42,.30),e);
  c+=vec3(.62,.78,1.)*3.0*g*box(d,normalize(vec3(.93,.16,.05)),vec3(-.05,0.,1.),vec2(.14,.85),e);
  c+=vec3(1.,.82,.72)*1.5*g*box(d,normalize(vec3(-.90,-.10,-.02)),vec3(0.,0.,1.),vec2(.12,.8),e);
  return c; }
vec3 irr(vec3 n){return mix(vec3(.20,.145,.135),vec3(.42,.46,.54),n.y*.5+.5)+vec3(.20,.25,.33)*pow(clamp(dot(n,normalize(vec3(.93,.16,.05)))*.6+.4,0.,1.),2.)+vec3(.22,.16,.13)*pow(clamp(dot(n,vec3(-.95,-.10,.25))*.6+.4,0.,1.),2.);}
vec2 brdf(float r,float v){vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(q.x*q.x,exp2(-9.28*v))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;float p=max(c.r,max(c.g,c.b));const float s=.76;if(p<s)return c;float d=1.-s,q=1.-d*d/(p+d-s);c*=q/p;float g=1.-1./(.15*(p-q)+1.);return mix(c,vec3(q),g);}
float shade(vec3 n){ if(shOn<.5)return 1.; vec3 u=vS.xyz*.5+.5; if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,vec3(1.))))return 1.; float b=.0016+.004*(1.-clamp(dot(n,Lk),0.,1.)),s=0.,k=1.6/1024.,a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)*6.283; mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
  s+=texture(sm,vec3(u.xy+m*vec2(k,0.),u.z-b));s+=texture(sm,vec3(u.xy+m*vec2(-k,0.),u.z-b));s+=texture(sm,vec3(u.xy+m*vec2(0.,k)*2.,u.z-b));s+=texture(sm,vec3(u.xy+m*vec2(0.,-k)*2.,u.z-b));s+=texture(sm,vec3(u.xy,u.z-b)); return s/5.; }
void main(){
  vec4 s0=texelFetch(st,ivec2(vid,0),0),s1=texelFetch(st,ivec2(vid,1),0),s2=texelFetch(st,ivec2(vid,2),0);
  if(vP.y<ymin)discard;
#ifndef CAP
  if(s2.a>.5&&dot(s2.a>1.5?vec3(-vP.x,vP.yz):vP,clip.xyz)>clip.w)discard;
#endif
  vec3 N=normalize(vN),v=normalize(-vV); bool back=false; vec3 gn=normalize(R*N);
#ifndef CAP
  if(!gl_FrontFacing){back=true;N=-N;gn=-gn;}
#endif
#ifdef GHOST
  float z=clamp(dot(gn,v),0.,1.),f=pow(1.-z,2.2); vec3 gc=mix(s0.rgb,vec3(.62,.80,1.),.72); o=vec4(pow(gc,vec3(.6))*(.5+.6*f),(s1.a)*(.06+.62*f)); o.rgb*=o.a; return;
#endif
  int L=int(s1.r+.5); vec3 tint=s0.rgb; if(back&&(L==3||L==0)){L=4;tint=vec3(.95,.88,.85);} vec4 m=mt[L]; float lay=float(L),k=s1.b;
  vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; vec2 a=vP.zy*k,b=vP.xz*k+.37,c=vP.xy*k+.71;
  vec3 al=texture(tc,vec3(a,lay)).rgb*w.x+texture(tc,vec3(b,lay)).rgb*w.y+texture(tc,vec3(c,lay)).rgb*w.z;
  vec3 ta=texture(tn,vec3(a,lay)).rgb,tb=texture(tn,vec3(b,lay)).rgb,td=texture(tn,vec3(c,lay)).rgb; float rg=ta.b*w.x+tb.b*w.y+td.b*w.z; ta=ta*2.-1.;tb=tb*2.-1.;td=td*2.-1.;
  float mac=texture(tn,vec3((vP.xy+vP.zx*.6)*k*.13,6.)).b; al*=mix(.86,1.16,smoothstep(.25,.55,mac));
  vec3 bump=w.x*vec3(0.,ta.y,ta.x)+w.y*vec3(tb.x,0.,tb.y)+w.z*vec3(td.x,td.y,0.); float ns=m.x*1.5;
#ifdef CAP
  ns*=.55; al=al*vec3(1.10,.94,.90)+.008;
#endif
  vec3 n=normalize(R*normalize(N+bump*ns)); vec3 nc=normalize(mix(gn,n,.42));
  al*=tint;
  if(fat>0){ float k2=34.; vec3 fc=texture(tc,vec3(vP.zy*k2,7.)).rgb*w.x+texture(tc,vec3(vP.xz*k2,7.)).rgb*w.y+texture(tc,vec3(vP.xy*k2,7.)).rgb*w.z, fa=texture(tn,vec3(vP.zy*k2,7.)).rgb*w.x+texture(tn,vec3(vP.xz*k2,7.)).rgb*w.y+texture(tn,vec3(vP.xy*k2,7.)).rgb*w.z;
    float q=smoothstep(.44,1.02,vF+(mac-.38)*1.2+(fc.g-.4)*.30)*(back?0.:1.); al=mix(al,fc*vec3(.92,.84,.74),q*.86); rg=mix(rg,fa.b,q); fa=fa*2.-1.; n=normalize(mix(n,normalize(R*normalize(N+.5*(w.x*vec3(0.,fa.y,fa.x)+w.y*vec3(fa.x,0.,fa.y)+w.z*vec3(fa.x,fa.y,0.)))),q)); }
  al=min(al,vec3(.9)); float hl=s1.g;
  float r=clamp(rg*m.y,.12,1.),nv=clamp(dot(n,v),.02,1.),nl=dot(n,Lk),ao=vA; 
#ifdef CAP
  ao=1.; r=clamp(r*.9,.2,1.);
#endif
  ao=max(ao,cut*(back?.62:.42)); if(back)ao=max(ao,.35); float sh=shade(gn); ao=mix(ao,1.,.06);
  vec3 ab=max(vec3(ao),((ao*(2.0404*al-.3324)+(-4.7951*al+.6417))*ao+(2.7552*al+.6903))*ao);
  vec3 ss=m.w*vec3(1.,.34,.22); vec3 df=clamp((vec3(nl)+ss)/((1.+ss)*(1.+ss)),0.,1.); vec3 shc=mix(vec3(sh),vec3(1.),ss*.55*vec3(1.,.5,.4));
  vec3 col=al*(df*shc*1.85*mix(1.,ao,.6)+irr(n)*.82*ab);
  vec3 h=normalize(Lk+v); float nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(v,h),0.,1.),F=.04+.96*pow(1.-vh,5.),so=clamp(pow(nv+ao,exp2(-16.*r-1.))-1.+ao,0.,1.);
  col+=ggx(nh,r)*vis(max(nl,0.),nv,r)*F*max(nl,0.)*sh*3.; vec2 br=brdf(r,nv); col+=env(reflect(-v,n),r)*(.04*br.x+br.y)*so;
  float cr=.13+.22*rg,cz=m.z,ncv=clamp(dot(nc,v),.02,1.),ncl=max(dot(nc,Lk),0.),fc=(.04+.96*pow(1.-ncv,5.))*cz; 
#ifdef CAP
  fc*=.5;
#endif
  col=col*(1.-fc*.6)+env(reflect(-v,nc),cr)*fc*mix(1.,sh,.35)*mix(.25,1.,so)+ggx(clamp(dot(nc,h),0.,1.),cr)*vis(ncl,ncv,cr)*(.04+.96*pow(1.-vh,5.))*ncl*sh*cz*2.;
  float fr=pow(1.-clamp(dot(gn,v),0.,1.),2.4); col+=al*vec3(1.,.42,.34)*fr*.22*ab;
  if(hl>.01)col=mix(col,col*.72+vec3(.02,.30,.27),hl*.24)+hl*vec3(.05,.85,.70)*fr*.72; else if(dim>.01)col=mix(col,vec3(dot(col,vec3(.33)))*.55+col*.25,dim*.26);
  col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,.93); col=pow(tone(col*.98),vec3(1./2.2));
#ifdef MEMB
  float al2=clamp(s1.a+fr*.45+max(max(col.r,col.g),col.b)*.0+ggx(clamp(dot(nc,h),0.,1.),cr)*.02,0.,.95); al2=mix(al2,min(1.,al2+.25),hl); o=vec4(col*al2,al2);
#else
  o=vec4(col,1.);
#endif
}`;

async function start() {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x) + s.split('\n').map((l, i) => i + 1 + ' ' + l).slice(0, 20).join('\n')); return x; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const U = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); U[n] = gl.getUniformLocation(p, n); } return { p, U }; };
  const ID = 'o=vec4(float((vid+1)&255)/255.,float((vid+1)>>8)/255.,float(gid+1)/255.,1.);';
  const P = {
    main: prog(VS(''), FS('')), memb: prog(VS(''), FS('#define MEMB')), ghost: prog(VS(''), FS('#define GHOST')), cap: prog(VS('#define CAP'), FS('#define CAP')),
    id: prog(VS(''), FSMIN(ID)), capid: prog(VS('#define CAP'), FSMIN(ID).replace('#ifndef NOCLIP', '#if 0')), depth: prog(VS(''), FSMIN('o=vec4(1.);')), shadow: prog(VS('#define SHADOW'), FSMIN('o=vec4(1.);')),
  };
  /* ---------- data ---------- */
  let loaded = 0, expect = 0; const pct = () => { $('#pct').textContent = expect ? Math.min(99, Math.round(loaded / expect * 100)) + '%' : ''; };
  const get = async (f) => { const r = await fetch(base + f + V); if (!r.ok) throw Error(f + ' ' + r.status); if (!r.body) return new Uint8Array(await r.arrayBuffer()); const rd = r.body.getReader(), out = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; loaded += value.length; pct(); } const u = new Uint8Array(n); n = 0; for (const c of out) { u.set(c, n); n += c.length; } return u; };
  const json = (f) => fetch(base + f + V).then((r) => { if (!r.ok) throw Error(f); return r.json(); });
  const [meta, notes, means] = await Promise.all([json('parts.json'), json('notes.json'), json('tex/means.json'), MeshoptDecoder.ready]);
  const SYS = notes.systems, E = notes.entries, gkeys = Object.keys(meta);
  const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
  const CODE = ['#e4574f', '#4f9be0', '#f0b13c', '#5fbf78', '#b57be0', '#ef8a4a', '#4cc4c0', '#e270a8', '#a3b84a', '#8e8ce6', '#d3a07a', '#6fb3d8', '#c95f7c', '#7fce9f', '#dcc35a', '#9aa7b8'];

  /* textures */
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const arr = (fmt) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, fmt, 512, 512, 12); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
  const TC = arr(gl.SRGB8_ALPHA8), TN = arr(gl.RGBA8);
  const loadTex = async () => { await Promise.all(MATS.flatMap((m, i) => [['color', TC], ['nr', TN]].map(async ([s, t]) => { const b = new Blob([await get(`tex/${m}_${s}.webp`)], { type: 'image/webp' }), im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 512, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); }))); for (const t of [TC, TN]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } dirty = true; };

  const mesh = {}, pending = {};
  async function loadGroup(g) {
    if (mesh[g]) return; if (pending[g]) return pending[g];
    return pending[g] = (async () => {
      const l = meta[g], buf = await get(g + '.bin'), vb = new Uint8Array(l.v * 12), ib = new Uint8Array(l.i * 4);
      MeshoptDecoder.decodeVertexBuffer(vb, l.v, 12, buf.subarray(0, l.vb)); MeshoptDecoder.decodeIndexBuffer(ib, l.i, 4, buf.subarray(l.vb, l.vb + l.ib));
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 12, 6);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 12, 8); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, true, 12, 11);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ib.buffer), gl.STATIC_DRAW); gl.bindVertexArray(null);
      const n = l.parts.length, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const m = { g, gi: gkeys.indexOf(g), vao, n: l.i, parts: l.parts, st: new Float32Array(n * 12), tex, mn: l.mn, sc: l.sc, has: [0, 0, 0, 0, 0] };
      l.parts.forEach((p) => { const c = lin(p.c), a = means[MATS[p.m]]; p.tint = c.map((x, i) => Math.min(2.4, Math.max(.12, x / a[i]))); p.ctr = p.lo.map((x, i) => (x + p.hi[i]) / 2); });
      const caps = {}; l.parts.forEach((p, i) => { if (p.cap && !p.tr) (caps[p.cg ? p.cg + p.d : '#' + i] ||= []).push(i); });
      m.caps = Object.values(caps).map((ids) => { const main = ids.reduce((a, b) => (l.parts[a].vol >= l.parts[b].vol ? a : b)); return { ids, main, vol: ids.length > 1 ? Math.max(...ids.map((i) => l.parts[i].vol)) : l.parts[main].vol, lo: [0, 1, 2].map((k) => Math.min(...ids.map((i) => l.parts[i].lo[k]))), hi: [0, 1, 2].map((k) => Math.max(...ids.map((i) => l.parts[i].hi[k]))) }; }).sort((a, b) => b.vol - a.vol);
      mesh[g] = m;
    })();
  }

  /* ---------- state ---------- */
  const S = { sys: null, sel: '', part: null, solo: false, hidden: new Set(), cut: false, see: false, axis: 'z', at: 0, spread: 0, spreadOn: false, labels: true, code: false, motion: false, quiz: null, tok: 0 };
  let dirty = true, idle = 0, live = [];
  const inSys = (p, g) => { const s = S.sys; if (s.skipn && (s.rx ||= new RegExp(s.skipn)).test(p.n)) return false; if (s.skip && s.skip.includes(p.k)) return false; if (s.only && s.only[g] && !s.only[g].includes(p.k)) return false; return true; };
  const box = { lo: [0, 0, 0], hi: [1, 1, 1] };
  function bounds(f) { const lo = [9, 9, 9], hi = [-9, -9, -9]; S.sys.groups.forEach((g) => { const m = { g }; meta[g].parts.forEach((p) => { if (!f(p, m)) return; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], k === 1 ? Math.max(p.lo[1], S.sys.ymin ?? -9) : p.lo[k]); hi[k] = Math.max(hi[k], p.hi[k]); } }); }); return { lo, hi }; }
  const shown = (p, m) => inSys(p, m.g) && !p.ctx && (!p.off || S.sel === p.key) && !S.hidden.has(p.key);
  function spreadOf(p) {
    if (!S.spread) return [0, 0, 0]; const s = S.sys, c = s.sp && s.sp[p.key]; if (c) return c.map((x) => x * S.spread); if (s.sp && s.sp['*'] === 0) return [0, 0, 0];
    const q = p.cl, o = box.c, w = s.spw || [1.1, .55, 1.6]; return [0, 1, 2].map((k) => (q[k] - o[k]) * w[k] * S.spread);
  }
  const clid = (p) => p.key + (p.key === p.k ? p.d : '');
  function paint() {
    const keys = S.sys.keys, cl = {};
    live.forEach((m) => m.parts.forEach((p) => { if (!inSys(p, m.g) || p.ctx) return; const id = clid(p), e = cl[id] ||= { lo: [9, 9, 9], hi: [-9, -9, -9] }; for (let k = 0; k < 3; k++) { e.lo[k] = Math.min(e.lo[k], p.lo[k]); e.hi[k] = Math.max(e.hi[k], p.hi[k]); } }));
    live.forEach((m) => {
      const N = m.parts.length, st = m.st; m.has = [0, 0, 0, 0, 0];
      m.parts.forEach((p, i) => {
        const e = cl[clid(p)]; p.cl = e ? e.lo.map((x, k) => (x + e.hi[k]) / 2) : p.ctr; let s = 0, hl = 0, a = p.tr || 1, t = p.tint; const mine = S.sel && p.key === S.sel;
        if (!inSys(p, m.g)) s = 0; else if (p.ctx) { s = 2; a = m.g === 'skin' || m.g === 'skinf' ? .55 : .8; } else if (shown(p, m)) { s = p.tr ? (p.np ? 4 : 3) : 1; if (S.cut && (S.sys.cuthide || []).includes(p.key) && !mine) s = 0; else if ((S.solo && S.sel && !mine) || (S.see && !mine && (S.sys.see || []).includes(p.key))) { s = 2; a = .5; } }
        if (mine && s && s !== 2) hl = 1; if (p.k === 'lens' && p.tr && !S.cut && !S.spread && !S.see && !S.solo && !mine) { s = 1; t = [.01, .012, .018]; a = .95; } if (S.quiz && !S.quiz.done) hl = 0;
        if (S.code && !p.ctx && !(p.k === 'lens' && a > .9)) { const q = lin(CODE[Math.max(0, keys.indexOf(p.key)) % CODE.length]), b = means[MATS[p.m]]; t = q.map((x, k) => Math.min(3, x * .9 / b[k])); }
        const o = i * 4; st[o] = t[0]; st[o + 1] = t[1]; st[o + 2] = t[2]; st[o + 3] = s; const r1 = N * 4 + o, r2 = N * 8 + o, sp = p.ctx ? [0, 0, 0] : spreadOf(p);
        st[r1] = p.m; st[r1 + 1] = hl; st[r1 + 2] = TILE[p.m] * (TSC[m.g] || 1); st[r1 + 3] = a; st[r2] = sp[0]; st[r2 + 1] = sp[1]; st[r2 + 2] = sp[2]; st[r2 + 3] = s === 2 || !S.cut || (S.sys.nocut || []).includes(p.k) ? 0 : S.sys.mir && S.axis === 'o' && p.d === 'l' ? 2 : 1; m.has[s]++; p.s = s; p.sp = sp;
      });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 3, 0, gl.RGBA, gl.FLOAT, st);
    });
    touch();
  }
  const touch = () => { dirty = true; idle = performance.now(); if (S.labels) lab.hidden = true; labOk = false; };

  /* ---------- camera ---------- */
  const cam = { x: 0, y: 1, z: 0, yaw: 0, pitch: 0, d: 1 }, FOV = 26 * Math.PI / 180, TN2 = Math.tan(FOV / 2), LK = (() => { const v = [-.48, .62, .62], l = Math.hypot(...v); return v.map((x) => x / l); })(); let fly = null, home = { ...cam }, rad = 1;
  const view = { s: 1, y: 0, ts: 1, ty: 0 }, TOP = 62, room = () => { const H = stage.clientHeight, f = $('.foot').offsetHeight + 16; view.ts = Math.max(.5, (H - f - TOP) / (H - 60 - TOP)); view.ty = (f - TOP) / H; touch(); };
  const RT = new Float32Array(9), SM = new Float32Array(16), pj = new Float32Array(4);
  const rows = () => { const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); return [[cy, 0, -sy], [-sy * sp, cp, -cy * sp], [sy * cp, sp, cy * cp]]; };
  function matrices(w, h) {
    const r = rows(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) RT[i + j * 3] = r[i][j];
    const nr = Math.max(.004, cam.d - rad * 2.2), fr = cam.d + rad * 2.6; pj[0] = view.s * h / w / TN2; pj[1] = view.s / TN2; pj[2] = (fr + nr) / (nr - fr); pj[3] = 2 * fr * nr / (nr - fr); cam.px = 2 * TN2 * cam.d / h;
    /* key light follows the camera, as in a studio */
    const L = [0, 1, 2].map((k) => r[0][k] * LK[0] + r[1][k] * LK[1] + r[2][k] * LK[2]), up = Math.abs(L[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let x = [up[1] * L[2] - up[2] * L[1], up[2] * L[0] - up[0] * L[2], up[0] * L[1] - up[1] * L[0]]; const xl = Math.hypot(...x); x = x.map((v) => v / xl); const y = [L[1] * x[2] - L[2] * x[1], L[2] * x[0] - L[0] * x[2], L[0] * x[1] - L[1] * x[0]];
    const C = S.sel && S.solo ? [cam.x, cam.y, cam.z] : box.c, q = rad * (1.05 + S.spread * .9), dt = (a) => a[0] * C[0] + a[1] * C[1] + a[2] * C[2]; for (let i = 0; i < 3; i++) { SM[i * 4] = x[i] / q; SM[i * 4 + 1] = y[i] / q; SM[i * 4 + 2] = -L[i] / (q * 1.6); SM[i * 4 + 3] = 0; } SM[12] = -dt(x) / q; SM[13] = -dt(y) / q; SM[14] = dt(L) / (q * 1.6); SM[15] = 1;
  }
  const fitD = (b, yaw) => { const H = stage.clientHeight, fh = .94 * (H - 60 - TOP) / H, fw = stage.clientWidth < 560 ? .74 : .80; const hx = (b.hi[0] - b.lo[0]) / 2, hy = (b.hi[1] - b.lo[1]) / 2, hz = (b.hi[2] - b.lo[2]) / 2, c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), w = hx * c + hz * s, z = hx * s + hz * c, a = stage.clientWidth / stage.clientHeight; return Math.max(hy / fh, w / (fw * a)) / TN2 + z * .75; };
  function go(to, ms = 650) { let y = to.yaw ?? cam.yaw; while (y - cam.yaw > Math.PI) y -= 2 * Math.PI; while (y - cam.yaw < -Math.PI) y += 2 * Math.PI; const b = { x: cam.x, y: cam.y, z: cam.z, yaw: y, pitch: to.pitch ?? cam.pitch, d: to.d ?? cam.d, ...('x' in to ? { x: to.x, y: to.y, z: to.z } : {}) }; if (calm || !ms) { Object.assign(cam, b); touch(); return; } fly = { a: { ...cam }, b, t: performance.now(), ms }; }
  function frame(ms) { const s = S.sys, b = bounds((p, m) => shown(p, m)), yaw = (s.yaw || 0) * Math.PI / 180, pitch = (s.pitch || 0) * Math.PI / 180; if (b.lo[0] > b.hi[0]) return; box.lo = b.lo; box.hi = b.hi; box.c = b.lo.map((v, k) => (v + b.hi[k]) / 2); rad = Math.hypot(...b.hi.map((v, k) => v - b.lo[k])) / 2; home = { x: box.c[0], y: box.c[1], z: box.c[2], yaw, pitch, d: fitD(b, yaw) * (s.zoom || 1) }; go(home, ms); }
  function focus(k) {
    let b = bounds((p, m) => p.key === k && inSys(p, m.g) && (p.d !== 'l' || !PAIR.has(k))); if (b.lo[0] > b.hi[0]) b = bounds((p, m) => p.key === k && inSys(p, m.g)); if (b.lo[0] > b.hi[0]) return; const e = E[k], yaw = (e.v ?? S.sys.yaw ?? 0) * Math.PI / 180, pitch = (e.p ?? S.sys.pitch ?? 0) * Math.PI / 180, c = b.lo.map((v, i) => (v + b.hi[i]) / 2);
    if (S.spread) { let n = 0, o = [0, 0, 0]; live.forEach((m) => m.parts.forEach((p) => { if (p.key === k && p.s && (p.d !== 'l' || !PAIR.has(k))) { n++; o = o.map((x, i) => x + p.sp[i]); } })); if (n) o.forEach((x, i) => { c[i] += x / n; }); }
    go({ x: c[0], y: c[1], z: c[2], yaw, pitch, d: Math.max(Math.min(fitD(b, yaw) * 1.5, home.d * 1.05), home.d * .16) });
  }
  const PAIR = new Set(['kidney', 'kcortex', 'kmedulla', 'kpelvis', 'adrenal', 'testis', 'epididymis', 'seminal', 'salivary', 'tonsils', 'ovary', 'tube']);

  /* ---------- drawing ---------- */
  const SHN = 1024, smT = gl.createTexture(), smF = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, smT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, smF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); const shOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let scale = 1, slow = 0, lastT = 0;
  const dpr = () => Math.min(devicePixelRatio || 1, 2);
  function size() { const k = dpr() * scale, w = Math.round(stage.clientWidth * k), h = Math.round(stage.clientHeight * k); if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; } }
  const mtF = new Float32Array(MAT.flat()), clip = new Float32Array(4), mot = new Float32Array(3);
  const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  /* the cut plane: front, side or top, or a tilted plane that opens one organ the textbook way */
  function plane() { let n = S.axis === 'o' ? (E[S.sel] && E[S.sel].cn) || S.sys.cn || AX.z : AX[S.axis]; if (S.axis === 'x' && Math.sin(cam.yaw) < 0) n = [-1, 0, 0]; return n; }
  const range = (n, lo, hi) => { let a = 0, b = 0; for (let k = 0; k < 3; k++) { a += Math.min(n[k] * lo[k], n[k] * hi[k]); b += Math.max(n[k] * lo[k], n[k] * hi[k]); } return [a, b]; };
  const cutBox = () => (S.axis === 'o' && S.obox) || box;
  function setClip() { const n = plane(), c = cutBox(), [a, b] = range(n, c.lo, c.hi); clip[0] = n[0]; clip[1] = n[1]; clip[2] = n[2]; clip[3] = S.cut ? a + (b - a) * (1 - S.at) : 1e6; }
  function use(x, want) {
    const { p, U } = P[x]; gl.useProgram(p); gl.uniformMatrix3fv(U.R, false, RT); gl.uniform3f(U.T, cam.x, cam.y, cam.z); gl.uniform1f(U.D, cam.d); gl.uniform1f(U.vy, view.y); gl.uniform4fv(U.pj, pj); gl.uniformMatrix4fv(U.SM, false, SM); gl.uniform4fv(U.clip, clip); gl.uniform1f(U.ymin, S.sys.ymin ?? -9); gl.uniform3fv(U.mot, mot); gl.uniform1i(U.st, 0); if (U.want) gl.uniform1i(U.want, want);
    if (U.tc) { gl.uniform1i(U.tc, 1); gl.uniform1i(U.tn, 2); gl.uniform1i(U.sm, 3); gl.uniform4fv(U.mt, mtF); gl.uniform3fv(U.Lk, LK); gl.uniform1f(U.cut, S.cut ? 1 : 0); gl.uniform1f(U.dim, S.sel && !S.quiz ? 1 : 0); gl.uniform1f(U.shOn, shOK ? 1 : 0); } return U;
  }
  function bind(m, U) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.uniform3fv(U.mn, m.mn); gl.uniform1f(U.sc, m.sc); if (U.fat) gl.uniform1i(U.fat, m.g === 'heart' && !S.code ? 1 : 0); gl.uniform1i(U.motion, S.motion ? (S.sys.mot || {})[m.g] || 0 : 0); if (U.gid) gl.uniform1i(U.gid, m.gi); gl.bindVertexArray(m.vao); }
  const all = (x, want, f) => { const U = use(x, want); for (const m of live) if (m.has[want]) { if (f && !f(m)) continue; bind(m, U); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); } };
  function caps(x) { /* solid cut faces: count surfaces behind the plane in the stencil, then fill */
    if (!S.cut) return; const N = [clip[0], clip[1], clip[2]], c = clip[3], t = Math.abs(N[1]) > .9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; let A = cr(t, N); const la = Math.hypot(...A); A = A.map((x) => x / la); const B = cr(N, A); gl.enable(gl.STENCIL_TEST);
    for (const m of live) for (const q of m.caps) {
      const main = m.parts[q.main], fl = m.st[m.parts.length * 8 + q.main * 4 + 3]; if (main.s !== 1 || fl < .5) continue;
      const mi = fl > 1.5, lo = mi ? [-q.hi[0], q.lo[1], q.lo[2]] : q.lo, hi = mi ? [-q.lo[0], q.hi[1], q.hi[2]] : q.hi, [ra, rb] = range(N, lo, hi); if (c <= ra || c >= rb) continue;
      let U = use('depth', 1); bind(m, U); gl.colorMask(false, false, false, false); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.stencilFunc(gl.ALWAYS, 0, 255); gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.DECR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.INCR_WRAP);
      for (const i of q.ids) gl.drawElements(gl.TRIANGLES, m.parts[i].ic, gl.UNSIGNED_INT, m.parts[i].io * 4);
      U = use(x, 1); bind(m, U); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.stencilFunc(gl.NOTEQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.ZERO, gl.ZERO);
      const mc = lo.map((v, k) => (v + hi[k]) / 2), r = Math.hypot(...lo.map((v, k) => hi[k] - v)) * .56, d = c - (mc[0] * N[0] + mc[1] * N[1] + mc[2] * N[2]), fx = mi ? [-1, 1, 1] : [1, 1, 1], O = mc.map((v, k) => (v + N[k] * d) * fx[k]);
      gl.uniform3fv(U.cO, O); gl.uniform3fv(U.cU, A.map((v, k) => v * r * fx[k])); gl.uniform3fv(U.cW, B.map((v, k) => v * r * fx[k])); gl.uniform1i(U.capId, q.main);
      gl.stencilMask(255); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.clear(gl.STENCIL_BUFFER_BIT);
    }
    gl.disable(gl.STENCIL_TEST);
  }
  function draw() {
    size(); const w = cv.width, h = cv.height; matrices(w, h); setClip(); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true);
    for (const [u, t, k] of [[1, gl.TEXTURE_2D_ARRAY, TC], [2, gl.TEXTURE_2D_ARRAY, TN]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(t, k); }
    if (shOK) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, smF); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); all('shadow', 1); gl.disable(gl.POLYGON_OFFSET_FILL); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, smT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    all('main', 1); caps('cap');
    /* see-through layers: nearest surface only, over the solid organs */
    const over = (x, want) => { if (!live.some((m) => m.has[want])) return; for (const m of live) { if (!m.has[want]) continue; const f = (y) => y === m; gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(.5, 1); all('depth', want, f); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); all(x, want, f); gl.depthMask(true); gl.disable(gl.BLEND); } };
    over('memb', 3); over('memb', 4); over('ghost', 2);
  }
  /* picking buffer */
  const pb = { f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer(), w: 0, h: 0 };
  function ids(w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, pb.f);
    if (pb.w !== w || pb.h !== h) { gl.bindRenderbuffer(gl.RENDERBUFFER, pb.c); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pb.c); gl.bindRenderbuffer(gl.RENDERBUFFER, pb.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, pb.d); pb.w = w; pb.h = h; }
    gl.viewport(0, 0, w, h); matrices(w, h); setClip(); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.depthMask(false); all('id', 4); gl.depthMask(true); all('id', 1); caps('capid'); all('id', 3);
  }
  const at = (px, o) => { const g = px[o + 2] - 1; return g < 0 ? null : mesh[gkeys[g]].parts[px[o] + px[o + 1] * 256 - 1]; };
  function hit(cx, cy) {
    const b = cv.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height), x = Math.round(cx - b.left), y = Math.round(h - (cy - b.top)), r = 6, n = 2 * r + 1, px = new Uint8Array(n * n * 4);
    ids(w, h); gl.readPixels(x - r, y - r, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirty = true; let best = null, bd = 1e9; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = at(px, (j * n + i) * 4), d = (i - r) ** 2 + (j - r) ** 2; if (p && d < bd) { bd = d; best = p; } } return best;
  }

  /* ---------- labels: placed on what is really visible ---------- */
  const lab = $('#labels'); let labOk = false;
  const ttl = (k) => { const e = E[k], l = document.documentElement.dataset.lang; return l === 'hi' ? e.h : (e.s || e.t); };
  function label() {
    labOk = true; if (!S.labels || S.quiz || !live.length) { lab.hidden = true; return; } const W = stage.clientWidth, H = stage.clientHeight, w = Math.round(W / 2), h = Math.round(H / 2), px = new Uint8Array(w * h * 4); ids(w, h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const a = {}, big = {}; let tot = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const p = at(px, (y * w + x) * 4); if (!p) continue; const e = a[p.key + p.d] ||= { k: p.key, n: 0, x: 0, y: 0, pts: [] }; e.n++; tot++; e.x += x; e.y += y; e.pts.push(x, y); }
    const phone = W < 560, max = phone ? 8 : 11, L = (Object.values(a).forEach((e) => { if (!big[e.k] || e.n > big[e.k].n * 1.15) big[e.k] = e; }), Object.values(big)).filter((e) => E[e.k] && (e.k === S.sel || (e.n > (S.sys.small ? 1 : Math.max(5, tot * .004))))).sort((p, q) => (q.k === S.sel) - (p.k === S.sel) || q.n * (E[q.k].w || 1) - p.n * (E[p.k].w || 1)).slice(0, max * 2);
    L.forEach((e) => { const mx = e.x / e.n, my = e.y / e.n; let b = 1e9; for (let i = 0; i < e.pts.length; i += 2) { const d = (e.pts[i] - mx) ** 2 + (e.pts[i + 1] - my) ** 2; if (d < b) { b = d; e.ax = e.pts[i] * 2; e.ay = H - e.pts[i + 1] * 2; } } });
    L.sort((p, q) => p.ax - q.ax); const half = Math.ceil(L.length / 2), cols = [L.slice(0, half).slice(0, max), L.slice(half).slice(0, max)], top = 76, bot = H - $('.foot').offsetHeight - 30, gap = phone ? 28 : 33; let svg = '', html = '';
    cols.forEach((c, side) => { c.sort((p, q) => p.ay - q.ay); let y = top; c.forEach((e) => { e.ly = Math.max(y, e.ay); y = e.ly + gap; }); let z = bot; for (let i = c.length; i--;) { if (c[i].ly > z) c[i].ly = z; z = c[i].ly - gap; } if (c.length && c[0].ly < top) { const s = (bot - top) / Math.max(1, c.length - 1); c.forEach((e, i) => { e.ly = top + s * i; }); }
      c.forEach((e) => { const on = e.k === S.sel, x = side ? W - 10 : 10; html += `<button type="button" data-k="${e.k}" class="${side ? 'r' : 'l'}${on ? ' on' : ''}" style="top:${e.ly.toFixed(0)}px">${esc(ttl(e.k))}</button>`; e.x0 = x; e.side = side; }); });
    lab.innerHTML = '<svg aria-hidden="true"></svg>' + html; lab.hidden = false; const sv = lab.firstChild; cols.flat().forEach((e) => { const b = lab.querySelector(`[data-k="${e.k}"]`), bw = b.offsetWidth, x = e.side ? W - 10 - bw : 10 + bw; svg += `<path d="M${x} ${e.ly}L${e.ax} ${e.ay}"/><circle cx="${e.ax}" cy="${e.ay}" r="3"/>`; }); sv.innerHTML = svg;
  }
  lab.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) select(b.dataset.k); };

  /* ---------- loop ---------- */
  let t00 = 0;
  function tick(t) {
    const dt = t - lastT; lastT = t;
    if (fly) { const k = Math.min(1, (t - fly.t) / fly.ms), e = 1 - (1 - k) ** 3; for (const p in fly.b) cam[p] = fly.a[p] + (fly.b[p] - fly.a[p]) * e; touch(); if (k === 1) fly = null; }
    if (Math.abs(view.ts - view.s) > .002 || Math.abs(view.ty - view.y) > .002) { const e = calm ? 1 : 1 - Math.exp(-dt / 90); view.s += (view.ts - view.s) * e; view.y += (view.ty - view.y) * e; touch(); }
    if (S.motion && S.sys.mot) { const s = t / 1000, c = (s * 1.15) % 1, pu = (x, a, b) => { const q = (x - a) / (b - a); return q > 0 && q < 1 ? Math.sin(q * Math.PI) ** 1.5 : 0; }; mot[1] = pu(c, 0, .26); mot[0] = pu(c, .18, .62); mot[2] = .5 - .5 * Math.cos(s * 2 * Math.PI / 4.2); dirty = true; lab.hidden = true; } else if (mot[0] || mot[1] || mot[2]) { mot.fill(0); touch(); }
    if (dirty) { const moving = t - idle < 160 || S.motion; if (moving && dt < 300) { slow = slow * .85 + dt * .15; if (slow > 38 && scale > .5) { scale = Math.max(.5, scale - .1); slow = 24; } } else if (!moving) scale = 1; dirty = false; draw(); if (scale < 1 && !moving) scale = 1; }
    else if (scale < 1 && t - idle > 180) { scale = 1; dirty = true; } else if (!labOk && !S.motion && t - idle > 260) label();
    requestAnimationFrame(tick);
  }

  /* ---------- panels ---------- */
  const row = (e, h, v) => v ? `<div class="r"><dt>${bi(e, h)}</dt><dd>${bi(v[0], v[1])}</dd></div>` : '';
  function panel() {
    const s = S.sys, k = S.sel, e = E[k]; pick.hidden = !e || !!S.quiz;
    const chips = (ks) => `<div class="chips">${ks.map((x) => `<button type="button" data-go="${x}" aria-pressed="${x === k}">${bi(esc(E[x].s || E[x].t), E[x].h)}</button>`).join('')}</div>`;
    if (!e) { info.innerHTML = `<h2>${bi(s.en, s.hi)}</h2><p class="lead">${bi(s.about[0], s.about[1])}</p><h3>${bi('Parts to explore', 'देखने के लिए अंग')}</h3>${chips(s.keys)}<h3>${bi('Test yourself', 'खुद को परखें')}</h3><div class="chips"><button class="qz" type="button" data-quiz>${bi('Find the organ quiz', 'अंग खोजें क्विज़')}</button></div>`; return; }
    const p = S.part, sub = p && p.n && !e.t.toLowerCase().includes(p.n.toLowerCase()) ? `<p class="sub">${esc((p.d ? (p.d === 'l' ? 'Left · ' : 'Right · ') : '') + p.n.replace(/\*/g, ''))}</p>` : p && p.d ? `<p class="sub">${bi(p.d === 'l' ? 'Left side' : 'Right side', p.d === 'l' ? 'बाईं ओर' : 'दाईं ओर')}</p>` : '';
    info.innerHTML = `<button type="button" class="bk" data-go="">← ${bi(s.en, s.hi)}</button><h2>${esc(e.t)}</h2><p class="hn" lang="hi">${e.h}</p>${sub}<dl>${row('Where it is', 'स्थान', e.l)}${row('What it does', 'कार्य', e.f)}${row('Remember', 'याद रखें', e.x)}</dl>` + (e.c ? `<div class="nurse"><b>${bi('For nurses', 'नर्स के लिए')}</b><p>${bi(e.c[0], e.c[1])}</p></div>` : '') + `<h3>${bi('More in this system', 'इस तंत्र में और')}</h3>` + chips(s.keys.filter((x) => x !== k));
    const to = s.id === 'all' && (e.sys || home1[k]), t = to && to !== 'all' && SYS.find((x) => x.id === to); if (t) info.querySelector('dl').insertAdjacentHTML('beforebegin', `<button type="button" class="op" data-open="${t.id}" data-ok="${e.sys ? '' : k}">${bi('Open in detail: ' + t.en, 'विस्तार से देखें: ' + t.hi)}</button>`);
    $('#pn').innerHTML = bi(esc(e.t), e.h); $('#solo').setAttribute('aria-pressed', S.solo);
  }
  function select(k, part = null, fl = false) {
    S.sel = k; S.part = part; if (!k) S.solo = false; else S.hidden.delete(k); paint(); panel(); sync(); if (k && fl) focus(k); if (!S.quiz) history.replaceState(null, '', k ? '#' + (E[k].u || k) : '#' + S.sys.id);
  }
  function sync() {
    $$('[data-sys]').forEach((b) => b.setAttribute('aria-selected', b.dataset.sys === S.sys.id)); $('#bcut').setAttribute('aria-pressed', S.cut); $('#bspread').setAttribute('aria-pressed', S.spreadOn); $('#bsee').hidden = !S.sys.see; $('#bsee').setAttribute('aria-pressed', S.see); $('[data-ax=o]').hidden = !(S.sys.cn || (E[S.sel] && E[S.sel].cn)); $('#blab').setAttribute('aria-pressed', S.labels); $('#bcode').setAttribute('aria-pressed', S.code);
    $('#bmot').hidden = !S.sys.mot; $('#bmot').setAttribute('aria-pressed', S.motion); $('#bspread').hidden = S.sys.sp && S.sys.sp['*'] === 0 && Object.keys(S.sys.sp).length === 1; $('#unhide').hidden = !S.hidden.size; const sl = $('#slide'); sl.hidden = !(S.cut || S.spreadOn) || !!S.quiz; stage.classList.toggle('sl', !sl.hidden);
    $('#rcut').hidden = !S.cut; $('#rspread').hidden = !S.spreadOn; $('#cut').value = S.at * 100; $('#spread').value = S.spread * 100; $$('[data-ax]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ax === S.axis));
  }
  async function system(id, k = '') {
    const s = SYS.find((x) => x.id === id) || SYS[0], tok = ++S.tok; if (S.quiz) { S.quiz = null; $('#quiz').hidden = true; } $('#load').hidden = false; loaded = 0; const first = s.first || s.groups, rest = s.groups.filter((g) => !first.includes(g)); expect = first.reduce((a, g) => a + (mesh[g] ? 0 : meta[g].vb + meta[g].ib), texReady ? 0 : 950000); pct();
    $$('[data-sys]').forEach((b) => b.setAttribute('aria-selected', b.dataset.sys === s.id)); const tb = $(`[data-sys="${s.id}"]`), tl = $('#tabs'); tl.scrollTo({ left: tb.offsetLeft - tl.clientWidth / 2 + tb.offsetWidth / 2, behavior: calm || !S.sys ? 'auto' : 'smooth' });
    await Promise.all([texP, ...first.map(loadGroup)]); if (tok !== S.tok) return; const fresh = !S.sys; Object.assign(S, { sys: s, sel: '', part: null, solo: false, cut: false, see: false, spread: 0, spreadOn: false, axis: s.ax || 'z', at: s.at ?? .5, motion: false }); S.hidden.clear(); s.groups.forEach((g) => meta[g].parts.forEach((p) => { p.key = (s.merge || {})[p.k] || p.k; })); const sync2 = () => { live = s.groups.filter((g) => mesh[g]).map((g) => mesh[g]); }; sync2(); $('#load').hidden = true; stage.classList.add('ready'); setTimeout(() => { $('#hint').hidden = true; }, 6000);
    size(); frame(0); paint(); if (k) select(k, null, true); else { panel(); sync(); if (!fresh || location.hash) history.replaceState(null, '', '#' + s.id); } touch();
    for (const g of rest) loadGroup(g).then(() => { if (tok === S.tok) { sync2(); paint(); } }).catch((e) => console.error(e));
  }

  /* ---------- touch and mouse ---------- */
  const pt = new Map(); let moved = 0, down = 0, gap = 0, mid = null;
  const pan = (dx, dy) => { const k = 2 * TN2 * cam.d / cv.clientHeight / view.s, r = rows(); for (const [i, a] of ['x', 'y', 'z'].entries()) cam[a] = Math.max(box.lo[i] - rad * .4, Math.min(box.hi[i] + rad * .4, cam[a] + (-dx * r[0][i] + dy * r[1][i]) * k)); };
  const zoom = (f) => { fly = null; cam.d = Math.max(home.d * .10, Math.min(home.d * 1.7, cam.d * f)); touch(); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); fly = null; if (pt.size === 1) { moved = 0; down = performance.now(); } else { moved = 99; mid = null; } $('#hint').hidden = true; });
  cv.addEventListener('pointermove', (e) => { const o = pt.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; pt.set(e.pointerId, [e.clientX, e.clientY]);
    if (pt.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return; if (e.shiftKey || e.buttons === 2) pan(dx, dy); else { const s = .009 * Math.max(.4, Math.min(1, cam.d / home.d * 1.3)); cam.yaw -= dx * s; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + dy * s)); } }
    else { const [a, b] = [...pt.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (mid) { zoom(gap / g); pan(m[0] - mid[0], m[1] - mid[1]); } gap = g; mid = m; } touch(); });
  const up = (e) => { if (!pt.delete(e.pointerId)) return; mid = null; if (e.type === 'pointerup' && !pt.size && moved < 6 && performance.now() - down < 600) tap(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey && document.activeElement !== cv && !down) return; e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004)); }, { passive: false });
  cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [.15, 0], ArrowRight: [-.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key]; if (k) { cam.yaw += k[0]; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + k[1])); touch(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(.85); else if (e.key === '-') zoom(1.18); else if (e.key === 'Escape') select(''); });
  function tap(x, y) { const p = hit(x, y); if (S.quiz) return answer(p); if (!p || !E[p.key]) { select(''); return; } const solo = S.solo; select(p.key, p); if (solo) { S.solo = true; paint(); panel(); } }

  /* ---------- buttons ---------- */
  $('#tabs').innerHTML = SYS.map((s) => `<button type="button" role="tab" data-sys="${s.id}" aria-selected="false">${bi(s.tab || s.en, s.tabh || s.hi)}</button>`).join('');
  $('#tabs').onclick = (e) => { const b = e.target.closest('[data-sys]'); if (b) system(b.dataset.sys).catch(oops); };
  const oops = (e) => { console.error(e); $('#load').hidden = true; fail('This part could not load. Check your internet and try again.', 'यह भाग लोड नहीं हुआ। इंटरनेट जाँचें और फिर कोशिश करें।'); setTimeout(() => { msg.hidden = true; }, 4000); };
  $('#bcut').onclick = () => { S.cut = !S.cut; if (S.cut) setCut(); paint(); sync(); };
  function setCut(ax) { const s = S.sys, e = E[S.sel] || {}; S.axis = ax || (e.cn || s.cn ? 'o' : e.ax || s.ax || 'z'); const mine = (p, m) => p.key === S.sel && inSys(p, m.g) && (p.d !== 'l' || !PAIR.has(S.sel)); S.obox = S.axis === 'o' ? bounds(s.mir ? (p, m) => p.k === 'kidney' && p.d === 'r' : mine) : null; const n = plane(), c = cutBox(), [a, b] = range(n, c.lo, c.hi); if (!ax && e.at != null) S.at = e.at; else if (S.sel && S.axis !== 'o') { const q = bounds(mine), [f, g] = range(n, q.lo, q.hi); S.at = Math.max(.02, Math.min(.98, 1 - ((f + g) / 2 - a) / (b - a))); } else S.at = s.at ?? .5; }
  $('#bsee').onclick = () => { S.see = !S.see; paint(); sync(); };
  $('#bspread').onclick = () => { S.spreadOn = !S.spreadOn; S.spread = S.spreadOn ? .6 : 0; paint(); sync(); go({ ...home, yaw: cam.yaw, pitch: cam.pitch, d: home.d * (1 + S.spread * (S.sys.spz ?? .42)) }); };
  $('#blab').onclick = () => { S.labels = !S.labels; lab.hidden = true; sync(); touch(); }; $('#bcode').onclick = () => { S.code = !S.code; paint(); sync(); }; $('#bmot').onclick = () => { S.motion = !S.motion; sync(); touch(); };
  $('#cut').oninput = (e) => { S.at = e.target.value / 100; touch(); }; $('#spread').oninput = (e) => { S.spread = e.target.value / 100; paint(); };
  $$('[data-ax]').forEach((b) => b.onclick = () => { setCut(b.dataset.ax); paint(); sync(); go({ yaw: S.axis === 'x' ? Math.PI / 2 * .8 : (S.sys.yaw || 0) * Math.PI / 180, pitch: S.axis === 'y' ? .85 : (S.sys.pitch || 0) * Math.PI / 180 }); });
  $$('[data-yaw]').forEach((b) => b.onclick = () => go({ yaw: b.dataset.yaw * Math.PI / 180, pitch: 0 })); $('#zin').onclick = () => zoom(.75); $('#zout').onclick = () => zoom(1.33);
  $('#reset').onclick = () => { S.hidden.clear(); S.cut = S.see = S.spreadOn = S.motion = S.code = false; S.spread = 0; if (S.quiz) endQuiz(); select(''); go(home); };
  $('#hide').onclick = () => { S.hidden.add(S.sel); select(''); }; $('#unhide').onclick = () => { S.hidden.clear(); paint(); sync(); };
  $('#solo').onclick = () => { S.solo = !S.solo; paint(); panel(); if (S.solo) focus(S.sel); }; $('#more').onclick = () => info.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  const toStage = () => { if (stage.getBoundingClientRect().top < 0 || innerWidth < 900) stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); };
  info.onclick = (e) => { const o = e.target.closest('[data-open]'); if (o) { system(o.dataset.open, o.dataset.ok).catch(oops); toStage(); return; } const g = e.target.closest('[data-go]'); if (g) { if (S.quiz) endQuiz(); select(g.dataset.go, null, !!g.dataset.go); if (!g.dataset.go) go(home); toStage(); return; } if (e.target.closest('[data-quiz]')) startQuiz(); };

  /* search */
  const q = $('#q'), res = $('#res'), index = []; SYS.forEach((s) => { index.push({ t: s.en, h: s.hi, s: s.id, k: '', f: (s.en + ' ' + s.hi).toLowerCase() }); }); const home1 = {}; SYS.forEach((s) => { if (s.id !== 'all') s.keys.forEach((k) => { home1[k] ||= s.id; }); }); SYS[0].keys.forEach((k) => { home1[k] ||= 'all'; });
  Object.keys(home1).forEach((k) => index.push({ t: E[k].t, h: E[k].h, s: home1[k], k, f: (E[k].t + ' ' + (E[k].s || '') + ' ' + E[k].h + ' ' + (E[k].a || '')).toLowerCase() }));
  const find = () => { const w = q.value.trim().toLowerCase(); if (w.length < 2) { res.hidden = true; return; } const f = index.filter((x) => w.split(/\s+/).every((y) => x.f.includes(y))).sort((a, b) => b.f.startsWith(w) - a.f.startsWith(w)).slice(0, 8); res.innerHTML = f.length ? f.map((x) => `<button type="button" data-s="${x.s}" data-k="${x.k}">${esc(x.t)}<small lang="hi">${x.h}</small></button>`).join('') : `<p>${bi('No match. Try another spelling.', 'नहीं मिला। दूसरी स्पेलिंग आज़माएँ।')}</p>`; res.hidden = false; };
  q.oninput = find; q.onfocus = find; q.onkeydown = (e) => { if (e.key === 'Escape') res.hidden = true; if (e.key === 'Enter') { e.preventDefault(); const b = res.querySelector('button'); if (b && !res.hidden) b.click(); } };
  res.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; res.hidden = true; q.value = ''; q.blur(); const { s, k } = b.dataset; (S.sys && S.sys.id === s && k ? (S.quiz && endQuiz(), Promise.resolve(select(k, null, true))) : system(s, k)).catch(oops); toStage(); }; document.addEventListener('click', (e) => { if (!e.target.closest('.srch')) res.hidden = true; });

  /* quiz: find the organ in the open system */
  const qz = $('#quiz');
  function startQuiz() { const vis = new Set(); live.forEach((m) => m.parts.forEach((p) => { if (p.s === 1 || p.s === 3) vis.add(p.key); })); const pool = S.sys.keys.filter((k) => vis.has(k) && !E[k].nq).sort(() => Math.random() - .5).slice(0, 10); S.cut = S.see = S.spreadOn = S.code = S.motion = false; S.spread = S.sys.qs || 0; S.spreadOn = false; S.quiz = { pool, n: 0, ok: 0, done: false }; S.hidden.clear(); S.solo = false; lab.hidden = true; go(home); ask(); sync(); toStage(); }
  function ask() { const z = S.quiz; qz.hidden = false; if (z.n >= z.pool.length) { z.done = true; qz.innerHTML = `<b>${bi(`Score: ${z.ok} / ${z.pool.length}`, `स्कोर: ${z.ok} / ${z.pool.length}`)}</b><span class="qb"><button type="button" data-q="again">${bi('Play again', 'फिर खेलें')}</button><button type="button" data-q="end">${bi('Close', 'बंद करें')}</button></span>`; return; } z.done = false; select(''); const e = E[z.pool[z.n]]; qz.innerHTML = `<small>${z.n + 1} / ${z.pool.length}</small><b>${bi('Tap: ' + esc(e.t), 'टैप करें: ' + e.h)}</b><span class="qb"><button type="button" data-q="show">${bi('Show me', 'दिखाएँ')}</button><button type="button" data-q="end">${bi('Stop', 'रोकें')}</button></span>`; }
  function answer(p) { const z = S.quiz; if (z.done || !p) return; const k = z.pool[z.n]; z.done = true; if (p.key === k) { z.ok++; select(k, p); result(true, ''); } else { select(k, null, true); result(false, E[p.key] ? E[p.key].t : ''); } }
  function result(ok, was) { const e = E[S.quiz.pool[S.quiz.n]]; qz.innerHTML = `<small class="${ok ? 'ok' : 'no'}">${ok ? bi('Correct', 'सही') : was ? bi('You tapped: ' + esc(was), 'आपने टैप किया: ' + esc(was)) : bi('Answer', 'उत्तर')}</small><b>${bi(esc(e.t), e.h)}</b><span class="qb"><button type="button" data-q="next">${bi('Next', 'अगला')}</button><button type="button" data-q="end">${bi('Stop', 'रोकें')}</button></span>`; }
  function endQuiz() { S.quiz = null; S.spread = 0; qz.hidden = true; select(''); }
  qz.onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; const z = S.quiz, a = b.dataset.q; if (a === 'end') { endQuiz(); go(home); } else if (a === 'again') startQuiz(); else if (a === 'show') { z.done = true; select(z.pool[z.n], null, true); result(false, ''); } else { z.n++; go(home); ask(); } };

  /* ---------- go ---------- */
  let texReady = false; const texP = loadTex().then(() => { texReady = true; });
  new ResizeObserver(room).observe($('.foot'));
  const where = () => { const h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); if (!h) return ['all', '']; if (SYS.some((s) => s.id === h)) return [h, '']; const k = Object.keys(E).find((x) => x === h || E[x].u === h); return k && home1[k] ? [home1[k], k] : ['all', '']; };
  requestAnimationFrame(function wait(t) { if (S.sys) { lastT = t; tick(t); } else requestAnimationFrame(wait); });
  await system(...where()); addEventListener('hashchange', () => { const [s, k] = where(); if (s !== S.sys.id) system(s, k).catch(oops); else if (k !== S.sel) select(k, null, !!k); });
  let ow = stage.clientWidth, oh = stage.clientHeight; new ResizeObserver(() => { if (stage.clientWidth !== ow || stage.clientHeight !== oh) { const r = cam.d / home.d; ow = stage.clientWidth; oh = stage.clientHeight; const b = { lo: box.lo, hi: box.hi }; home.d = fitD(b, home.yaw) * (S.sys.zoom || 1); cam.d = home.d * r; room(); } }).observe(stage);
  new MutationObserver(touch).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The 3D view stopped. Please reload the page.', '3D दृश्य रुक गया। कृपया पेज फिर खोलें।'); });
  window.mnOrgans = { S, E, SYS, cam, mesh, meta, system, select, focus, paint, sync, draw, label, box, home: () => home, go, touch, startQuiz };
}

if (!gl) fail('This phone or browser cannot show 3D. Please try the latest Chrome.', 'यह फ़ोन या ब्राउज़र 3D नहीं दिखा सकता। कृपया नया Chrome आज़माएँ।');
else start().catch((e) => { console.error(e); fail('The 3D organs could not load. Check your internet and reload the page.', '3D अंग लोड नहीं हुए। इंटरनेट जाँचें और पेज फिर खोलें।'); });
