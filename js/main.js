import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { G, U, loadGeo, flatten, trench, buildTerrain, clamp, lerp, smooth } from './terrain.js';
import { hits, anim, xrayOnly, buildCanal, buildWeir, buildRivers, buildBridge, buildSites, buildLife } from './structures.js';
import { buildPeople, people } from './people.js';
import { STATIONS, PEOPLE, ITEMS, FACTS, FACILITIES, GROUPS, TIMELINE } from './data.js';
import { carveLake, inLake, buildLake, rain } from './lake.js';
import { M, buildBasin, elevM } from './basin.js';
import { sim, step, reset, cycleHTML, verdict, draw as drawCycle, drawJars } from './cycle.js';
import { Flight } from './tour.js';
import { sound, voice } from './audio.js';
import { store, save, initLearn, openLearn, quizHTML, bindQuiz, esc } from './learn.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const coarse = matchMedia('(pointer:coarse)').matches, qs = new URLSearchParams(location.search);
const Q = { low: qs.get('q') ? qs.get('q') === 'low' : coarse || innerWidth < 820 || (navigator.deviceMemory || 8) < 4 };
const S = { mode: 'free', view: 'surface', season: 1, month: 8, i: -1, playing: false, line: 0, started: false, lastTouch: -99, flow: 25, macro: false, tab: 'cycle', prof: 'canal' };
const load = p => { const e = $('#intro .load i'); e.style.setProperty('--p', p + '%'); };

/* ---------- 場景 ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: !Q.low, powerPreference: 'high-performance', preserveDrawingBuffer: false }); }
catch { $('#intro .load span').textContent = '這台裝置無法啟用 WebGL 2。請更新瀏覽器，或開啟硬體加速後再試一次。'; throw new Error('no webgl'); }
let dpr = Math.min(devicePixelRatio, Q.low ? 1.5 : 2);
renderer.setPixelRatio(dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = !Q.low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 2, 42000), ctl = new OrbitControls(cam, renderer.domElement);
Object.assign(ctl, { enableDamping: true, dampingFactor: .08, minDistance: 7, maxDistance: 7500, maxPolarAngle: 1.53, zoomToCursor: true, rotateSpeed: .6 });
const hazeS = new THREE.Color(0xb9d0d4), hazeU = new THREE.Color(0x4d6a70); scene.fog = new THREE.FogExp2(hazeS.clone(), .00006);
const sunDir = new THREE.Vector3(-.52, .62, .58).normalize(); U.uSun.value.copy(sunDir);
const sun = new THREE.DirectionalLight(0xfff0d6, 3.1), hemi = new THREE.HemisphereLight(0xcfe6f2, 0x6f6a4c, 1.75); scene.add(sun, sun.target, hemi);
if (!Q.low) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { near: 10, far: 1600 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .6; }
const sky = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uSun: U.uSun, uX: U.uX, uHz: { value: hazeS.clone().convertLinearToSRGB() } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform float uTime,uX;uniform vec3 uSun,uHz;uniform sampler2D uNoise;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(vec3(.60,.74,.78),vec3(.13,.34,.62),pow(h,.55));float s=max(dot(n,normalize(uSun)),0.);c+=vec3(1.,.8,.5)*(pow(s,900.)*4.+pow(s,10.)*.14);
 vec2 p=n.xz/(n.y+.14);float k=texture2D(uNoise,p*.10+uTime*.0011).r*.6+texture2D(uNoise,p*.31+uTime*.002).g*.3+texture2D(uNoise,p*.9).b*.1;float cl=smoothstep(.50,.72,k)*smoothstep(.02,.2,n.y);c=mix(c,mix(vec3(.72,.78,.82),vec3(1.),smoothstep(.5,.8,k)),cl*.82);c=mix(c,vec3(.13,.24,.27),uX*.72);gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=mix(uHz,gl_FragColor.rgb,smoothstep(-.01,.16,n.y));}` })); scene.add(sky);
const flight = new Flight(cam, ctl);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 58 : 48; cam.setViewOffset(w, h, 0, Math.round(h * (w <= 820 ? .11 : .075)), w, h); cam.updateProjectionMatrix(); document.documentElement.style.setProperty('--nh', $('#narr').offsetHeight + 'px'); }
addEventListener('resize', resize);
new ResizeObserver(() => document.documentElement.style.setProperty('--nh', $('#narr').offsetHeight + 'px')).observe($('#narr'));

/* ---------- 啟動 ---------- */
let segs = [];
const nap = () => new Promise(r => setTimeout(r, 0));
async function boot() {
  resize(); load(12); await loadGeo(() => load(30)); load(45); await nap();
  const y0 = G.H(1046, 92); flatten(1050, 90, 27, y0); const e = G.C(G.canalLen); flatten(e.x, e.z, 26, 87.6); flatten(-1672, 30, 14, 87.9); flatten(e.x - 4, e.z + 44, 14, 87.8); carveLake();
  const base = G.hn.slice(), N = G.near; const nearH = G.nearH; trench(); const dug = G.hn; // ground = 完成面；H = 實際網格
  G.ground = (x, z) => { G.hn = base; const y = nearHOf(base, x, z); G.hn = dug; return y; };
  function nearHOf(h, x, z) { if (!G.inNear(x, z)) return G.farH(x, z); const u = clamp((x - N.x0) / (N.x1 - N.x0) * (N.nx - 1), 0, N.nx - 1.001), v = clamp((z - N.z0) / (N.z1 - N.z0) * (N.nz - 1), 0, N.nz - 1.001), a = u | 0, b = v | 0, f = u - a, k = v - b, i = b * N.nx + a; return lerp(lerp(h[i], h[i + 1], f), lerp(h[i + N.nx], h[i + N.nx + 1], f), k); }
  segs = STATIONS.filter(s => s.view === 'surface').map(s => [flight.pt(s.cam), flight.pt(s.tgt)]).filter(s => s[0].y < 200).map(s => s.map(v => v.toArray()));
  const pads = [[1050, 90, 27], [e.x, e.z, 21], [-1672, 30, 13], [e.x - 4, e.z + 44, 14], ...G.gallery.filter((_, i) => i % 8 === 0).map(p => [p[0], p[1], 5]), [...G.W(-13, -22), 14], [...G.W(0, 4), 10], [...G.W(328, 4), 10]];
  const clear = (x, z, r) => { if (inLake(x, z, r)) return true; if (Math.hypot(x + 1995, z - 133) < 24 + r || Math.hypot(x + 2168, z - 116) < 18 + r) return true; for (const p of pads) if (Math.hypot(x - p[0], z - p[1]) < p[2] + r) return true; for (const [a, b] of segs) { const dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), -.1, 1.05); if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < 9 + 20 * Math.sin(Math.PI * clamp(t, 0, 1)) * .5 + r) return true; } const [bx, bz] = G.bridge[0], [cx, cz] = G.bridge.at(-1), t = clamp(((x - bx) * (cx - bx) + (z - bz) * (cz - bz)) / ((cx - bx) ** 2 + (cz - bz) ** 2), -.1, 1.1); return Math.hypot(bx + (cx - bx) * t - x, bz + (cz - bz) * t - z) < 9 + r; };
  buildTerrain(scene, Q); load(60); await nap(); buildRivers(scene); buildCanal(scene); buildWeir(scene, Q); load(72); await nap(); buildBridge(scene); buildSites(scene); buildLake(scene, Q); load(84); await nap(); buildLife(scene, Q, clear); buildPeople(scene); load(95); await nap();
  if (Q.low) scene.traverse(o => { o.castShadow = false; });
  xrayOnly.forEach(o => o.visible = false); cam.position.set(...PANO[0]); ctl.target.set(...PANO[1]); ctl.update(); initUI(); renderer.compile(scene, cam); renderer.setAnimationLoop(loop); load(100);
  $('#intro .load').hidden = true; $('#intro .go').hidden = false; $('#goAuto').focus({ preventScroll: true });
}
const PANO = [[-3100, 820, 1750], [350, 120, -120]];

/* ---------- 模式切換 ---------- */
const press = (sel, key, v) => $$(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === String(v))));
function setView(v) {
  if (v === 'macro') { if (!S.macro) world(true); return; } if (S.macro) { world(false, () => { setView(v); if (v === 'surface') { const p = flight.station(STATIONS.findIndex(s => s.id === 'lake')); flight.to(p.c, p.t); $('#nText').textContent = '回到一比一的地表實景，眼前是大潮州人工湖。'; } }); return; }
  if (v === 'under' && S.view !== 'under' && !flight.busy && S.started) peek();
  S.view = v; flight.under = v === 'under'; press('[data-view]', 'view', v); document.body.classList.toggle('under', v === 'under'); xrayOnly.forEach(o => o.visible = true); window.gsap.killTweensOf(U.uX); window.gsap.to(U.uX, { value: v === 'under' ? 1 : 0, duration: 1.5, ease: 'power1.inOut', onComplete: () => { if (S.view !== 'under') xrayOnly.forEach(o => o.visible = false); } });
}
/** 手動切到剖面時，若附近沒有剖面可看，就飛到最近的一處（堰堤或人工湖） */
function peek() { const t = ctl.target, w = G.W(150, 0), dw = Math.hypot(t.x - w[0], t.z - w[1]), dl = Math.hypot(t.x + 2350, t.z - 215); if (Math.min(dw, dl) < 420 || (t.x > -1500 && t.x < 1000 && S.i >= 0)) return; const p = flight.station(STATIONS.findIndex(s => s.id === (dl < dw ? 'bank' : 'gallery'))); flight.to(p.c, p.t); $('#nText').textContent = dl < dw ? '地下剖面：人工湖的水穿過礫石，慢慢補進含水層。' : '地下剖面：河床下的伏流水，經過砂礫石過濾後流進集水廊道。'; }
/** 在 1:1 地景與流域沙盤之間切換 */
let nav = 0;
function world(on, then) {
  const my = ++nav; flight.stop(); $('#tip').hidden = true; if (on && S.view === 'under') { S.view = 'surface'; flight.under = false; document.body.classList.remove('under'); window.gsap.killTweensOf(U.uX); U.uX.value = 0; xrayOnly.forEach(o => o.visible = false); } $('#fade').classList.add('on');
  setTimeout(() => {
    if (my !== nav) return; S.macro = on; document.body.classList.toggle('macro', on);
    if (on) { buildBasin(sky); M.cam = cam; flight.world = M; Object.assign(ctl, { minDistance: 40, maxDistance: 900 }); ctl.maxPolarAngle = 1.45; cam.position.set(60, 520, 420); ctl.target.set(-120, 0, -110); press('[data-view]', 'view', 'macro'); setTab('basin'); }
    else { flight.world = null; Object.assign(ctl, { minDistance: 7, maxDistance: 7500 }); ctl.maxPolarAngle = 1.53; cam.position.set(-3300, 1500, 1500); ctl.target.set(-1900, 80, 60); press('[data-view]', 'view', S.view); if (S.tab === 'basin') setTab('cycle'); }
    flight.base = null; ctl.update(); setTimeout(() => { $('#fade').classList.remove('on'); if (my !== nav) return; if (then) then(); else if (on) { const p = flight.station(STATIONS.findIndex(s => s.view === 'macro')); flight.to(p.c, p.t); $('#nText').textContent = '流域全景：柱子越高，代表最大取水能量越大。點選柱子或標籤看說明。'; } else flight.to(new THREE.Vector3(...PANO[0]), new THREE.Vector3(...PANO[1])); }, 60);
  }, 470);
}
function setTab(t) { S.tab = t; $$('[data-dash]').forEach(b => b.setAttribute('aria-selected', b.dataset.dash === t)); $$('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== t); }
const seasonOf = m => m >= 6 && m <= 9 ? 1 : m === 5 || m === 10 ? .5 : 0;
function setMonth(m) { S.month = m; const v = seasonOf(m); S.season = v; press('[data-season]', 'season', v); window.gsap.killTweensOf(U.uSeason); window.gsap.to(U.uSeason, { value: v, duration: 2.2, ease: 'power1.inOut' }); $$('.seasonTag').forEach(e => e.textContent = `${m} 月．${v === 1 ? '豐水期' : v ? '過渡期' : '枯水期'}`); $('#vSay').textContent = v === 1 ? '人工湖收集洪水與降雨，把水存進地下（補注為情境值）。' : v ? '水量逐漸轉換，存與取同時調整。' : '河床表面乾涸，地下集水廊道仍穩定出水；黑線是約 2 萬噸的每日基本出水。'; $('#dash').classList.toggle('dry', v < 1); }
function setMode(m) { S.mode = m; press('[data-mode]', 'mode', m); if (m === 'auto') { if (S.i < 0) goto(0); else play(); } else pause(); }

/* ---------- 導覽 ---------- */
function goto(i, card) {
  i = (i + STATIONS.length) % STATIONS.length; voice.stop(); closeCard(); S.i = i; S.line = 0; const s = STATIONS[i], mac = s.view === 'macro'; nav++; $('#fade').classList.remove('on'); rain.want = s.rain ? 1 : 0; if (s.season && S.season < 1) setMonth(s.season); if (G.era !== (s.era || 'fixed')) G.setEra(s.era || 'fixed'); if (s.id === 'lake' || s.id === 'bank' || mac) S.prof = 'basin'; else S.prof = 'canal';
  $('#nNo').textContent = `${i + 1}／${STATIONS.length}`; $('#nName').textContent = s.name; $('#nText').textContent = `正在飛往「${s.short}」…`; $('#nProg').style.width = '0'; toolBtn(s); renderStations();
  const p = flight.station(i); S.playing = S.mode === 'auto'; playIcon();
  const go = () => { if (S.i !== i) return; if (!mac && s.view !== S.view) setView(s.view); flight.to(p.c, p.t, () => { store.visited[s.id] = 1; save(); renderStations(); $('#nText').textContent = s.say[0]; if (S.mode === 'auto' && S.playing) narrate(); if (card) showQuiz(); }); };
  if (mac !== S.macro) world(mac, go); else { flight.stop(); flight.busy = true; go(); }
}
function toolBtn(s) { const b = $('#nGate'); b.hidden = !s.tool; if (s.tool) { b.children[0].textContent = s.tool[1]; b.children[1].textContent = s.tool[2]; b.setAttribute('aria-label', s.tool[1]); } }
const openTool = () => { const t = STATIONS[S.i]?.tool; if (t) TOOLS[t[0]](); };
/** 導覽詞逐句提示：季節、時期與運鏡 */
function cue(s, k) { const c = s.cue?.[k]; if (c?.m && c.m !== S.month) setMonth(c.m); if (c?.era) G.setEra(c.era); const q = s.shot?.[k]; if (q && S.mode === 'auto' && S.playing && !flight.busy) { const f = innerWidth / innerHeight < .8 ? 1.35 : 1, t = flight.pt(q[1]), p = flight.pt(q[0]).sub(t).multiplyScalar(f).add(t); flight.to(p, t, null, false, true); } }
async function narrate() {
  const i = S.i, s = STATIONS[i]; S.playing = true; playIcon(); const ok = await voice.say(s.say, S.line, k => { S.line = k; $('#nText').textContent = s.say[k]; cue(s, k); $('#nProg').style.width = (k + 1) / s.say.length * 100 + '%'; }); if (!ok || S.i !== i) return;
  if (S.mode === 'auto' && S.playing) { await new Promise(r => setTimeout(r, 1200)); if (S.i !== i || !S.playing || S.mode !== 'auto') return; if (!$('#card').hidden || !$('#learn').hidden) { S.line = 0; S.playing = false; playIcon(); return; } if (i < STATIONS.length - 1) goto(i + 1); else { S.line = 0; S.playing = false; playIcon(); openLearn('act'); } } else { S.line = 0; S.playing = false; playIcon(); }
}
function play() { if (S.i < 0) return goto(0); S.playing = true; playIcon(); if (!flight.busy) narrate(); }
function pause() { S.playing = false; voice.stop(); playIcon(); }
const playIcon = () => { $('#nPlayI').setAttribute('href', S.playing ? '#i-pause' : '#i-play'); $('#nPlay').setAttribute('aria-label', S.playing ? '暫停解說' : '播放解說'); };
function pano() { pause(); S.mode = 'free'; press('[data-mode]', 'mode', 'free'); closeCard(); rain.want = 0; const fly = () => { if (S.view === 'under') setView('surface'); flight.to(new THREE.Vector3(...PANO[0]), new THREE.Vector3(...PANO[1])); }; if (S.macro) world(false, fly); else fly(); $('#nText').textContent = '全景：左側平原是萬隆農場與人工湖，右側山區是二峰圳的水源。點選站點飛往現場，或按「流域全景」看高屏溪。'; }
function renderStations() { $('#stations ol').innerHTML = STATIONS.map((s, i) => `<li><button data-i="${i}" class="${i === S.i ? 'on' : ''} ${store.visited[s.id] ? 'done' : ''}" ${i === S.i ? 'aria-current="step"' : ''}><i>${i + 1}</i>${s.short}</button></li>`).join(''); const on = $('#stations .on'); if (on && $('#stations').scrollWidth > innerWidth) $('#stations').scrollTo({ left: on.offsetLeft - innerWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' }); }

/* ---------- 卡片 ---------- */
function card(html, wide) { clearInterval(S.gt); clearInterval(S.yr); S.cyc = false; $('#card').classList.toggle('wide', !!wide); $('#card .body').innerHTML = html; $('#card').hidden = false; $('#card').scrollTop = 0; $('#card h2')?.setAttribute('id', 'cardT'); }
function closeCard() { $('#card').hidden = true; clearInterval(S.gt); clearInterval(S.yr); S.cyc = false; M.sel = null; }
const hush = () => { if (S.playing) { S.playing = false; playIcon(); } voice.stop(); };
function showRead() { const s = STATIONS[Math.max(0, S.i)]; card(`<h2>${s.name}</h2><div class="facts">${s.facts.map(f => `<div>${f[0]}<b>${f[1]}</b></div>`).join('')}</div><p>${s.read}</p><button class="btn alt" data-r>朗讀這段</button>`); $('[data-r]').onclick = () => { hush(); voice.say(s.read.match(/[^。？！]+[。？！」）]*/g), 0); }; }
function showQuiz() { const id = STATIONS[Math.max(0, S.i)].id; card(quizHTML(id)); bindQuiz($('#card'), id, renderStations); }
function showPerson(id) { const p = PEOPLE.find(x => x.id === id); hush(); card(`<div class="who"><i>${p.name.replace(/^.*的/, '')[0]}</i><div><h2>${p.name}</h2><div class="role">${p.role}</div></div></div><p class="speech">${p.say}</p><div class="opts">${p.qa.map((q, i) => `<button data-a="${i}">${q[0]}</button>`).join('')}${p.gate ? '<button data-g>我來操作閘門！</button>' : ''}</div><p class="note">${p.live ? '丁澈士教授真有其人。以上依公開報導與專案資料改寫為教學對話，並非本人發言。' : '對話為教學情境改寫，並非史料原話。'}</p>`); voice.say([p.say], 0); $$('#card [data-a]').forEach(b => b.onclick = () => { const q = p.qa[b.dataset.a]; $('#card .speech').textContent = q[1]; b.classList.add('seen'); $('#card').scrollTo({ top: 0, behavior: 'smooth' }); voice.say(q[1].match(/[^。？！]+[。？！]*/g), 0); }); const g = $('#card [data-g]'); if (g) g.onclick = showGate; }
function showItem(id) { const it = ITEMS[id]; if (it[2] && !it[1]) return TOOLS[it[2]](); hush(); card(`<h2>${it[0]}</h2><p>${it[1]}</p>${it[2] ? '<button class="btn alt" data-t>打開百年時間軸</button>' : ''}`); const tb = $('#card [data-t]'); if (tb) tb.onclick = () => TOOLS[it[2]](); voice.say([it[1]], 0); }
/* 水銀行模擬 */
function showCycle() {
  hush(); card(cycleHTML, true); S.cyc = true; $('#cyOn').checked = sim.on; $('#cyP').value = sim.pump * 100; $('#cyOn').onchange = e => { sim.on = e.target.checked; }; $('#cyP').oninput = e => { sim.pump = e.target.value / 100; }; $('#cyReset').onclick = reset;
  $$('[data-cs]').forEach(b => b.onclick = () => { stopYr(); setMonth(+b.dataset.cs); }); const stopYr = () => { clearInterval(S.yr); S.yr = 0; const b = $('#cyPlay'); if (b) b.textContent = '播放三年循環'; };
  $('#cyPlay').onclick = e => { if (S.yr) return stopYr(); e.target.textContent = '停止播放'; let n = 0; const tick = () => { setMonth(S.month % 12 + 1); if (++n >= 36) stopYr(); }; tick(); S.yr = setInterval(tick, 900); };
}
function cycTick(t, dt) {
  const cv = $('#cCyc'); if (!cv) return; step(dt * (S.yr ? 1.1 : .45), U.uSeason.value); drawCycle(cv, t, U.uSeason.value, S.month); if ((S.ct = (S.ct || 0) + dt) < .25) return; S.ct = 0;
  $$('[data-cs]').forEach(b => b.setAttribute('aria-pressed', String((S.season === 1 ? '8' : S.season === 0 ? '1' : '') === b.dataset.cs))); const v = verdict(), f = (a, b) => `<div>${a}<b>${b}</b></div>`; $('#cyF').innerHTML = f('水銀行存量', Math.round(sim.L * 100) + '%') + f('收支', sim.in > sim.out * 1.08 ? '存入較多' : sim.in < sim.out * .92 ? '提領較多' : '大致平衡') + f('地面下沉', sim.sub < .3 ? '尚無' : sim.sub < 4 ? '輕微' : sim.sub < 9 ? '持續中' : '明顯') + f('海水入侵', sim.salt < .08 ? '尚無' : sim.salt < .35 ? '開始' : '嚴重'); const j = $('#cyJ'); if (j.textContent !== v[1]) j.textContent = v[1]; j.className = 'judge ' + v[0];
}
/* 百年時間軸 */
function showTime() {
  hush(); card(`<h2>二峰圳百年時間軸</h2><p>點「看當時的剖面」，比較 2016 年受損與 2017 年修復後的集水廊道。</p><ol class="tl">${TIMELINE.map(e => `<li class="${e[3] === 'broken' ? 'bad' : ''}"><time>${e[0]}</time><div><b>${e[1]}</b><span>${e[2]}</span>${e[3] ? `<button data-era="${e[3]}" data-y="${e[0]}">看當時的剖面</button>` : ''}</div></li>`).join('')}</ol>`, true);
  $$('[data-era]').forEach(b => b.onclick = () => { const e = b.dataset.era; closeCard(); G.setEra(e); const p = flight.station(STATIONS.findIndex(s => s.id === 'gallery')); if (S.macro) return world(false, () => { setView('under'); flight.to(p.c, p.t); }); flight.busy = true; setView('under'); flight.to(p.c, p.t); $('#nText').textContent = e === 'broken' ? '2016 年：斜柱被石頭撞斷，砂石塞住廊道，藍色的伏流水幾乎進不來。再打開時間軸，看看 2017 年修復後的樣子。' : `${b.dataset.y} 年：斜柱整齊排列，伏流水順利流進集水廊道。`; });
}
/* 高屏溪設施總表 */
function showBasin(id) {
  hush(); const f = FACILITIES.find(x => x.id === id);
  if (f) { M.sel = id; const g = GROUPS[f.group]; card(`<h2>${f.name}伏流水</h2><div class="facts"><div>分組<b>${g[0]}</b></div><div>${f.group === 'new' || f.group === 'pilot' ? '最大能量' : '同組合計'}<b>約 ${g[1]} 萬噸／日</b></div><div>位置<b>${f.id === 'liling' ? '匯流處' : f.side > 0 ? '左岸' : '右岸'}</b></div></div><p>${f.note}</p><p class="note">位置依行政區與河岸推估；柱高為同組平均的示意。</p><button class="btn alt" data-all>看九座設施總表</button>`); M.sel = id; $('[data-all]').onclick = () => showBasin(); voice.say([f.note], 0); return; }
  card(`<h2>高屏溪九座伏流水設施</h2><p>既有 8 處最大約 80 萬噸，加上里嶺 10 萬噸，合計約 90 萬噸／日。枯水期實際約 50 萬噸。</p><div class="fac">${FACILITIES.map(x => `<button data-f="${x.id}" style="--c:#${x.color.toString(16).padStart(6, '0')}"><b>${x.name}</b><small>${GROUPS[x.group][0]}${x.group === 'new' || x.group === 'pilot' ? `，約 ${GROUPS[x.group][1]} 萬噸` : `，合計約 ${GROUPS[x.group][1]} 萬噸`}</small></button>`).join('')}</div>`, true);
  $$('[data-f]').forEach(b => b.onclick = () => { const go = () => { const q = M.fac[b.dataset.f], t = new THREE.Vector3(q.x, q.y + 6, q.z); flight.to(t.clone().add(new THREE.Vector3(58, 74, 96)), t); showBasin(b.dataset.f); }; S.macro ? go() : world(true, go); });
}
const TOOLS = { gate: () => showGate(), cycle: showCycle, time: showTime, basin: () => showBasin() };
/* 分水控制台 */
const DEM = { xinzhi: 8, jiazuo: 7, nanan: 8 }, CAP = 13;
function flows() { const g = G.gates, sum = Object.values(g).reduce((s, x) => s + x.open * CAP, 0), k = sum > S.flow ? S.flow / sum : 1; let t = 0; for (const x of Object.values(g)) { x.flow = x.open * CAP * k; t += x.flow; } return S.flow - t; }
function showGate() {
  hush(); card(`<h2>分水控制台</h2><p>調整三座閘門，讓每條幹線得到公平的水，也不要讓水溢流浪費。長條上的刻度代表剛好足夠，需水量為教學設定。</p>${Object.entries(G.gates).map(([id, g]) => `<div class="gate"><b>${g.name}</b><input type="range" min="0" max="100" value="${Math.round(g.open * 100)}" data-g="${id}" aria-label="${g.name}幹線閘門開度"><output></output><small>滿足率</small><div class="sat"><i></i></div></div>`).join('')}<div class="judge" aria-live="polite"></div><button class="btn alt" data-s>切換豐水期／枯水期</button>`);
  $$('#card [data-g]').forEach(r => r.oninput = () => { G.gates[r.dataset.g].open = r.value / 100; upd(); }); $('#card [data-s]').onclick = () => { setMonth(S.season === 1 ? 1 : 8); };
  const upd = () => { if (!$('.judge')) return; const spill = flows(), sat = []; $$('#card .gate').forEach((el, i) => { const [id, g] = Object.entries(G.gates)[i], s = g.flow / DEM[id]; sat.push(s); el.querySelector('output').textContent = `${g.flow.toFixed(1)}／${DEM[id]} 萬`; const b = el.querySelector('.sat'); b.firstElementChild.style.width = clamp(s / 1.4, 0, 1) * 100 + '%'; b.classList.toggle('low', s < .85); }); const mx = Math.max(...sat), mn = Math.min(...sat), fair = mx - mn < .12, dry = S.flow < 15, j = $('.judge'); let m, c = 'bad';
    if (spill > 1.2 + (dry ? 0 : 2)) m = `有 ${spill.toFixed(1)} 萬 m³ 的水沒有分出去，從溢流道流走了。可以再開大一點。`; else if (!fair) m = '有的田太多，有的田不夠。比較三條長條，調整到差不多長。'; else if (dry) { m = `公平！三條幹線各得到大約 ${Math.round(mn * 100)}% 的需水量。枯水期水不夠，還可以用輪流灌溉和節水耕作來分擔。`; c = 'good'; store.gate.dry = 1; } else if (mn > .9) { m = `分得又足又公平。${store.gate.dry ? '豐水期和枯水期都成功了！' : '再切換到枯水期挑戰看看。'}`; c = 'good'; store.gate.wet = 1; } else { m = '很公平，但是水還夠，可以讓每條幹線再多一點。'; } j.textContent = m; j.className = 'judge ' + c; save(); };
  upd(); clearInterval(S.gt); S.gt = setInterval(upd, 250);
}
function showSettings() {
  card(`<h2>設定與說明</h2><div id="set"><label>導覽語音<select id="sV">${voice.list.length ? voice.list.map(v => `<option ${v === voice.voice ? 'selected' : ''} value="${esc(v.name)}">${esc(v.name)}（${v.lang}）</option>`).join('') : '<option>此裝置沒有中文語音，改以字幕導覽</option>'}</select></label><label>語速<input id="sR" type="range" min=".7" max="1.4" step=".05" value="${voice.rate}"></label><label>語音音量<input id="sVV" type="range" min="0" max="1" step=".05" value="${voice.vol}"></label><label>水聲音量<input id="sSV" type="range" min="0" max="1" step=".05" value="${sound.vol}"></label><label>畫質<select id="sQ"><option value="high" ${Q.low ? '' : 'selected'}>精緻（植被多、有陰影）</option><option value="low" ${Q.low ? 'selected' : ''}>流暢（適合手機與舊電腦）</option></select></label></div>
  <p><b>操作</b>　左鍵或單指拖曳旋轉，滾輪或雙指縮放，右鍵或雙指拖曳平移。雙擊地面可飛過去。鍵盤 W A S D 移動、Q E 升降、空白鍵播放／暫停、← → 換站。</p><p><b>哪些是真的？</b>　地形高程、河道、渠道路線與大部分房舍輪廓取自公開圖資，比例為 1：1。人物與渠道寬度放大約 2 倍、堰體斷面放大 2.5 倍以便觀察；地層、堰軸方位與建築造型為示意。人工湖輪廓取自公開圖資，堤高、池深、閘門與地下含水層為示意。「流域全景」是縮小 100 倍的沙盤，高度放大 3 倍；九座伏流水設施的位置依行政區推估。水位、濁度與水銀行模擬是教學模型，不是監測資料。</p><p class="note">高程：AWS Terrain Tiles（SRTM 等）。影像：Sentinel-2 cloudless 2016 by EOX（CC BY 4.0，含 Copernicus Sentinel 資料）。渠道、道路、建物與人工湖：© OpenStreetMap contributors（ODbL）。</p><p class="note">© 2026 David Kao，由 AI 協助製作。本網站採 <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.zh-hant" target="_blank" rel="license noopener">CC BY-NC-ND 4.0</a> 授權（姓名標示─非商業性─禁止改作）。第三方函式庫與地圖資料依各自授權。</p>`);
  $('#sV').onchange = e => { voice.name = e.target.value; pref(); voice.say(['你好，我是二峰圳的導覽語音。'], 0); }; $('#sR').oninput = e => { voice.rate = +e.target.value; pref(); }; $('#sVV').oninput = e => { voice.vol = +e.target.value; pref(); }; $('#sSV').oninput = e => { sound.vol = +e.target.value; sound.apply(); pref(); }; $('#sQ').onchange = e => { location.search = '?q=' + e.target.value; };
}
const pref = () => { try { localStorage.setItem('erfeng.pref', JSON.stringify({ n: voice.name, r: voice.rate, v: voice.vol, s: sound.vol })); } catch { } };
try { const p = JSON.parse(localStorage.getItem('erfeng.pref') || '{}'); voice.name = p.n || ''; voice.rate = p.r || 1; voice.vol = p.v ?? 1; sound.vol = p.s ?? .8; } catch { }

/* ---------- 介面事件 ---------- */
const keys = {};
function initUI() {
  voice.init(); initLearn({ goto: (i, c) => { S.mode = 'free'; press('[data-mode]', 'mode', 'free'); goto(i, c); }, refresh: renderStations }); renderStations(); setMonth(8); press('[data-view]', 'view', 'surface'); press('[data-mode]', 'mode', 'free');
  $('#nName').textContent = '全景'; $('#nText').textContent = '點選站點，或按播放開始導覽。';
  const begin = auto => { if (S.started) return; S.started = true; sound.start(); document.body.classList.remove('intro'); $('#intro').classList.add('off'); setTimeout(() => $('#intro').hidden = true, 900); const dl = STATIONS.findIndex(s => s.id === qs.get('s')); if (dl >= 0) { if (auto) { S.mode = 'auto'; press('[data-mode]', 'mode', 'auto'); } goto(dl); } else if (auto) setMode('auto'); resize(); }; $('#goAuto').onclick = () => begin(true); $('#goFree').onclick = () => begin(false);
  $$('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode)); $$('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view)); $$('[data-season]').forEach(b => b.onclick = () => setMonth(b.dataset.season === '1' ? 8 : 1));
  $('#stations').onclick = e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); }; $('#nPrev').onclick = () => goto(S.i < 0 ? 0 : S.i - 1); $('#nNext').onclick = () => goto(S.i + 1); $('#nPlay').onclick = () => S.playing ? pause() : S.i < 0 ? setMode('auto') : play(); $('#nMore').onclick = () => { showRead(); }; $('#nQuiz').onclick = showQuiz; $('#nGate').onclick = openTool; $$('[data-dash]').forEach(b => b.onclick = () => setTab(b.dataset.dash)); setTab('cycle'); $('#bCyc').onclick = showCycle; $('#bBasin').onclick = () => showBasin(); $('#bProf').onclick = () => { S.prof = S.prof === 'canal' ? 'basin' : 'canal'; };
  $('#bPano').onclick = pano; $('#bLearn').onclick = () => { hush(); openLearn(); }; $('#bSet').onclick = showSettings; $('#bDash').onclick = () => $('#dash').classList.toggle('open'); $('#card .x').onclick = () => { closeCard(); voice.stop(); };
  $('#bVoice').onclick = e => { voice.on = !voice.on; e.currentTarget.setAttribute('aria-pressed', voice.on); if (S.playing && !flight.busy) narrate(); else voice.stop(); }; $('#bSound').onclick = e => { sound.on = !sound.on; e.currentTarget.setAttribute('aria-pressed', sound.on); sound.apply(); };
  $('#cMonth').onclick = e => { const r = e.target.getBoundingClientRect(); setMonth(clamp(Math.floor((e.clientX - r.left) / r.width * 12) + 1, 1, 12)); };
  $('#cMap').onclick = e => { const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 560, y = (e.clientY - r.top) / r.height * 330; let b = -1, d = 26; if (S.macro) return; STATIONS.forEach((_, i) => { const p = _.view === 'macro' ? [22, 62] : mapXY(flight.station(i).t), q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; b = i; } }); if (b >= 0) goto(b); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#learn').hidden) $('#learn .x').click(); else closeCard(); return; } if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !S.started || !$('#learn').hidden) return; keys[e.code] = 1; if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#nPlay').click(); } if (e.code === 'ArrowRight') $('#nNext').click(); if (e.code === 'ArrowLeft') $('#nPrev').click(); }); addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  // 點選與懸停
  const ray = new THREE.Raycaster(), m = new THREE.Vector2(), cv = renderer.domElement; let dn = null, hov = 0;
  const pick = e => { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, cam); if (S.macro) return ray.intersectObjects(M.hits, false)[0]; const L = ray.intersectObjects(hits.filter(h => { for (let o = h; o; o = o.parent) if (!o.visible) return false; return true; }), false).filter(h => h.distance < 700); return (L.find(h => h.object.userData.person) && L.find(h => h.object.userData.person).distance < (L[0].distance + 14) ? L.find(h => h.object.userData.person) : L[0]); };
  cv.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY, performance.now()]; S.lastTouch = clock.elapsedTime; flight.base = null; if (flight.busy && S.mode === 'free') { flight.stop(); flight.arrive(); } });
  cv.addEventListener('wheel', () => { flight.base = null; }, { passive: true });
  cv.addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 7 || performance.now() - dn[2] > 500) return; const h = pick(e); if (h) { const u = h.object.userData; if (u.fac) return u.fac === 'erfeng' ? goto(1) : u.fac === 'lake' ? goto(STATIONS.findIndex(s => s.id === 'lake')) : showBasin(u.fac); u.person ? showPerson(u.person) : showItem(u.item); } });
  cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || performance.now() - hov < 70) return; hov = performance.now(); const h = pick(e), t = $('#tip'); cv.classList.toggle('point', !!h); t.hidden = !h; if (h) { const u = h.object.userData; t.textContent = u.fac ? (FACILITIES.find(f => f.id === u.fac)?.name || (u.fac === 'lake' ? '飛到人工湖' : '飛到二峰圳')) : u.person ? '和「' + PEOPLE.find(p => p.id === u.person).name + '」說話' : u.gate ? G.gates[u.gate].name + '幹線閘門' : ITEMS[u.item][0]; t.style.left = clamp(e.clientX, 90, innerWidth - 90) + 'px'; t.style.top = Math.max(50, e.clientY) + 'px'; } }); cv.addEventListener('pointerleave', () => $('#tip').hidden = true);
  cv.addEventListener('dblclick', e => { if (S.macro || pick(e)) return; const d = ray.ray.direction, o = ray.ray.origin; for (let t = 5; t < 9000; t *= 1.02) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < G.H(x, z)) { pause(); S.mode = 'free'; press('[data-mode]', 'mode', 'free'); const T = new THREE.Vector3(x, G.H(x, z), z), k = clamp(t * .3, 45, 500); flight.to(T.clone().addScaledVector(d, -k).setY(T.y + k * .5), T, null, true); break; } } });
}

/* ---------- 儀表繪圖 ---------- */
const FX = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
let mapImg, prof;
const mapXY = p => { const x0 = -2950, x1 = 2300, w = 560; return [(p.x - x0) / (x1 - x0) * w, 165 + (p.z - 100) / (x1 - x0) * w]; };
function drawMonth() { const c = $('#cMonth').getContext('2d'); c.clearRect(0, 0, 560, 170); c.textAlign = 'center'; for (let m = 1; m <= 12; m++) { const v = FACTS.dry + (FACTS.wet - FACTS.dry) * seasonOf(m), h = v / 25 * 108, x = (m - 1) * 46.7 + 5, on = m === S.month; c.fillStyle = on ? (v < 25 ? '#a86f2c' : '#0a7886') : (v < 25 ? '#dcc3a0' : '#a5d1cf'); c.beginPath(); c.roundRect(x, 134 - h, 37, h, [5, 5, 0, 0]); c.fill(); c.font = `${on ? 700 : 500} 21px ${FX}`; c.fillStyle = '#12302f'; c.fillText(m, x + 18, 160); if (on) c.fillText(v + ' 萬', clamp(x + 18, 32, 528), 126 - h); } }
function drawMap(t) {
  const c = $('#cMap').getContext('2d'); if (!mapImg) { mapImg = document.createElement('canvas'); mapImg.width = 560; mapImg.height = 330; const k = mapImg.getContext('2d'), N = G.near, a = mapXY({ x: N.x0, z: N.z0 }), b = mapXY({ x: N.x1, z: N.z1 }); k.filter = 'brightness(1.5) saturate(.8)'; k.drawImage(G.img.near, a[0], a[1], b[0] - a[0], b[1] - a[1]); k.filter = 'none'; const ln = (P, col, w) => { k.beginPath(); P.forEach((p, i) => { const q = mapXY({ x: p[0], z: p[1] }); i ? k.lineTo(...q) : k.moveTo(...q); }); k.strokeStyle = col; k.lineWidth = w; k.lineJoin = 'round'; k.stroke(); }; Object.values(G.branches).forEach(b => ln(b, '#e9a820', 3)); ln(G.canal, '#12302f', 8); ln(G.canal, '#6fe6ea', 4); ln([G.W(0, 0), G.W(328, 0)], '#ff5a3c', 6); for (const p of Object.values(G.ponds)) { k.beginPath(); p.P.forEach((q, i) => k[i ? 'lineTo' : 'moveTo'](...mapXY({ x: q[0], z: q[1] }))); k.closePath(); k.fillStyle = '#39b7d2'; k.fill(); k.strokeStyle = '#eafcff'; k.lineWidth = 2; k.stroke(); } }
  if (S.macro) return drawBasinMap(c, t);
  c.drawImage(mapImg, 0, 0); const p = mapXY(cam.position), d = new THREE.Vector3(); cam.getWorldDirection(d); const a = Math.atan2(d.z, d.x), P = [clamp(p[0], 12, 548), clamp(p[1], 12, 318)]; const sw = t * 1.1; const g = c.createConicGradient(sw, ...P); g.addColorStop(0, 'rgba(111,230,234,0)'); g.addColorStop(.86, 'rgba(111,230,234,0)'); g.addColorStop(1, 'rgba(160,255,250,.42)'); c.fillStyle = g; c.beginPath(); c.arc(...P, 150, 0, 7); c.fill(); c.strokeStyle = 'rgba(220,255,250,.35)'; c.lineWidth = 1.5; for (const r of [75, 150]) { c.beginPath(); c.arc(...P, r, 0, 7); c.stroke(); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; const used = []; STATIONS.forEach((s, i) => { let q = s.view === 'macro' ? [22, 62] : mapXY(flight.station(i).t); if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < 20)) q = [q[0], q[1] + 22]; if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < 20)) q = [q[0] + 12, q[1] + 20]; used.push(q); c.beginPath(); c.arc(q[0], q[1], i === S.i ? 14 : 11, 0, 7); c.fillStyle = i === S.i ? '#e9a820' : '#f3f8f6'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#12302f'; c.stroke(); c.fillStyle = '#12302f'; c.font = `700 16px ${FX}`; c.fillText(i + 1, q[0], q[1] + 1); }); c.textBaseline = 'alphabetic';
  c.save(); c.translate(...P); c.rotate(a); c.fillStyle = 'rgba(255,255,255,.26)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 58, -.42, .42); c.fill(); c.fillStyle = '#c23c26'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(17, 0); c.lineTo(-10, -10); c.lineTo(-5, 0); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke(); c.restore(); c.font = `700 20px ${FX}`; c.textAlign = 'left'; c.fillStyle = '#12302f'; c.fillRect(0, 0, 62, 34); c.fillStyle = '#fff'; c.fillText('北 ↑', 9, 24);
}
let bMap;
const bXY = (x, z) => { const g = G.macro, h = 330, w = h * (g.x1 - g.x0) / (g.z1 - g.z0); return [(x - g.x0) / (g.x1 - g.x0) * w + (560 - w) / 2, (z - g.z0) / (g.z1 - g.z0) * h]; };
function drawBasinMap(c, t) {
  if (!bMap) { bMap = document.createElement('canvas'); bMap.width = 560; bMap.height = 330; const k = bMap.getContext('2d'); k.fillStyle = '#12302f'; k.fillRect(0, 0, 560, 330); const a = bXY(G.macro.x0, G.macro.z0), b = bXY(G.macro.x1, G.macro.z1); k.drawImage(G.imgM, a[0], a[1], b[0] - a[0], b[1] - a[1]); for (const r of G.macro.rivers) { k.beginPath(); r.pts.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](...bXY(...p))); k.strokeStyle = '#6fe6ea'; k.lineWidth = r.w * .7; k.stroke(); } }
  c.drawImage(bMap, 0, 0); const p = bXY(cam.position.x * 100, cam.position.z * 100), P = [clamp(p[0], 12, 548), clamp(p[1], 12, 318)], q = bXY(ctl.target.x * 100, ctl.target.z * 100); c.fillStyle = 'rgba(255,255,255,.22)'; const a = Math.atan2(q[1] - P[1], q[0] - P[0]); c.beginPath(); c.moveTo(...P); c.arc(...P, 90, a - .4, a + .4); c.fill(); for (const f of Object.values(M.fac)) { const d = bXY(f.x * 100, f.z * 100); c.beginPath(); c.arc(...d, M.sel === f.id ? 10 : 7, 0, 7); c.fillStyle = '#' + f.color.toString(16).padStart(6, '0'); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
  c.font = `700 19px ${FX}`; c.textAlign = 'left'; for (const [n, x, z] of [['二峰圳', 0, 0], ['人工湖', -2300, 200]]) { const d = bXY(x, z); c.fillStyle = '#e9a820'; c.beginPath(); c.arc(...d, 6, 0, 7); c.fill(); c.fillStyle = '#fff'; if (n === '二峰圳') c.fillText(n, d[0] + 10, d[1] - 4); else c.fillText(n, d[0] - 70, d[1] + 20); } c.fillStyle = '#c23c26'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(...P, 8, 0, 7); c.fill(); c.stroke();
}
/* 流域剖面：大武山 → 二峰圳 → 人工湖 → 林邊海岸 */
let bProf; const PTS = [[120.7605, 22.6265], [120.728, 22.575], [120.69, 22.545], [120.6583, 22.5288], [120.6253, 22.5271], [120.6195, 22.5252], [120.572, 22.475], [120.515, 22.415]], PN = [[0, '北大武山'], [.485, '取水'], [.655, '人工湖'], [.97, '海岸']];
function drawBasinProf(c, W, H) {
  if (!bProf) { const P = PTS.map(p => [(p[0] - G.origin.lon) * G.origin.kx, -(p[1] - G.origin.lat) * G.origin.kz]), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); bProf = { L, h: [] }; for (let i = 0; i <= 170; i++) { const d = L.at(-1) * i / 170; let k = 0; while (k < P.length - 2 && L[k + 1] < d) k++; const f = (d - L[k]) / (L[k + 1] - L[k]); bProf.h.push(Math.max(0, elevM(lerp(P[k][0], P[k + 1][0], f), lerp(P[k][1], P[k + 1][1], f)))); } }
  const T = bProf.L.at(-1), X = d => 50 + d / T * (W - 62), Y = h => 160 - Math.sqrt(h / 3100) * 138; c.fillStyle = '#e3eeeb'; c.fillRect(0, 0, W, H); c.font = `500 17px ${FX}`; c.textAlign = 'right'; for (const y of [100, 1000, 3000]) { c.fillStyle = '#c4d4d0'; c.fillRect(50, Y(y), W - 62, 1.5); c.fillStyle = '#48625f'; c.fillText(y, 45, Y(y) + 6); }
  c.beginPath(); c.moveTo(X(0), 162); bProf.h.forEach((h, i) => c.lineTo(X(T * i / 170), Y(h))); c.lineTo(X(T), 162); c.closePath(); c.fillStyle = '#8fa67c'; c.fill(); const gw = lerp(6, 0, U.uSeason.value); c.save(); c.clip(); c.beginPath(); bProf.h.forEach((h, i) => { const x = X(T * i / 170), y = Y(h) + 7 + gw; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = '#0a7886'; c.lineWidth = 3; c.stroke(); c.restore();
  c.textAlign = 'center'; c.font = `500 18px ${FX}`; for (const [d, n, col] of [[0, '北大武山', 0], [bProf.L[3], '二峰圳', 1], [bProf.L[5], '人工湖', 1], [T, '海岸', 0]]) { const x = X(d); if (col) { c.strokeStyle = '#c23c26'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 84); c.lineTo(x, 162); c.stroke(); } c.fillStyle = col ? '#a8301c' : '#48625f'; c.fillText(n, n === '北大武山' ? x + 34 : n === '海岸' ? x - 20 : n === '二峰圳' ? x - 14 : x + 26, 186); } c.textAlign = 'right'; c.fillStyle = '#12302f'; c.font = `700 18px ${FX}`; c.fillText(`大武山到海岸 約 ${Math.round(T / 1000)} 公里`, 548, 26); c.fillStyle = '#48625f'; c.font = `500 15px ${FX}`; c.fillText('高度採平方根比例．藍線為地下水面示意', 548, 48);
}
function drawBasinPanel() {
  const c = $('#cBasin').getContext('2d'), k = U.uSeason.value, W = 560; c.clearRect(0, 0, W, 250); const X = v => v / 90 * 552 + 4; let x = 0; const col = { old: '#3f86cf', mid: '#1ea7bf', pilot: '#7fcfa4', new: '#e9a820' }; c.textAlign = 'left'; c.font = `700 19px ${FX}`; c.fillStyle = '#12302f'; c.fillText('最大備援能量', 4, 20); for (const [id, g] of Object.entries(GROUPS)) { c.fillStyle = col[id]; c.fillRect(X(x), 30, X(x + g[1]) - X(x) - 2, 38); if (g[1] > 5) { c.fillStyle = '#fff'; if (id === 'new') c.fillStyle = '#12302f'; c.textAlign = 'center'; c.fillText(g[1], (X(x) + X(x + g[1])) / 2, 56); } x += g[1]; }
  c.textAlign = 'left'; c.fillStyle = '#12302f'; c.fillText('枯水期實際（約）', 4, 98); c.fillStyle = '#d3e0dd'; c.fillRect(4, 108, 552, 26); c.fillStyle = '#a86f2c'; c.fillRect(4, 108, X(50) - 4, 26); c.fillStyle = '#fff'; c.fillText('50', 14, 128); c.font = `500 18px ${FX}`; Object.entries(GROUPS).forEach(([id, g], i) => { const y = 164 + i * 24; c.fillStyle = col[id]; c.fillRect(4, y - 13, 15, 15); c.fillStyle = '#12302f'; c.fillText(`${g[0]} ${g[1]} 萬：${g[2]}`, 27, y); }); $('#vBas').textContent = Math.round(lerp(50, 90, k)); $('#vBasT').textContent = k > .5 ? '最大備援能量：既有 80＋里嶺 10' : '旱季實際可取用的約略值';
}
function drawProf(s) {
  if (S.prof === 'basin') return drawBasinProf($('#cProf').getContext('2d'), 560, 200); const c = $('#cProf').getContext('2d'), W = 560, H = 200, X = v => 44 + v / G.canalLen * (W - 54), Y = y => 162 - (y - 75) / 115 * 142; if (!prof) { prof = []; for (let i = 0; i <= 130; i++) { const v = i / 130 * G.canalLen, q = G.C(v); let d = 1e9, ry = 0; for (const p of G.rivers[0].pts) { const e = (p[0] - q.x) ** 2 + (p[1] - q.z) ** 2; if (e < d) { d = e; ry = p[2]; } } prof.push([v, G.ground(q.x, q.z), q.y, ry]); } }
  c.fillStyle = '#e3eeeb'; c.fillRect(0, 0, W, H); c.font = `500 18px ${FX}`; c.fillStyle = '#48625f'; c.textAlign = 'right'; for (const y of [80, 120, 160]) { c.fillText(y, 38, Y(y) + 6); c.fillStyle = '#c4d4d0'; c.fillRect(44, Y(y), W - 54, 1.5); c.fillStyle = '#48625f'; } const path = (k, close) => { c.beginPath(); prof.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[k])) : c.moveTo(X(p[0]), Y(p[k]))); if (close) { c.lineTo(X(G.canalLen), 166); c.lineTo(X(0), 166); } }; path(1, 1); c.fillStyle = '#a3b48c'; c.fill(); path(3); c.strokeStyle = '#8a7a5d'; c.lineWidth = 3; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]); path(2); c.strokeStyle = '#0a7886'; c.lineWidth = 5; c.stroke();
  c.textAlign = 'center'; c.fillStyle = '#48625f'; c.fillText('取水', X(0) + 14, 190); c.fillText('出水口', X(G.TUN) + 8, 190); c.fillText('古樓', X(2450), 190); c.fillText('分水工', X(G.canalLen) - 22, 190); c.textAlign = 'right'; c.fillStyle = '#0a7886'; c.font = `700 18px ${FX}`; c.fillText('━ 圳水面', 548, 26); c.fillStyle = '#75664a'; c.fillText('┅ 林邊溪', 548, 50);
  const x = X(s); c.strokeStyle = '#c23c26'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, 8); c.lineTo(x, 166); c.stroke(); c.fillStyle = '#c23c26'; c.beginPath(); c.moveTo(x - 9, 4); c.lineTo(x + 9, 4); c.lineTo(x, 18); c.fill();
}
let lastMonth = 0, curS = 0;
function dash(t) {
  const se = U.uSeason.value, fac = G.era === 'broken' ? .1 : 1, q = S.flow = (FACTS.dry + (FACTS.wet - FACTS.dry) * se) * fac, j = q * (1 + Math.sin(t * .9) * .006 + Math.sin(t * 2.3) * .004); $('#vFlow').textContent = j.toFixed(1); $('#vCms').textContent = `每秒 ${(j * 1e4 / 86400).toFixed(2)} m³`; $('#vPool').textContent = `約 ${Math.round(q * 1e4 / 2500)} 座標準泳池`;
  const gw = lerp(5.6, 1.8, se) + Math.sin(t * .5) * .04, n1 = lerp(.6, 2.4, se) + Math.sin(t) * .04, n2 = lerp(14, 950, se) * (1 + Math.sin(t * .7) * .03);
  if (fac < 1) $('#vCms').textContent = '2016 年受損情境';
  $('#vIn').textContent = (FACTS.recharge * se).toFixed(0) + ' 萬'; $('#vOut').textContent = (q < 5 ? q.toFixed(1) : q.toFixed(0)) + ' 萬'; $('#bIn').style.width = se * 100 + '%'; $('#bOut').style.width = q / 25 * 100 + '%';
  if (S.tab === 'gauge') { drawJars($('#cJar'), t, n1, n2); $('#vGw').textContent = `床下 ${gw.toFixed(1)} m`; $('#wellFill').style.height = clamp(100 - gw / 9.1 * 100, 5, 78) + '%'; const g2 = lerp(27, 14, se); $('#vGw2').textContent = `地面下 ${g2.toFixed(1)} m`; $('#wellFill2').style.height = clamp(100 - g2 / 36 * 100, 5, 78) + '%'; } if (S.tab === 'basin') drawBasinPanel();
  $('#bProf').textContent = S.prof === 'canal' ? '切換流域剖面' : '切換導水路剖面';
  const p = cam.position, d = new THREE.Vector3(); cam.getWorldDirection(d); curS = S.macro ? 0 : flight.sOf(ctl.target); const km = v => (v / 1000).toFixed(1) + ' km'; $('#fAlt').textContent = S.macro ? km(p.y * 100 / 3) : Math.round(p.y) + ' m'; $('#fAgl').textContent = S.macro ? km(Math.max(0, p.y - M.H(p.x, p.z)) * 100 / 3) : Math.max(0, Math.round(p.y - G.H(p.x, p.z))) + ' m'; $('#fDist').textContent = S.macro ? '流域沙盤' : Math.round(curS / G.canalLen * FACTS.route).toLocaleString() + ' m'; const h = (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360; $('#fHead').textContent = '北,東北,東,東南,南,西南,西,西北'.split(',')[Math.round(h / 45) % 8] + ' ' + Math.round(h) + '°';
  if (lastMonth !== S.month) { lastMonth = S.month; drawMonth(); } drawMap(t); drawProf(curS); flows();
  // 音效依水域距離
  if (S.macro) { sound.update(.22, se, 0); return; } let nd = 1e9; const w = ctl.target; if (inLake(w.x, w.z)) nd = 60; nd = Math.min(nd, G.canalDist(w.x, w.z)[0]); for (const r of G.rivers) for (let i = 0; i < r.pts.length; i += 4) nd = Math.min(nd, Math.hypot(r.pts[i][0] - w.x, r.pts[i][1] - w.z)); const near = clamp(1.15 - nd / 220, .1, 1) * clamp(1.25 - p.distanceTo(w) / 900, .18, 1); sound.update(near, se, U.uX.value);
}

/* ---------- 主迴圈 ---------- */
const clock = new THREE.Clock(); let td = 0, ft = 16, slow = 0;
function loop() {
  const dt = Math.min(.1, clock.getDelta()), t = clock.elapsedTime; U.uTime.value = t; const x = U.uX.value;
  if (S.started && !flight.busy) { const f = new THREE.Vector3(), sp = clamp(cam.position.distanceTo(ctl.target), 30, 900) * dt * .7; cam.getWorldDirection(f); f.y = 0; f.normalize(); const mv = new THREE.Vector3(); if (keys.KeyW) mv.add(f); if (keys.KeyS) mv.sub(f); if (keys.KeyD) mv.add(new THREE.Vector3(-f.z, 0, f.x)); if (keys.KeyA) mv.sub(new THREE.Vector3(-f.z, 0, f.x)); if (keys.KeyE) mv.y += .6; if (keys.KeyQ) mv.y -= .6; if (mv.lengthSq()) { mv.multiplyScalar(sp); cam.position.add(mv); ctl.target.add(mv); flight.base = null; } }
  if (!S.started) { const a = t * .012; cam.position.set(PANO[0][0] + Math.sin(a) * 260, PANO[0][1] - 90, PANO[0][2] - Math.cos(a) * 200); cam.lookAt(ctl.target); } else flight.update(dt, S.mode === 'auto' && S.playing);
  if (S.cyc) cycTick(t, dt); if (S.macro) { if (cam.near !== 1) { cam.near = 1; cam.updateProjectionMatrix(); } M.sky.material.uniforms.uHz.value.copy(M.scene.fog.color).convertLinearToSRGB(); for (const f of M.anim) f(t, dt); if ((td += dt) > .14) { td = 0; dash(t); } renderer.render(M.scene, cam); return adapt(t, dt); }
  const agl = Math.max(2, cam.position.y - G.H(cam.position.x, cam.position.z)); const nr = clamp(Math.min(agl, cam.position.distanceTo(ctl.target)) * .07, .6, 14); if (Math.abs(nr - cam.near) > cam.near * .1) { cam.near = nr; cam.updateProjectionMatrix(); }
  sky.position.copy(cam.position); scene.fog.color.lerpColors(hazeS, hazeU, x * .8); sky.material.uniforms.uHz.value.copy(scene.fog.color).convertLinearToSRGB(); hemi.intensity = lerp(1.75, 2.2, x);
  if (!Q.low) { const D = cam.position.distanceTo(ctl.target), r = clamp(D * 1.05, 45, 620), c = sun.shadow.camera, step = r / 60; const T = ctl.target; sun.target.position.set(Math.round(T.x / step) * step, T.y, Math.round(T.z / step) * step); sun.position.copy(sun.target.position).addScaledVector(sunDir, 800); if (Math.abs(c.right - r) > r * .08) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); } } else sun.position.copy(sunDir).multiplyScalar(500);
  for (const f of anim) f(t, dt, cam); if ((td += dt) > .14 && S.started) { td = 0; dash(t); } renderer.render(scene, cam);
  adapt(t, dt);
}
// 自適應解析度
function adapt(t, dt) {
  ft = ft * .95 + dt * 1000 * .05; if (t > 6 && ft > 42 && dpr > .8 && !document.hidden) { if (++slow > 60) { slow = 0; dpr = Math.max(.8, dpr * .82); renderer.setPixelRatio(dpr); resize(); } } else slow = 0;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
if (qs.has('debug')) window.__app = { S, G, U, cam, ctl, flight, goto, setView, setMonth, renderer, scene, people, M, sim, setTab, showCycle, showTime, showBasin, showPerson, showItem, showGate, STATIONS, voice, sound, hits };
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !qs.has('debug')) navigator.serviceWorker.register('./sw.js').catch(() => { });
boot().catch(e => { console.error(e); $('#intro .load span').textContent = location.protocol === 'file:' ? '請透過網站或本機伺服器開啟（見 README），無法直接雙擊 index.html。' : '載入失敗，請檢查網路後重新整理。（' + e.message + '）'; });
