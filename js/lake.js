// 大潮州人工湖（地下水銀行）：三座池體依 OSM 真實輪廓開挖，含引水路、閘門、監測井與含水層剖面
import * as THREE from 'three';
import { G, U, PIT, clamp, lerp, smooth, rng, apron, waterMat, ribbon, rowsOf } from './terrain.js';
import { Kit, hit, hits, anim, xrayOnly } from './structures.js';

/** 各池：堤頂、滿水位、池底高程（公尺，示意）；drop 為枯水期水位下降量 */
export const PONDS = {
  intake: { top: 92.6, level: 91.4, bed: 88.6, drop: 1.6, deep: 0x5a6a50, shallow: 0xa8a27c },
  settle: { top: 87.4, level: 86.0, bed: 82.8, drop: 2.2, deep: 0x2f6a62, shallow: 0x93ab86 },
  recharge: { top: 82.8, level: 81.5, bed: 77.9, drop: 4.4, deep: 0x07424f, shallow: 0x2c7f82 }
};
export const CUT = { x0: -2690, x1: -2142, z0: 215, z1: 374, yb: 24 }; // 含水層剖面坑
const V3 = THREE.Vector3;

const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const edge = (P, x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); } return d; };

function loop(poly) { // 去閉合點 → 平滑 → 等距重取樣，統一為外法線朝外
  let p = poly.slice(); if (Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 2) p.pop();
  if (p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0) p.reverse();
  for (let k = 0; k < 2; k++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; });
  const c = new THREE.CatmullRomCurve3(p.map(q => new V3(q[0], 0, q[1])), true); c.arcLengthDivisions = 900; const n = Math.round(c.getLength() / 9);
  return Array.from({ length: n }, (_, i) => { const a = c.getPointAt(i / n), t = c.getTangentAt(i / n); return { x: a.x, z: a.z, nx: t.z, nz: -t.x }; });
}

/** 需在建立地形網格之前呼叫 */
export function carveLake() {
  const N = G.near, dx = (N.x1 - N.x0) / (N.nx - 1), dz = (N.z1 - N.z0) / (N.nz - 1); G.ponds = {};
  for (const [id, o] of Object.entries(PONDS)) {
    const L = loop(G.macro.lake[id]), P = L.map(q => [q.x, q.z]), xs = P.map(p => p[0]), zs = P.map(p => p[1]); G.ponds[id] = { ...o, L, P, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
    const [a, b, c, d] = G.ponds[id].box;
    for (let j = Math.floor((c - 30 - N.z0) / dz); j <= (d + 30 - N.z0) / dz; j++) for (let i = Math.floor((a - 30 - N.x0) / dx); i <= (b + 30 - N.x0) / dx; i++) {
      const x = N.x0 + i * dx, z = N.z0 + j * dz, k = j * N.nx + i, e = edge(P, x, z), inn = inside(P, x, z);
      if (inn) G.hn[k] = e > 8 ? o.bed : o.bed - .5; else if (e < 24) G.hn[k] = lerp(o.top - 2.2, G.hn[k], smooth(9, 24, e));
    }
  }
}
export const inLake = (x, z, r = 0) => Object.values(G.ponds).some(p => x > p.box[0] - 30 - r && x < p.box[1] + 30 + r && z > p.box[2] - 30 - r && z < p.box[3] + 30 + r && (inside(p.P, x, z) || edge(p.P, x, z) < 21 + r));

export function tag(text, { size = 52, bg = 'rgba(14,42,42,.92)', fg = '#bff6f3', sub = '' } = {}) {
  const c = document.createElement('canvas'); c.width = 768; c.height = sub ? 176 : 128; const x = c.getContext('2d'), F = '"Noto Sans TC","Microsoft JhengHei",sans-serif', h = c.height - 44;
  x.font = `700 ${size}px ${F}`; let w = x.measureText(text).width; if (sub) { x.font = `500 34px ${F}`; w = Math.max(w, x.measureText(sub).width); } w += 48;
  x.fillStyle = bg; x.beginPath(); x.roundRect(384 - w / 2, 8, w, h, 12); x.fill(); x.beginPath(); x.moveTo(368, h + 6); x.lineTo(400, h + 6); x.lineTo(384, h + 34); x.fill();
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${size}px ${F}`; x.fillText(text, 384, sub ? 46 : 52); if (sub) { x.font = `500 34px ${F}`; x.fillStyle = '#fff'; x.fillText(sub, 384, 102); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 19; s.userData.ar = c.height / c.width; return s;
}
function worldTag(scene, text, x, y, z, { far = 900, under = false, k = 1, ...o } = {}) {
  const s = tag(text, o); s.position.set(x, y, z); scene.add(s); if (under) xrayOnly.push(s);
  anim.push((t, dt, cam) => { const d = cam.position.distanceTo(s.position); s.visible = d < far && (under ? U.uX.value > .6 : U.uX.value < .6); const q = clamp(d * .2, 6, 90) * k; s.scale.set(q, q * s.userData.ar, 1); }); return s;
}

export function buildLake(scene, Q) {
  const g = new THREE.Group(); scene.add(g);
  /* 池體：堤防＋水面 */
  for (const [id, p] of Object.entries(G.ponds)) {
    const rows = [...p.L, p.L[0]].map(q => [[-13, p.bed + .15], [-3.2, p.top], [3.2, p.top], [20, null]].map(([o, y]) => { const x = q.x + q.nx * o, z = q.z + q.nz * o; return [x, y ?? G.ground(x, z) + .1, z]; })); g.add(apron(rows));
    // 堤頂道路與內坡砌石
    const strip = (a, ya, b, yb, color, n = 1) => { const P = [], I = [], L = [...p.L, p.L[0]]; L.forEach((q, i) => { P.push(q.x + q.nx * a, ya, q.z + q.nz * a, q.x + q.nx * b, yb, q.z + q.nz * b); if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); const b2 = new THREE.BufferGeometry(); b2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b2.setIndex(I); b2.computeVertexNormals(); const m = new THREE.Mesh(b2, cutMat(color)); m.receiveShadow = true; g.add(m); };
    strip(-1.8, p.top + .12, 1.8, p.top + .12, 0xb9b09a); strip(-8.5, lerp(p.bed, p.top, .46), -3.1, p.top + .06, 0x8d8a7c);
    const sh = new THREE.Shape(p.L.map(q => new THREE.Vector2(q.x - q.nx * 3, -(q.z - q.nz * 3)))), ge = new THREE.ShapeGeometry(sh); ge.rotateX(-Math.PI / 2);
    const mat = waterMat({ deep: p.deep, shallow: p.shallow, speed: id === 'intake' ? 1.4 : .5, foam: id === 'intake' ? .3 : .05, alpha: .95, drop: p.drop, calm: 1, scale: 1.7, cut: 1 }), w = new THREE.Mesh(ge, mat); w.position.y = p.level; w.renderOrder = 3; g.add(w);
  }
  /* 引水：林邊溪固床工 → 引水路 → 調節池 → 沉澱池 → 補注湖 */
  const R = G.rivers[0].pts, ri = R.findIndex(p => p[2] < 93.2), r0 = R[ri], r1 = R[ri + 1], hd = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]);
  const weir = new Kit(); for (let i = -4; i <= 4; i++) weir.box(6.5, 2.6, 8.6, 0, 0, i * 8.7, i % 2 ? 0xa39d8e : 0x969082).box(3.5, 1.2, 8.4, 5, -1, i * 8.7, 0x8a8578); const wm = weir.mesh(); wm.position.set(r0[0], r0[2] - .55, r0[1]); wm.rotation.y = -hd; g.add(wm); hit(wm, 'lakeweir', 14, 8, 76, 0, 1, 0);
  const bank = Math.sign(Math.sin(hd) * (-1130 - r0[0]) - Math.cos(hd) * (400 - r0[1])) || 1, S = [r0[0] + Math.sin(hd) * 30 * bank, r0[1] - Math.cos(hd) * 30 * bank];
  const line = (pts, y0, y1, hw, name) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], 0, p[1]))), n = Math.max(6, Math.round(c.getLength() / 9)), P = c.getSpacedPoints(n).map((p, i) => [p.x, p.z, lerp(y0, y1, i / n)]), rows = rowsOf(P); const gr = apron(rows.map(r => [-16, -hw - 2.2, -hw - 1.2, -hw, hw, hw + 1.2, hw + 2.2, 16].map((o, i) => { const x = r.x - r.tz * o, z = r.z + r.tx * o, e = [null, .9, .9, -1, -1, .9, .9, null][i]; return [x, e === null ? G.ground(x, z) - .1 : r.y + e, z]; }))); gr.material = cutMat(0xa9a390); g.add(gr); g.add(ribbon(rows.map(r => ({ ...r, y: r.y + .35 })), hw + .5, waterMat({ deep: 0x4d6a58, shallow: 0xa3b08d, speed: 2.4, foam: .45, alpha: .9, drop: 1.7, scale: .8 }))); if (name) worldTag(scene, name, P[n >> 1][0], P[n >> 1][2] + 16, P[n >> 1][1], { far: 700, k: .62 }); return rows; };
  const mid = [lerp(S[0], -1125, .5) + 26, lerp(S[1], 399, .5) + 10];
  line([S, mid, [-1138, 402]], 92.9, 91.7, 3.4, '引水路（示意）');
  line([[-1360, 512], [-1384, 524], [-1408, 540]], 91.2, 86.6, 3); line([[-1928, 292], [-1982, 276], [-2042, 236], [-2104, 230]], 85.9, 81.9, 3);
  /* 入水閘 */
  G.lakeGates = [[-1384, 524, .5, 89.4], [-1945, 288, .25, 85.8], [-2096, 230, .1, 82.0]].map(([x, z, ry, y]) => { const f = new THREE.Group(), k = new Kit(); for (const s of [-4.4, 4.4]) k.box(1.4, 8, 1.2, 0, 2.4, s, 0xb2ad9d); k.box(1.8, .8, 10.6, 0, 6.6, 0, 0x8f8b7d).box(2.4, .2, 11, 0, 7.1, 0, 0x5b6764); for (const s of [-2, 2]) k.cyl(.16, .16, 4, 0, 8.4, s, 0x7e8a88); f.add(k.mesh()); const l = new Kit(); l.box(.35, 4, 7.6, 0, 1.4, 0, 0x2f6f74).box(.6, .25, 7.6, .1, .4, 0, 0x24555a).box(.6, .25, 7.6, .1, 2.2, 0, 0x24555a); const leaf = l.mesh(); f.add(leaf); f.position.set(x, y, z); f.rotation.y = -ry; g.add(f); hit(f, 'lakegate', 5, 12, 12, 0, 4, 0); return leaf; });
  anim.push((t, dt) => G.lakeGates.forEach(l => l.position.y += (U.uSeason.value * 3.4 - .4 - l.position.y) * Math.min(1, dt * 2)));
  /* 監控中心、貨櫃屋試驗站、監測井 */
  const at = (k, x, z, ry, id, w, h, d) => { const m = k.mesh(); m.position.set(x, G.ground(x, z), z); m.rotation.y = ry; g.add(m); hit(m, id, w, h, d, 0, h / 2, 0); return m; };
  const mc = new Kit(); mc.box(26, 6, 13, 0, 3, 0, 0xe6e1d3).box(27, .5, 14, 0, 6.2, 0, 0x6c7a78).box(8, 4, 9, -5, 8.2, 0, 0xdcd6c6).box(8.6, .4, 9.6, -5, 10.4, 0, 0x6c7a78); for (let i = 0; i < 7; i++) mc.box(2.2, 1.8, .2, -10.5 + i * 3.5, 3.4, 6.55, 0x34545c); mc.box(3, 3.4, .3, 0, 1.7, 6.6, 0x4a5c5a).cyl(.12, .12, 9, 9, 10, 0, 0xc9ccc6).box(1.4, .1, 1.4, 9, 12, 0, 0xffffff); at(mc, -1995, 133, .1, 'center', 27, 13, 15);
  const cx = -2168, cz = 116, ct = new Kit(); ct.box(12, 5, 4.9, 0, 2.9, 0, 0x2f7f86); for (let i = -11; i <= 11; i++) ct.box(.18, 4.6, 5.1, i * .52, 2.9, 0, 0x276b72); ct.box(2, 3.8, .2, -3.4, 2.5, 2.55, 0x1c4247).box(2.6, 1.7, .2, 2.6, 3.4, 2.56, 0xbfe0e4).box(12.6, .3, 5.6, 0, 5.6, 0, 0xd9d5c8).box(5, .15, 3, 2.4, 5.2, 4, 0xe9a820); for (const s of [.2, 4.6]) ct.cyl(.08, .08, 5, s, 2.6, 5.3, 0x4c5c5a); ct.box(3.2, .16, 1.3, 2.5, 1.7, 4.2, 0x8d6a42); for (const [a, c] of [[1.6, 0x7b6a45], [2.4, 0xb8a978], [3.2, 0x9fdde0]]) ct.cyl(.24, .24, 1.3, a, 2.4, 4.2, c, 12); for (const s of [-5, 5]) ct.box(1, .5, 5, s, .25, 0, 0x77746a); at(ct, cx, cz, -.12, 'container', 13, 7, 9);
  const wk = new Kit(); [[-2240, 118], [-2420, 24], [-2622, 200], [-2330, 382], [-2120, 372], [-1880, 180]].forEach(([x, z], i) => { const y = G.ground(x, z); wk.cyl(.7, .7, 3, x, y + 1.4, z, 0xe9e4d4, 12).cyl(.85, .85, .35, x, y + 3, z, 0xc23c26, 12).box(3, .3, 3, x, y + .1, z, 0x9a968a).box(.1, 3, .1, x + 1.8, y + 1.5, z, 0x5c6b69).box(1.5, .9, .1, x + 1.8, y + 3, z, 0x12302f); if (i < 5) hit(g, 'well', 5, 6, 5, x, y + 2, z); }); g.add(wk.mesh());
  hit(g, 'rechargelake', 330, 3, 90, -2360, 81, 210); hit(g, 'settle', 200, 3, 170, -1640, 86, 380); hit(g, 'settle', 130, 3, 90, -1500, 86, 590); hit(g, 'intakepond', 150, 3, 50, -1260, 91, 460);
  const pl = (t, x, y, z, s) => worldTag(scene, t, x, y, z, { sub: s, k: .8, far: 1500 }); pl('① 調節池', -1260, 116, 465, '收引溪水、調節流量'); pl('② 沉澱池', -1590, 116, 400, '讓泥沙先沉下來'); pl('③ 補注湖', -2360, 112, 205, '清水慢慢滲入地下');
  /* 白鷺鷥 */
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.9, 0, 0, .9, 2.1, 0, .1, 0, 0, .9, 0, 0, -.9, -2.1, 0, .1], 3)); const bn = 26, birds = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: 'uniform float uTime;void main(){vec3 p=position;p.y=abs(p.x)*sin(uTime*5.+float(gl_InstanceID)*1.7)*.55;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.97,.97,.94,1.);}' }), bn), O = new THREE.Object3D(), r = rng(91), bd = Array.from({ length: bn }, () => [r() * 6.28, 60 + r() * 150, 6 + r() * 26, .5 + r()]); birds.frustumCulled = false; g.add(birds);
  anim.push(t => { bd.forEach((b, i) => { const a = b[0] + t * .055 * b[3]; O.position.set(-2350 + Math.cos(a) * b[1] * 1.3, 86 + b[2] + Math.sin(t * .4 + i) * 2, 200 + Math.sin(a) * b[1] * .7); O.rotation.set(0, -a, 0); O.updateMatrix(); birds.setMatrixAt(i, O.matrix); }); birds.instanceMatrix.needsUpdate = true; });
  buildAquifer(scene, g); buildRain(scene, Q);
}
const mats = {};
function cutMat(color) { if (mats[color]) return mats[color]; const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uX: U.uX, uW: U.uW, uPit: U.uPit, uPit2: U.uPit2, uNoise: U.uNoise }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform sampler2D uNoise;' + PIT).replace('#include <color_fragment>', '#include <color_fragment>\nif(inPit(vWP.xz)>.5)discard;diffuseColor.rgb*=.62+.5*texture2D(uNoise,vWP.xz/5.).r+.25*texture2D(uNoise,vWP.zx/41.).g;'); }; m.customProgramCacheKey = () => 'cut'; return mats[color] = m; }

/* ================= 含水層剖面 ================= */
function buildAquifer(scene, g) {
  const u = new THREE.Group(); g.add(u); xrayOnly.push(u); const { x0, x1, z0, z1, yb } = CUT, P = [], B = [], I = [], lv = G.ponds.recharge;
  const wall = (a, b, n) => { const s = P.length / 3; for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n), y = G.H(x, z), wet = inside(lv.P, x, z) ? 1 : 0; P.push(x, yb, z, x, y + .1, z); B.push(y, wet, y, wet); if (i) { const k = s + i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } } };
  wall([x0, z0], [x1, z0], 150); wall([x0, z0], [x0, z1], 14); wall([x1, z0], [x1, z1], 14); wall([x0, z1], [x1, z1], 60);
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); ge.setIndex(I);
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uSeason: U.uSeason, uNoise: U.uNoise }, vertexShader: 'attribute vec2 aB;varying vec3 p;varying vec2 b;void main(){p=position;b=aB;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;varying vec2 b;uniform float uTime,uSeason;uniform sampler2D uNoise;
vec2 h2(vec2 q){return fract(sin(vec2(dot(q,vec2(127.1,311.7)),dot(q,vec2(269.5,183.3))))*43758.5453);}
vec3 peb(vec2 q){vec2 n=floor(q),f=fract(q);float d1=9.,d2=9.;vec2 id;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(float(i),float(j)),o=h2(n+g)*.8+.1;float d=length(g+o-f);if(d<d1){d2=d1;d1=d;id=n+g;}else if(d<d2)d2=d;}return vec3(d2-d1,h2(id));}
void main(){float x=p.x+p.z*.7,y=p.y;vec4 n1=texture2D(uNoise,vec2(x,y*2.)/160.),n2=texture2D(uNoise,vec2(x,y)/23.);
 float c1=48.+sin(x*.011)*2.4+(n1.r-.5)*5.,c0=c1-5.5+(n1.g-.5)*4.;
 vec3 q=peb(vec2(x*.24,y*.36)),k=peb(vec2(x*.62,y*.85));float e=smoothstep(.02,.16,q.x);
 vec3 grav=mix(vec3(.20,.17,.12),mix(vec3(.42,.38,.30),vec3(.62,.57,.46),q.y),e);grav=mix(grav,mix(vec3(.24,.2,.15),vec3(.55,.5,.4),k.y)*smoothstep(.0,.2,k.x),.38);
 vec3 clay=mix(vec3(.36,.22,.12),vec3(.52,.34,.2),n2.r*.6+.4*sin(y*4.+n1.b*9.)*.5+.2);
 vec3 a2=mix(vec3(.28,.24,.18),vec3(.52,.46,.36),k.y*.7+q.y*.3)*mix(.6,1.,smoothstep(.0,.14,k.x));
 vec3 c=y>c1?grav:y>c0?clay:a2;float soil=smoothstep(3.2,.4,b.x-y);if(b.y<.5)c=mix(c,vec3(.25,.17,.10)*(.7+n2.g*.6),soil);else c=mix(c,vec3(.62,.55,.42)*(.8+n2.g*.3),smoothstep(1.4,.2,b.x-y)*.8);
 float s=uSeason,wt=mix(51.5,54.5,s)+(p.x+2690.)*.004+s*9.*exp(-pow((p.x+2350.)/165.,2.))+sin(x*.05+uTime*.6)*.18;
 if(y>c1||y<c0){float sat=smoothstep(wt+.25,wt-.25,y);float fl=texture2D(uNoise,vec2(x/55.+uTime*.05,y/17.)).r;vec3 w=mix(vec3(.02,.30,.42),vec3(.10,.62,.72),smoothstep(.35,.7,fl));c=mix(c,c*.45+w*.72,sat*.82);c+=vec3(.45,.95,1.)*smoothstep(.55,0.,abs(y-wt))*.75;
  float col=floor(x/3.1),h=h2(vec2(col,3.)).x,h3=h2(vec2(col,7.)).y;float un=step(wt,y)*b.y*s;float drip=fract((y/26.)+uTime*(.16+h*.12)+h3);float lx=abs(fract(x/3.1)-.5+sin(y*.7+h*9.)*.16);c+=vec3(.35,.85,1.)*un*step(.25,h)*smoothstep(.16,.0,lx)*pow(drip,5.)*1.15;c=mix(c,c*vec3(.75,.92,1.),un*.5);}
 float ar=y<c0?1.:0.;c*=1.-.12*ar;float gl=smoothstep(24.,30.,y);c*=.55+.45*gl;gl_FragColor=vec4(c*c*1.35,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` });
  ge.setIndex(I); const m = new THREE.Mesh(ge, mat); u.add(m); const fl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x54432e })); fl.position.set((x0 + x1) / 2, yb, (z0 + z1) / 2); u.add(fl);
  // 湖水切面
  const wp = [], wi = [], n = 110; for (let i = 0; i <= n; i++) { const x = lerp(lv.box[0] + 4, lv.box[1] - 4, i / n), y = Math.min(lv.level, G.H(x, z0 + .4)); wp.push(x, y, z0 + .5, x, lv.level, z0 + .5); if (i) { const k = i * 2; wi.push(k - 2, k - 1, k, k - 1, k + 1, k); } } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi);
  const wm = new THREE.Mesh(wg, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { uSeason: U.uSeason, uTime: U.uTime, uL: { value: lv.level }, uD: { value: lv.drop } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform float uSeason,uTime,uL,uD;void main(){float l=uL-(1.-uSeason)*uD+sin(p.x*.3+uTime*1.5)*.06;if(p.y>l)discard;gl_FragColor=vec4(mix(vec3(.05,.42,.52),vec3(.5,.9,.92),smoothstep(l-.35,l,p.y)),.93);\n#include <colorspace_fragment>\n}' })); u.add(wm);
  // 監測井與抽水井穿入含水層
  const k = new Kit(); for (const [x, d] of [[-2560, 50], [-2196, 47]]) { const y = G.H(x, z0) + 3; k.cyl(1, 1, y - d, x, (y + d) / 2, z0 + 1.6, 0xe6e0d0, 12); for (let i = 0; i < 6; i++) k.cyl(1.06, 1.06, .35, x, d + 1 + i * 1.2, z0 + 1.6, 0x3a5a5c, 12); k.cyl(1.3, 1.3, .8, x, y, z0 + 1.6, 0xc23c26, 12); } u.add(k.mesh()); hit(u, 'well', 6, 44, 5, -2560, 66, z0 + 3); hit(u, 'well', 6, 44, 5, -2196, 66, z0 + 3); hit(u, 'aquifer', 380, 26, 3, -2350, 62, z0 + 2); hit(u, 'claylens', 500, 6, 3, -2380, 45, z0 + 2);
  const L = (t, x, y, s = 1) => worldTag(scene, t, x, y, z0 + 5, { under: true, far: 800, k: .8 * s }); L('補注湖', -2350, 92); L('入滲：水穿過礫石慢慢往下', -2318, 74.5); L('地下水面', -2398, 61); L('第一含水層（礫石與砂）', -2350, 53.5); L('黏土與粉土阻水層', -2310, 46.5); L('較深含水層', -2385, 36); L('← 流向沿海平原', -2505, 53); L('監測井', -2196, 91);
}

/* ================= 雨：豐水期在人工湖一帶下雨 ================= */
export const rain = { v: 0, want: 0 };
function buildRain(scene, Q) {
  const N = Q.low ? 700 : 2200, r = rng(12), P = new Float32Array(N * 6), T = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = [r() * 160 - 80, r() * 90 - 45, r() * 160 - 80]; P.set([...a, ...a], i * 6); T[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uV: { value: 0 }, uC: { value: new V3() } }, vertexShader: 'attribute float aT;uniform float uTime;uniform vec3 uC;varying float t;void main(){t=aT;vec3 p=position;p.y-=uTime*70.;p=mod(p-uC+vec3(80.,45.,80.),vec3(160.,90.,160.))-vec3(80.,45.,80.)+uC;p.y+=aT*2.6;p.x+=aT*.35;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying float t;uniform float uV;void main(){gl_FragColor=vec4(.82,.92,.96,uV*.34*t);}' })); m.frustumCulled = false; m.renderOrder = 15; scene.add(m);
  anim.push((t, dt, cam) => { rain.v += (rain.want * U.uSeason.value - rain.v) * Math.min(1, dt * 1.2); m.visible = rain.v > .02; m.material.uniforms.uV.value = rain.v; m.material.uniforms.uC.value.copy(cam.position); });
}
