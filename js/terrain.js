import * as THREE from 'three';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const bin = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return new Int16Array(await r.arrayBuffer()); };

/** 共用 uniform：所有材質讀同一份，切換剖面、季節、風只需改一處 */
export const U = {
  uTime: { value: 0 }, uX: { value: 0 }, uSeason: { value: 1 }, uSun: { value: new THREE.Vector3(.5, .7, .4) },
  uW: { value: new THREE.Vector4() }, uPit: { value: new THREE.Vector4(-34, 352, -60, 58) }, uPit2: { value: new THREE.Vector4(-2690, -2142, 215, 374) }, uNoise: { value: null }
};
export const G = {}; // 地理資料與查詢函式

export async function loadGeo(onStep) {
  const [geo, near, far, mj, mh, imgM] = await Promise.all([fetch('./data/geo.json').then(r => r.json()), bin('./data/near.bin'), bin('./data/far.bin'), fetch('./data/macro.json').then(r => r.json()), bin('./data/macro.bin'), loadImg('./data/macro.jpg')]);
  onStep?.('高程資料');
  const [imgN, imgF, imgG] = await Promise.all(['near.jpg', 'far.jpg', 'gravel.png'].map(f => loadImg('./data/' + f)));
  onStep?.('衛星影像');
  Object.assign(G, geo); G.macro = mj; G.hm = mh; G.imgM = imgM; G.hn = Float32Array.from(near, v => v / geo.near.k); G.hf = Float32Array.from(far, v => v / geo.far.k); G.img = { near: imgN, far: imgF, gravel: imgG };
  const grid = (h, g) => (x, z) => {
    const u = clamp((x - g.x0) / (g.x1 - g.x0) * (g.nx - 1), 0, g.nx - 1.001), v = clamp((z - g.z0) / (g.z1 - g.z0) * (g.nz - 1), 0, g.nz - 1.001);
    const a = u | 0, b = v | 0, f = u - a, k = v - b, i = b * g.nx + a; return lerp(lerp(h[i], h[i + 1], f), lerp(h[i + g.nx], h[i + g.nx + 1], f), k);
  };
  const N = geo.near; G.nearH = grid(G.hn, N); G.farH = grid(G.hf, geo.far);
  G.inNear = (x, z) => x > N.x0 && x < N.x1 && z > N.z0 && z < N.z1;
  G.H = (x, z) => G.inNear(x, z) ? G.nearH(x, z) : G.farH(x, z);
  // 渠道弧長參數化：C(s, off) → 位置、切線
  const c = geo.canal; G.step = geo.canalLen / (c.length - 1); G.TUN = geo.tunnelLen;
  G.C = (s, off = 0) => {
    const t = clamp(s / G.step, 0, c.length - 1.001), i = t | 0, f = t - i, a = c[i], b = c[i + 1], p = c[Math.max(0, i - 1)], q = c[Math.min(c.length - 1, i + 2)];
    let tx = lerp(b[0] - p[0], q[0] - a[0], f), tz = lerp(b[1] - p[1], q[1] - a[1], f); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    return { x: lerp(a[0], b[0], f) - tz * off, z: lerp(a[1], b[1], f) + tx * off, y: lerp(a[2], b[2], f), tx, tz, covered: a[3] };
  };
  const w = geo.weir; U.uW.value.set(w.x, w.z, w.ux, w.uz);
  G.W = (u, v) => [w.x + u * w.ux + v * w.uz, w.z + u * w.uz - v * w.ux]; // 堰軸座標 → 世界
  G.toW = (x, z) => [(x - w.x) * w.ux + (z - w.z) * w.uz, (x - w.x) * w.uz - (z - w.z) * w.ux];
  // 空間格網加速最近距離
  const cell = 40, map = new Map(); const add = (x, z, k) => { const id = Math.floor(x / cell) + ',' + Math.floor(z / cell); (map.get(id) || map.set(id, []).get(id)).push([x, z, k]); };
  c.forEach((p, i) => add(p[0], p[1], i)); G.canalDist = (x, z) => { let d = 1e9, k = -1; const a = Math.floor(x / cell), b = Math.floor(z / cell); for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const p of map.get((a + i) + ',' + (b + j)) || []) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < d) { d = q; k = p[2]; } } return [Math.sqrt(d), k]; };
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 604; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(imgN, 0, 0, 1024, 604); const px = cx.getImageData(0, 0, 1024, 604).data;
  G.color = (x, z) => { const i = (clamp(Math.round((z - N.z0) / (N.z1 - N.z0) * 603), 0, 603) * 1024 + clamp(Math.round((x - N.x0) / (N.x1 - N.x0) * 1023), 0, 1023)) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  cv.width = N.nx; cv.height = N.nz; cx.drawImage(imgG, 0, 0); const gx = cx.getImageData(0, 0, N.nx, N.nz).data;
  G.gravelAt = (x, z) => gx[(clamp(Math.round((z - N.z0) / (N.z1 - N.z0) * (N.nz - 1)), 0, N.nz - 1) * N.nx + clamp(Math.round((x - N.x0) / (N.x1 - N.x0) * (N.nx - 1)), 0, N.nx - 1)) * 4] / 255;
}

/** 整地：r 內壓平到 y，r→r*1.8 漸變 */
export function flatten(x, z, r, y) {
  const N = G.near, dx = (N.x1 - N.x0) / (N.nx - 1), dz = (N.z1 - N.z0) / (N.nz - 1), R = r * 1.9;
  for (let j = Math.floor((z - R - N.z0) / dz); j <= (z + R - N.z0) / dz + 1; j++)for (let i = Math.floor((x - R - N.x0) / dx); i <= (x + R - N.x0) / dx + 1; i++) {
    const k = j * N.nx + i, d = Math.hypot(N.x0 + i * dx - x, N.z0 + j * dz - z); if (k >= 0 && k < G.hn.length) G.hn[k] = lerp(y, G.hn[k], smooth(r, R, d));
  }
}
/** 渠道兩側下挖，讓砌石渠道能嵌入地面，外側由 apron 補回 */
export function trench() {
  const N = G.near, dx = (N.x1 - N.x0) / (N.nx - 1), dz = (N.z1 - N.z0) / (N.nz - 1);
  for (let j = 0; j < N.nz; j++)for (let i = 0; i < N.nx; i++) { const [d, k] = G.canalDist(N.x0 + i * dx, N.z0 + j * dz); if (d < 34 && k * G.step > G.TUN + 4) { const q = j * N.nx + i; G.hn[q] = Math.min(G.hn[q], lerp(G.canal[k][2] - 3.4, G.hn[q], smooth(16, 33, d))); } }
}

function noiseTex() {
  const n = 256, r = rng(11), d = new Uint8Array(n * n * 4), oct = [8, 16, 32, 64, 128];
  const lat = oct.map(o => Array.from({ length: 4 }, () => Float32Array.from({ length: o * o }, r)));
  for (let y = 0; y < n; y++)for (let x = 0; x < n; x++)for (let c = 0; c < 4; c++) { let v = 0, a = .5, s = 0; oct.forEach((o, k) => { const u = x / n * o, w = y / n * o, i = u | 0, j = w | 0, f = smooth(0, 1, u - i), g = smooth(0, 1, w - j), L = lat[k][c], i2 = (i + 1) % o, j2 = (j + 1) % o; v += a * lerp(lerp(L[j * o + i], L[j * o + i2], f), lerp(L[j2 * o + i], L[j2 * o + i2], f), g); s += a; a *= .62; }); d[(y * n + x) * 4 + c] = v / s * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const tex = (img, srgb = true) => { const t = new THREE.Texture(img); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t; };

export const PIT = `
uniform float uX; uniform vec4 uW; uniform vec4 uPit; uniform vec4 uPit2;
vec2 wUV(vec2 p){vec2 d=p-uW.xy;return vec2(dot(d,uW.zw),d.x*uW.w-d.y*uW.z);}
float inPit(vec2 p){vec2 q=wUV(p);float r=smoothstep(0.,.08,uX*1.25-abs(q.x-100.)/330.);
 float b=step(uPit2.x,p.x)*step(p.x,uPit2.y)*step(uPit2.z,p.y)*step(p.y,uPit2.w)*step(.5,uX);
 return max(b,step(uPit.x,q.x)*step(q.x,uPit.y)*step(uPit.z,q.y)*step(q.y,uPit.w)*step(.5,r));}`;

export function buildTerrain(scene, Q) {
  U.uNoise.value = noiseTex(); const N = G.near, F = G.far, group = new THREE.Group(); scene.add(group);
  const mat = new THREE.MeshLambertMaterial({ map: tex(G.img.near) }); const grav = tex(G.img.gravel, false);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uX: U.uX, uW: U.uW, uPit: U.uPit, uPit2: U.uPit2, uNoise: U.uNoise, uGravel: { value: grav }, uSeason: U.uSeason });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCor;varying float vCor;varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCor=aCor;vWP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCor;varying vec3 vWP;uniform sampler2D uNoise,uGravel;uniform float uSeason;' + PIT)
      .replace('#include <map_fragment>', `
      if(inPit(vWP.xz)>.5)discard;
      vec3 sat=texture2D(map,vMapUv).rgb;float g=smoothstep(.2,.75,texture2D(uGravel,vMapUv).r);
      vec4 a=texture2D(uNoise,vWP.xz/410.),b=texture2D(uNoise,vWP.zx/63.),c=texture2D(uNoise,vWP.xz/9.3),e=texture2D(uNoise,vWP.zx/2.7);
      float dist=length(cameraPosition-vWP);float nf=1.-smoothstep(150.,900.,dist);
      float lum=dot(sat,vec3(.3,.59,.11));
      float forest=smoothstep(.0,.035,sat.g-sat.r)*(1.-smoothstep(.10,.2,lum));sat*=mix(vec3(1.),vec3(1.35,1.08,.62),forest);
      vec3 grass=mix(vec3(.10,.17,.045),vec3(.26,.30,.09),b.r*.6+c.g*.5);
      vec3 soil=mix(sat*1.15,mix(sat,grass,.62),smoothstep(.0,.05,sat.g-sat.r+.02));
      vec3 col=mix(sat,soil,nf*.85);
      col*=.62+.42*a.r+.36*b.g+nf*(.55*(c.r-.5)+.5*(e.r-.5));
      col*=1.+forest*(1.-nf*.6)*(1.-smoothstep(1500.,5000.,dist))*((texture2D(uNoise,vWP.xz/37.).b-.5)*1.5+(texture2D(uNoise,vWP.zx/17.).r-.5)*1.);
      float peb=smoothstep(.42,.62,c.b)*.5+smoothstep(.45,.6,e.g)*.5;
      vec3 gc=mix(vec3(.19,.185,.165),vec3(.47,.455,.41),peb*.65+b.b*.35);gc=mix(gc,sat*1.35,.35+.3*(1.-nf));
      gc*=mix(1.,.86,uSeason);
      col=mix(col,gc,g);
      float al=mix(1.,.2+.8*smoothstep(13.,42.,vCor),uX);
      diffuseColor=vec4(col,al);`);
  };
  mat.customProgramCacheKey = () => 'terrain';
  // 近景網格
  const st = Q.low ? 2 : 1, nx = Math.floor((N.nx - 1) / st) + 1, nz = Math.floor((N.nz - 1) / st) + 1, dx = (N.x1 - N.x0) / (N.nx - 1), dz = (N.z1 - N.z0) / (N.nz - 1);
  const cor = (x, z) => { let d = G.canalDist(x, z)[0]; for (let i = 0; i < G.gallery.length; i += 3) d = Math.min(d, Math.hypot(G.gallery[i][0] - x, G.gallery[i][1] - z)); return Math.min(d, 80); };
  // 分塊以利視錐剔除
  const T = 4, tx = Math.ceil((nx - 1) / T), tz = Math.ceil((nz - 1) / T);
  const nrm = (i, j) => { const h = (a, b) => G.hn[clamp(b, 0, N.nz - 1) * N.nx + clamp(a, 0, N.nx - 1)]; const n = new THREE.Vector3(h(i - 1, j) - h(i + 1, j), 2 * dx, h(i, j - 1) - h(i, j + 1)); return n.normalize(); };
  for (let a = 0; a < T; a++)for (let b = 0; b < T; b++) {
    const i0 = a * tx, i1 = Math.min(nx - 1, i0 + tx), j0 = b * tz, j1 = Math.min(nz - 1, j0 + tz), w = i1 - i0 + 1, h = j1 - j0 + 1, P = [], Nn = [], UV = [], C = [], I = [];
    const put = (i, j, drop) => { const gi = Math.min(N.nx - 1, i * st), gj = Math.min(N.nz - 1, j * st), x = N.x0 + gi * dx, z = N.z0 + gj * dz; P.push(x, G.hn[gj * N.nx + gi] - drop, z); const n = nrm(gi, gj); Nn.push(n.x, n.y, n.z); UV.push((x - N.x0) / (N.x1 - N.x0), (z - N.z0) / (N.z1 - N.z0)); C.push(cor(x, z)); };
    for (let j = j0; j <= j1; j++)for (let i = i0; i <= i1; i++)put(i, j, 0);
    for (let j = 0; j < h - 1; j++)for (let i = 0; i < w - 1; i++) { const k = j * w + i; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const skirt = (list) => { const s = P.length / 3; list.forEach(([i, j]) => { put(i, j, 0); put(i, j, 90); }); for (let k = 0; k < list.length - 1; k++) { const q = s + k * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q, q + 2, q + 1, q + 2, q + 3, q + 1); } };
    const R = (n, f) => Array.from({ length: n }, (_, k) => f(k));
    if (a === 0) skirt(R(h, k => [i0, j0 + k])); if (a === T - 1) skirt(R(h, k => [i1, j0 + k])); if (b === 0) skirt(R(w, k => [i0 + k, j0])); if (b === T - 1) skirt(R(w, k => [i0 + k, j1]));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aCor', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; group.add(m);
  }
  G.terrainMat = mat;
  // 遠景（大武山系）
  const P = [], UV = [], I = [], Nn = []; const fx = (F.x1 - F.x0) / (F.nx - 1), fz = (F.z1 - F.z0) / (F.nz - 1), hh = (i, j) => G.hf[clamp(j, 0, F.nz - 1) * F.nx + clamp(i, 0, F.nx - 1)];
  for (let j = 0; j < F.nz; j++)for (let i = 0; i < F.nx; i++) { const x = F.x0 + i * fx, z = F.z0 + j * fz; const inn = x > N.x0 + 20 && x < N.x1 - 20 && z > N.z0 + 20 && z < N.z1 - 20; P.push(x, hh(i, j) - (inn ? 85 : 0), z); UV.push(i / (F.nx - 1), j / (F.nz - 1)); const n = new THREE.Vector3(hh(i - 1, j) - hh(i + 1, j), 2 * fx, hh(i, j - 1) - hh(i, j + 1)).normalize(); Nn.push(n.x, n.y, n.z); }
  for (let j = 0; j < F.nz - 1; j++)for (let i = 0; i < F.nx - 1; i++) { const k = j * F.nx + i; I.push(k, k + F.nx, k + 1, k + 1, k + F.nx, k + F.nx + 1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); fg.setIndex(I);
  const fm = new THREE.MeshLambertMaterial({ map: tex(G.img.far) }); fm.onBeforeCompile = s => { s.uniforms.uNoise = U.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform sampler2D uNoise;').replace('#include <map_fragment>', 'vec3 sat=texture2D(map,vMapUv).rgb;sat*=mix(vec3(1.),vec3(1.35,1.08,.62),smoothstep(.0,.035,sat.g-sat.r)*(1.-smoothstep(.10,.2,dot(sat,vec3(.3,.59,.11)))));diffuseColor.rgb=sat*(.62+.42*texture2D(uNoise,vWP.xz/410.).r+.36*texture2D(uNoise,vWP.zx/63.).g);'); };
  group.add(new THREE.Mesh(fg, fm));
  const plain = new THREE.Mesh(new THREE.CircleGeometry(60000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4d5f45 })); plain.position.y = -40; group.add(plain);
  return group;
}

/** 以地形材質鋪回的護岸（offsets 逐點橫向偏移，y 函式決定高程） */
export function apron(pts) { // pts: rows of [x,y,z]
  const w = pts[0].length, P = [], UV = [], C = [], I = [], N = G.near;
  for (const row of pts) for (const p of row) { P.push(...p); UV.push((p[0] - N.x0) / (N.x1 - N.x0), (p[2] - N.z0) / (N.z1 - N.z0)); C.push(0); }
  for (let j = 0; j < pts.length - 1; j++)for (let i = 0; i < w - 1; i++) { const k = j * w + i; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aCor', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++)up += n.getY(i); if (up < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, G.terrainMat); m.receiveShadow = true; m.renderOrder = 1; return m;
}

/** 水體動態著色器（河、渠、廊道共用） */
export function waterMat(o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: U.uTime, uX: U.uX, uW: U.uW, uPit: U.uPit, uPit2: U.uPit2, uNoise: U.uNoise, uSun: U.uSun, uSeason: U.uSeason, cD: { value: new THREE.Color(o.deep ?? 0x0c4a52) }, cS: { value: new THREE.Color(o.shallow ?? 0x4f9c93) }, uSpeed: { value: o.speed ?? 1 }, uFoam: { value: o.foam ?? .2 }, uAlpha: { value: o.alpha ?? .85 }, uLevel: { value: 0 }, uDrop: { value: o.drop ?? 0 }, uScale: { value: o.scale ?? 1 }, uRiver: { value: o.river ? 1 : 0 }, uGlow: { value: o.glow ?? 0 }, uCut: { value: o.cut ?? 0 }, uDry: { value: o.dry ?? .2 }, uCalm: { value: o.calm ?? 0 } },
    vertexShader: `uniform float uSeason,uDrop,uLevel;varying vec2 vUv2;varying vec3 vWP;
#include <fog_pars_vertex>
void main(){vUv2=uv;vec4 w=modelMatrix*vec4(position,1.);w.y-=(1.-uSeason)*uDrop-uLevel;vWP=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uTime,uSpeed,uFoam,uAlpha,uScale,uRiver,uSeason,uGlow,uCut,uDry,uCalm;uniform vec3 cD,cS,uSun;uniform sampler2D uNoise;varying vec2 vUv2;varying vec3 vWP;
${PIT}
#include <fog_pars_fragment>
void main(){
 if(uCut>.5&&inPit(vWP.xz)>.5)discard;
 vec2 f=vec2(vUv2.x*uScale,vUv2.y*uScale*.36);float t=uTime*uSpeed;
 vec4 a=texture2D(uNoise,f/23.+vec2(0.,-t*.016)),b=texture2D(uNoise,f/9.7+vec2(.3,-t*.034)),c=texture2D(uNoise,vec2(f.x*.93+f.y*.2,f.y)/4.3+vec2(.7,-t*.07));
 float h=a.r*.5+b.g*.32+c.b*.18;vec3 n=normalize(vec3((a.g-.5)*.55+(b.r-.5)*.6+(c.r-.5)*.4,1.+uCalm*3.5,(a.b-.5)*.55+(b.b-.5)*.6+(c.g-.5)*.4));
 vec3 V=normalize(cameraPosition-vWP);float fr=.04+.96*pow(1.-max(dot(n,V),0.),4.);
 vec3 R=reflect(-V,n);vec3 sky=mix(vec3(.62,.74,.78),vec3(.20,.42,.62),clamp(R.y,0.,1.));
 float e=abs(vUv2.x)/max(.001,1.);
 vec3 col=mix(cS,cD,smoothstep(.25,.75,h));col=mix(col,sky,fr*.7);
 float sp=pow(max(dot(R,normalize(uSun)),0.),90.);col+=vec3(1.,.95,.82)*sp*.9;
 float foam=smoothstep(.60,.74,b.r*.55+c.g*.45+uFoam*.12)*uFoam;col=mix(col,vec3(.9,.95,.94),foam);
 float al=uAlpha;
 if(uRiver>.5){float w=mix(uDry,.98,uSeason)+(a.r-.5)*.5;al*=1.-smoothstep(w-.18,w,abs(vUv2.x)/17.);al*=mix(.7,1.,uSeason);if(inPit(vWP.xz)>.5)al*=.16;}
 col+=uGlow*cS*.6;
 gl_FragColor=vec4(col,al);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`
  });
}
/** 沿中心線生成水帶：rows=[{x,y,z,tx,tz}], hw 半寬 */
export function ribbon(rows, hw, mat, uw) {
  const P = [], UV = [], I = []; let s = 0; const M = 4;
  rows.forEach((r, i) => { if (i) s += Math.hypot(r.x - rows[i - 1].x, r.z - rows[i - 1].z); const l = r.hl ?? -hw, h = r.hr ?? hw; for (let k = 0; k <= M; k++) { const o = lerp(l, h, k / M); P.push(r.x - r.tz * o, r.y, r.z + r.tx * o); UV.push(uw ? lerp(-uw, uw, k / M) : o, s); } });
  for (let j = 0; j < rows.length - 1; j++)for (let k = 0; k < M; k++) { const q = j * (M + 1) + k; I.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; return m;
}
export function rowsOf(pts) { return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; return { x: p[0], y: p[2], z: p[1], tx: tx / l, tz: tz / l }; }); }
