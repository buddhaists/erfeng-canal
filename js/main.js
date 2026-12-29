import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { G, U, loadGeo, flatten, trench, buildTerrain, clamp, lerp, smooth } from './terrain.js';
import { hits, anim, xrayOnly, buildCanal, buildWeir, buildRivers, buildBridge, buildSites, buildLife } from './structures.js';
import { buildPeople, people } from './people.js';
import { STATIONS, PEOPLE, ITEMS, FACTS } from './data.js';
import { Flight } from './tour.js';
import { sound, voice } from './audio.js';
import { store, save, initLearn, openLearn, quizHTML, bindQuiz, esc } from './learn.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const coarse = matchMedia('(pointer:coarse)').matches, qs = new URLSearchParams(location.search);
const Q = { low: qs.get('q') ? qs.get('q') === 'low' : coarse || innerWidth < 820 || (navigator.deviceMemory || 8) < 4 };
const S = { mode: 'free', view: 'surface', season: 1, month: 8, i: -1, playing: false, line: 0, started: false, lastTouch: -99, flow: 25 };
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
  const y0 = G.H(1046, 92); flatten(1050, 90, 27, y0); const e = G.C(G.canalLen); flatten(e.x, e.z, 26, 87.6); flatten(-1672, 30, 14, 87.9); flatten(e.x - 4, e.z + 44, 14, 87.8);
  const base = G.hn.slice(), N = G.near; const nearH = G.nearH; trench(); const dug = G.hn; // ground = 完成面；H = 實際網格
  G.ground = (x, z) => { G.hn = base; const y = nearHOf(base, x, z); G.hn = dug; return y; };
  function nearHOf(h, x, z) { if (!G.inNear(x, z)) return G.farH(x, z); const u = clamp((x - N.x0) / (N.x1 - N.x0) * (N.nx - 1), 0, N.nx - 1.001), v = clamp((z - N.z0) / (N.z1 - N.z0) * (N.nz - 1), 0, N.nz - 1.001), a = u | 0, b = v | 0, f = u - a, k = v - b, i = b * N.nx + a; return lerp(lerp(h[i], h[i + 1], f), lerp(h[i + N.nx], h[i + N.nx + 1], f), k); }
  segs = STATIONS.filter(s => s.view === 'surface').map(s => [flight.pt(s.cam), flight.pt(s.tgt)]).filter(s => s[0].y < 260).map(s => s.map(v => v.toArray()));
  const pads = [[1050, 90, 27], [e.x, e.z, 21], [-1672, 30, 13], [e.x - 4, e.z + 44, 14], ...G.gallery.filter((_, i) => i % 8 === 0).map(p => [p[0], p[1], 5]), [...G.W(-13, -22), 14], [...G.W(0, 4), 10], [...G.W(328, 4), 10]];
  const clear = (x, z, r) => { for (const p of pads) if (Math.hypot(x - p[0], z - p[1]) < p[2] + r) return true; for (const [a, b] of segs) { const dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), -.1, 1.05); if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < 9 + 20 * Math.sin(Math.PI * clamp(t, 0, 1)) * .5 + r) return true; } const [bx, bz] = G.bridge[0], [cx, cz] = G.bridge.at(-1), t = clamp(((x - bx) * (cx - bx) + (z - bz) * (cz - bz)) / ((cx - bx) ** 2 + (cz - bz) ** 2), -.1, 1.1); return Math.hypot(bx + (cx - bx) * t - x, bz + (cz - bz) * t - z) < 9 + r; };
  buildTerrain(scene, Q); load(60); await nap(); buildRivers(scene); buildCanal(scene); buildWeir(scene, Q); load(72); await nap(); buildBridge(scene); buildSites(scene); load(84); await nap(); buildLife(scene, Q, clear); buildPeople(scene); load(95); await nap();
  if (Q.low) scene.traverse(o => { o.castShadow = false; });
  xrayOnly.forEach(o => o.visible = false); cam.position.set(...PANO[0]); ctl.target.set(...PANO[1]); ctl.update(); initUI(); renderer.compile(scene, cam); renderer.setAnimationLoop(loop); load(100);
  $('#intro .load').hidden = true; $('#intro .go').hidden = false; $('#goAuto').focus({ preventScroll: true });
}
const PANO = [[-3100, 820, 1750], [350, 120, -120]];

/* ---------- 模式切換 ---------- */
const press = (sel, key, v) => $$(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === String(v))));
function setView(v) { S.view = v; flight.under = v === 'under'; press('[data-view]', 'view', v); document.body.classList.toggle('under', v === 'under'); xrayOnly.forEach(o => o.visible = true); window.gsap.killTweensOf(U.uX); window.gsap.to(U.uX, { value: v === 'under' ? 1 : 0, duration: 1.5, ease: 'power1.inOut', onComplete: () => { if (S.view !== 'under') xrayOnly.forEach(o => o.visible = false); } }); }
const seasonOf = m => m >= 6 && m <= 9 ? 1 : m === 5 || m === 10 ? .5 : 0;
function setMonth(m) { S.month = m; const v = seasonOf(m); S.season = v; press('[data-season]', 'season', v); window.gsap.killTweensOf(U.uSeason); window.gsap.to(U.uSeason, { value: v, duration: 2.2, ease: 'power1.inOut' }); $('#seasonTag').textContent = `${m} 月．${v === 1 ? '豐水期' : v ? '過渡期' : '枯水期'}`; $('#dash').classList.toggle('dry', v < 1); }
function setMode(m) { S.mode = m; press('[data-mode]', 'mode', m); if (m === 'auto') { if (S.i < 0) goto(0); else play(); } else pause(); }

/* ---------- 導覽 ---------- */
function goto(i, card) {
  i = (i + STATIONS.length) % STATIONS.length; voice.stop(); closeCard(); S.i = i; S.line = 0; const s = STATIONS[i]; if (s.view !== S.view) setView(s.view); if (i === 0 || i === 5) { if (S.season < 1) setMonth(8); }
  $('#nNo').textContent = `${i + 1}／${STATIONS.length}`; $('#nName').textContent = s.name; $('#nText').textContent = `正在飛往「${s.short}」…`; $('#nProg').style.width = '0'; $('#nGate').hidden = s.id !== 'divide'; renderStations();
  const p = flight.station(i); S.playing = S.mode === 'auto'; playIcon();
  flight.to(p.c, p.t, () => { store.visited[s.id] = 1; save(); renderStations(); $('#nText').textContent = s.say[0]; if (S.mode === 'auto' && S.playing) narrate(); if (card) showQuiz(); });
}
async function narrate() {
  const i = S.i, s = STATIONS[i]; S.playing = true; playIcon(); const ok = await voice.say(s.say, S.line, k => { S.line = k; $('#nText').textContent = s.say[k]; $('#nProg').style.width = (k + 1) / s.say.length * 100 + '%'; }); if (!ok || S.i !== i) return;
  if (S.mode === 'auto' && S.playing) { await new Promise(r => setTimeout(r, 1200)); if (S.i !== i || !S.playing || S.mode !== 'auto') return; if (!$('#card').hidden || !$('#learn').hidden) { S.line = 0; S.playing = false; playIcon(); return; } if (i < STATIONS.length - 1) goto(i + 1); else { S.line = 0; S.playing = false; playIcon(); openLearn('act'); } } else { S.line = 0; S.playing = false; playIcon(); }
}
function play() { if (S.i < 0) return goto(0); S.playing = true; playIcon(); if (!flight.busy) narrate(); }
function pause() { S.playing = false; voice.stop(); playIcon(); }
const playIcon = () => { $('#nPlayI').setAttribute('href', S.playing ? '#i-pause' : '#i-play'); $('#nPlay').setAttribute('aria-label', S.playing ? '暫停解說' : '播放解說'); };
function pano() { pause(); S.mode = 'free'; press('[data-mode]', 'mode', 'free'); if (S.view === 'under') setView('surface'); closeCard(); flight.to(new THREE.Vector3(...PANO[0]), new THREE.Vector3(...PANO[1])); $('#nText').textContent = '全景：左側平原是萬隆農場，右側山區是二峰圳的水源。點選任一站點飛往現場。'; }
function renderStations() { $('#stations ol').innerHTML = STATIONS.map((s, i) => `<li><button data-i="${i}" class="${i === S.i ? 'on' : ''} ${store.visited[s.id] ? 'done' : ''}" ${i === S.i ? 'aria-current="step"' : ''}><i>${i + 1}</i>${s.short}</button></li>`).join(''); const on = $('#stations .on'); if (on && $('#stations').scrollWidth > innerWidth) $('#stations').scrollTo({ left: on.offsetLeft - innerWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' }); }

/* ---------- 卡片 ---------- */
function card(html) { $('#card .body').innerHTML = html; $('#card').hidden = false; $('#card').scrollTop = 0; $('#card h2')?.setAttribute('id', 'cardT'); }
function closeCard() { $('#card').hidden = true; clearInterval(S.gt); }
const hush = () => { if (S.playing) { S.playing = false; playIcon(); } voice.stop(); };
function showRead() { const s = STATIONS[Math.max(0, S.i)]; card(`<h2>${s.name}</h2><div class="facts">${s.facts.map(f => `<div>${f[0]}<b>${f[1]}</b></div>`).join('')}</div><p>${s.read}</p><button class="btn alt" data-r>朗讀這段</button>`); $('[data-r]').onclick = () => { hush(); voice.say(s.read.match(/[^。？！]+[。？！」）]*/g), 0); }; }
function showQuiz() { const id = STATIONS[Math.max(0, S.i)].id; card(quizHTML(id)); bindQuiz($('#card'), id, renderStations); }
function showPerson(id) { const p = PEOPLE.find(x => x.id === id); hush(); card(`<div class="who"><i>${p.name.replace(/^.*的/, '')[0]}</i><div><h2>${p.name}</h2><div class="role">${p.role}</div></div></div><p class="speech">${p.say}</p><div class="opts">${p.qa.map((q, i) => `<button data-a="${i}">${q[0]}</button>`).join('')}${p.gate ? '<button data-g>我來操作閘門！</button>' : ''}</div><p class="note">對話為教學情境改寫，並非史料原話。</p>`); voice.say([p.say], 0); $$('#card [data-a]').forEach(b => b.onclick = () => { const q = p.qa[b.dataset.a]; $('#card .speech').textContent = q[1]; b.classList.add('seen'); $('#card').scrollTo({ top: 0, behavior: 'smooth' }); voice.say(q[1].match(/[^。？！]+[。？！]*/g), 0); }); const g = $('#card [data-g]'); if (g) g.onclick = showGate; }
function showItem(id) { const it = ITEMS[id]; if (it[2] === 'gate') return showGate(); hush(); card(`<h2>${it[0]}</h2><p>${it[1]}</p>`); voice.say([it[1]], 0); }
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
  <p><b>操作</b>　左鍵或單指拖曳旋轉，滾輪或雙指縮放，右鍵或雙指拖曳平移。雙擊地面可飛過去。鍵盤 W A S D 移動、Q E 升降、空白鍵播放／暫停、← → 換站。</p><p><b>哪些是真的？</b>　地形高程、河道、渠道路線與大部分房舍輪廓取自公開圖資，比例為 1：1。人物與渠道寬度放大約 2 倍、堰體斷面放大 2.5 倍以便觀察；地層、堰軸方位與建築造型為示意。</p><p class="note">高程：AWS Terrain Tiles（SRTM 等）。影像：Sentinel-2 cloudless 2016 by EOX（CC BY 4.0，含 Copernicus Sentinel 資料）。渠道、道路與建物：© OpenStreetMap contributors（ODbL）。</p>`);
  $('#sV').onchange = e => { voice.name = e.target.value; pref(); voice.say(['你好，我是二峰圳的導覽語音。'], 0); }; $('#sR').oninput = e => { voice.rate = +e.target.value; pref(); }; $('#sVV').oninput = e => { voice.vol = +e.target.value; pref(); }; $('#sSV').oninput = e => { sound.vol = +e.target.value; sound.apply(); pref(); }; $('#sQ').onchange = e => { location.search = '?q=' + e.target.value; };
}
const pref = () => { try { localStorage.setItem('erfeng.pref', JSON.stringify({ n: voice.name, r: voice.rate, v: voice.vol, s: sound.vol })); } catch { } };
try { const p = JSON.parse(localStorage.getItem('erfeng.pref') || '{}'); voice.name = p.n || ''; voice.rate = p.r || 1; voice.vol = p.v ?? 1; sound.vol = p.s ?? .8; } catch { }

/* ---------- 介面事件 ---------- */
const keys = {};
function initUI() {
  voice.init(); initLearn({ goto: (i, c) => { S.mode = 'free'; press('[data-mode]', 'mode', 'free'); goto(i, c); }, refresh: renderStations }); renderStations(); setMonth(8); press('[data-view]', 'view', 'surface'); press('[data-mode]', 'mode', 'free');
  $('#nName').textContent = '全景'; $('#nText').textContent = '點選站點，或按播放開始導覽。';
  const begin = auto => { if (S.started) return; S.started = true; sound.start(); document.body.classList.remove('intro'); $('#intro').classList.add('off'); setTimeout(() => $('#intro').hidden = true, 900); if (auto) setMode('auto'); resize(); }; $('#goAuto').onclick = () => begin(true); $('#goFree').onclick = () => begin(false);
  $$('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode)); $$('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view)); $$('[data-season]').forEach(b => b.onclick = () => setMonth(b.dataset.season === '1' ? 8 : 1));
  $('#stations').onclick = e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); }; $('#nPrev').onclick = () => goto(S.i < 0 ? 0 : S.i - 1); $('#nNext').onclick = () => goto(S.i + 1); $('#nPlay').onclick = () => S.playing ? pause() : S.i < 0 ? setMode('auto') : play(); $('#nMore').onclick = () => { showRead(); }; $('#nQuiz').onclick = showQuiz; $('#nGate').onclick = showGate;
  $('#bPano').onclick = pano; $('#bLearn').onclick = () => { hush(); openLearn(); }; $('#bSet').onclick = showSettings; $('#bDash').onclick = () => $('#dash').classList.toggle('open'); $('#card .x').onclick = () => { closeCard(); voice.stop(); };
  $('#bVoice').onclick = e => { voice.on = !voice.on; e.currentTarget.setAttribute('aria-pressed', voice.on); if (S.playing && !flight.busy) narrate(); else voice.stop(); }; $('#bSound').onclick = e => { sound.on = !sound.on; e.currentTarget.setAttribute('aria-pressed', sound.on); sound.apply(); };
  $('#cMonth').onclick = e => { const r = e.target.getBoundingClientRect(); setMonth(clamp(Math.floor((e.clientX - r.left) / r.width * 12) + 1, 1, 12)); };
  $('#cMap').onclick = e => { const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 560, y = (e.clientY - r.top) / r.height * 330; let b = -1, d = 26; STATIONS.forEach((_, i) => { const p = mapXY(flight.station(i).t), q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; b = i; } }); if (b >= 0) goto(b); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#learn').hidden) $('#learn .x').click(); else closeCard(); return; } if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !S.started || !$('#learn').hidden) return; keys[e.code] = 1; if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#nPlay').click(); } if (e.code === 'ArrowRight') $('#nNext').click(); if (e.code === 'ArrowLeft') $('#nPrev').click(); }); addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  // 點選與懸停
  const ray = new THREE.Raycaster(), m = new THREE.Vector2(), cv = renderer.domElement; let dn = null, hov = 0;
  const pick = e => { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, cam); const L = ray.intersectObjects(hits.filter(h => { for (let o = h; o; o = o.parent) if (!o.visible) return false; return true; }), false).filter(h => h.distance < 700); return (L.find(h => h.object.userData.person) && L.find(h => h.object.userData.person).distance < (L[0].distance + 14) ? L.find(h => h.object.userData.person) : L[0]); };
  cv.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY, performance.now()]; S.lastTouch = clock.elapsedTime; flight.base = null; if (flight.busy && S.mode === 'free') { flight.stop(); flight.arrive(); } });
  cv.addEventListener('wheel', () => { flight.base = null; }, { passive: true });
  cv.addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 7 || performance.now() - dn[2] > 500) return; const h = pick(e); if (h) { const u = h.object.userData; u.person ? showPerson(u.person) : showItem(u.item); } });
  cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || performance.now() - hov < 70) return; hov = performance.now(); const h = pick(e), t = $('#tip'); cv.classList.toggle('point', !!h); t.hidden = !h; if (h) { const u = h.object.userData; t.textContent = u.person ? '和「' + PEOPLE.find(p => p.id === u.person).name + '」說話' : u.gate ? G.gates[u.gate].name + '幹線閘門' : ITEMS[u.item][0]; t.style.left = clamp(e.clientX, 90, innerWidth - 90) + 'px'; t.style.top = Math.max(50, e.clientY) + 'px'; } }); cv.addEventListener('pointerleave', () => $('#tip').hidden = true);
  cv.addEventListener('dblclick', e => { if (pick(e)) return; const d = ray.ray.direction, o = ray.ray.origin; for (let t = 5; t < 9000; t *= 1.02) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < G.H(x, z)) { pause(); S.mode = 'free'; press('[data-mode]', 'mode', 'free'); const T = new THREE.Vector3(x, G.H(x, z), z), k = clamp(t * .3, 45, 500); flight.to(T.clone().addScaledVector(d, -k).setY(T.y + k * .5), T, null, true); break; } } });
}

/* ---------- 儀表繪圖 ---------- */
const FX = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
let mapImg, prof;
const mapXY = p => { const x0 = -2500, x1 = 2350, w = 560; return [(p.x - x0) / (x1 - x0) * w, 165 + (p.z - 100) / (x1 - x0) * w]; };
function drawMonth() { const c = $('#cMonth').getContext('2d'); c.clearRect(0, 0, 560, 170); c.textAlign = 'center'; for (let m = 1; m <= 12; m++) { const v = FACTS.dry + (FACTS.wet - FACTS.dry) * seasonOf(m), h = v / 25 * 108, x = (m - 1) * 46.7 + 5, on = m === S.month; c.fillStyle = on ? (v < 25 ? '#a86f2c' : '#0a7886') : (v < 25 ? '#dcc3a0' : '#a5d1cf'); c.beginPath(); c.roundRect(x, 134 - h, 37, h, [5, 5, 0, 0]); c.fill(); c.font = `${on ? 700 : 500} 21px ${FX}`; c.fillStyle = '#12302f'; c.fillText(m, x + 18, 160); if (on) c.fillText(v + ' 萬', clamp(x + 18, 32, 528), 126 - h); } }
function drawMap(t) {
  const c = $('#cMap').getContext('2d'); if (!mapImg) { mapImg = document.createElement('canvas'); mapImg.width = 560; mapImg.height = 330; const k = mapImg.getContext('2d'), N = G.near, a = mapXY({ x: N.x0, z: N.z0 }), b = mapXY({ x: N.x1, z: N.z1 }); k.filter = 'brightness(1.5) saturate(.8)'; k.drawImage(G.img.near, a[0], a[1], b[0] - a[0], b[1] - a[1]); k.filter = 'none'; const ln = (P, col, w) => { k.beginPath(); P.forEach((p, i) => { const q = mapXY({ x: p[0], z: p[1] }); i ? k.lineTo(...q) : k.moveTo(...q); }); k.strokeStyle = col; k.lineWidth = w; k.lineJoin = 'round'; k.stroke(); }; Object.values(G.branches).forEach(b => ln(b, '#e9a820', 3)); ln(G.canal, '#12302f', 8); ln(G.canal, '#6fe6ea', 4); ln([G.W(0, 0), G.W(328, 0)], '#ff5a3c', 6); }
  c.drawImage(mapImg, 0, 0); const p = mapXY(cam.position), d = new THREE.Vector3(); cam.getWorldDirection(d); const a = Math.atan2(d.z, d.x), P = [clamp(p[0], 12, 548), clamp(p[1], 12, 318)]; const sw = t * 1.1; const g = c.createConicGradient(sw, ...P); g.addColorStop(0, 'rgba(111,230,234,0)'); g.addColorStop(.86, 'rgba(111,230,234,0)'); g.addColorStop(1, 'rgba(160,255,250,.42)'); c.fillStyle = g; c.beginPath(); c.arc(...P, 150, 0, 7); c.fill(); c.strokeStyle = 'rgba(220,255,250,.35)'; c.lineWidth = 1.5; for (const r of [75, 150]) { c.beginPath(); c.arc(...P, r, 0, 7); c.stroke(); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; const used = []; STATIONS.forEach((s, i) => { let q = mapXY(flight.station(i).t); if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < 20)) q = [q[0], q[1] + 22]; if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < 20)) q = [q[0] + 12, q[1] + 20]; used.push(q); c.beginPath(); c.arc(q[0], q[1], i === S.i ? 14 : 11, 0, 7); c.fillStyle = i === S.i ? '#e9a820' : '#f3f8f6'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#12302f'; c.stroke(); c.fillStyle = '#12302f'; c.font = `700 16px ${FX}`; c.fillText(i + 1, q[0], q[1] + 1); }); c.textBaseline = 'alphabetic';
  c.save(); c.translate(...P); c.rotate(a); c.fillStyle = 'rgba(255,255,255,.26)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 58, -.42, .42); c.fill(); c.fillStyle = '#c23c26'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(17, 0); c.lineTo(-10, -10); c.lineTo(-5, 0); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke(); c.restore(); c.font = `700 20px ${FX}`; c.textAlign = 'left'; c.fillStyle = '#12302f'; c.fillRect(0, 0, 62, 34); c.fillStyle = '#fff'; c.fillText('北 ↑', 9, 24);
}
function drawProf(s) {
  const c = $('#cProf').getContext('2d'), W = 560, H = 200, X = v => 44 + v / G.canalLen * (W - 54), Y = y => 162 - (y - 75) / 115 * 142; if (!prof) { prof = []; for (let i = 0; i <= 130; i++) { const v = i / 130 * G.canalLen, q = G.C(v); let d = 1e9, ry = 0; for (const p of G.rivers[0].pts) { const e = (p[0] - q.x) ** 2 + (p[1] - q.z) ** 2; if (e < d) { d = e; ry = p[2]; } } prof.push([v, G.ground(q.x, q.z), q.y, ry]); } }
  c.fillStyle = '#e3eeeb'; c.fillRect(0, 0, W, H); c.font = `500 18px ${FX}`; c.fillStyle = '#48625f'; c.textAlign = 'right'; for (const y of [80, 120, 160]) { c.fillText(y, 38, Y(y) + 6); c.fillStyle = '#c4d4d0'; c.fillRect(44, Y(y), W - 54, 1.5); c.fillStyle = '#48625f'; } const path = (k, close) => { c.beginPath(); prof.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[k])) : c.moveTo(X(p[0]), Y(p[k]))); if (close) { c.lineTo(X(G.canalLen), 166); c.lineTo(X(0), 166); } }; path(1, 1); c.fillStyle = '#a3b48c'; c.fill(); path(3); c.strokeStyle = '#8a7a5d'; c.lineWidth = 3; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]); path(2); c.strokeStyle = '#0a7886'; c.lineWidth = 5; c.stroke();
  c.textAlign = 'center'; c.fillStyle = '#48625f'; c.fillText('取水', X(0) + 14, 190); c.fillText('出水口', X(G.TUN) + 8, 190); c.fillText('古樓', X(2450), 190); c.fillText('分水工', X(G.canalLen) - 22, 190); c.textAlign = 'right'; c.fillStyle = '#0a7886'; c.font = `700 18px ${FX}`; c.fillText('━ 圳水面', 548, 26); c.fillStyle = '#75664a'; c.fillText('┅ 林邊溪', 548, 50);
  const x = X(s); c.strokeStyle = '#c23c26'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, 8); c.lineTo(x, 166); c.stroke(); c.fillStyle = '#c23c26'; c.beginPath(); c.moveTo(x - 9, 4); c.lineTo(x + 9, 4); c.lineTo(x, 18); c.fill();
}
let lastMonth = 0, curS = 0;
function dash(t) {
  const se = U.uSeason.value, q = S.flow = FACTS.dry + (FACTS.wet - FACTS.dry) * se, j = q * (1 + Math.sin(t * .9) * .006 + Math.sin(t * 2.3) * .004); $('#vFlow').textContent = j.toFixed(1); $('#vCms').textContent = `每秒 ${(j * 1e4 / 86400).toFixed(2)} m³`; $('#vPool').textContent = `約 ${Math.round(q * 1e4 / 2500)} 座標準泳池`;
  const gw = lerp(5.6, 1.8, se) + Math.sin(t * .5) * .04; $('#vGw').textContent = `床下 ${gw.toFixed(1)} m`; $('#wellFill').style.height = clamp(100 - gw / 9.1 * 100, 5, 78) + '%'; const n1 = lerp(.6, 2.4, se) + Math.sin(t) * .04, n2 = lerp(14, 950, se) * (1 + Math.sin(t * .7) * .03); $('#vClr').textContent = `${n1.toFixed(1)} NTU，清澈見底`; $('#vRiv').textContent = `${Math.round(n2)} NTU，${n2 > 300 ? '黃濁' : '微濁'}`; $('#bClr').style.width = 100 - n1 * 2.4 + '%'; $('#bRiv').style.width = clamp(100 - Math.log10(n2) * 30, 6, 100) + '%';
  const p = cam.position, d = new THREE.Vector3(); cam.getWorldDirection(d); curS = flight.sOf(ctl.target); $('#fAlt').textContent = Math.round(p.y) + ' m'; $('#fAgl').textContent = Math.max(0, Math.round(p.y - G.H(p.x, p.z))) + ' m'; $('#fDist').textContent = Math.round(curS / G.canalLen * FACTS.route).toLocaleString() + ' m'; const h = (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360; $('#fHead').textContent = '北,東北,東,東南,南,西南,西,西北'.split(',')[Math.round(h / 45) % 8] + ' ' + Math.round(h) + '°';
  if (lastMonth !== S.month) { lastMonth = S.month; drawMonth(); } drawMap(t); drawProf(curS); flows();
  // 音效依水域距離
  let nd = 1e9; const w = ctl.target; nd = Math.min(nd, G.canalDist(w.x, w.z)[0]); for (const r of G.rivers) for (let i = 0; i < r.pts.length; i += 4) nd = Math.min(nd, Math.hypot(r.pts[i][0] - w.x, r.pts[i][1] - w.z)); const near = clamp(1.15 - nd / 220, .1, 1) * clamp(1.25 - p.distanceTo(w) / 900, .18, 1); sound.update(near, se, U.uX.value);
}

/* ---------- 主迴圈 ---------- */
const clock = new THREE.Clock(); let td = 0, ft = 16, slow = 0;
function loop() {
  const dt = Math.min(.1, clock.getDelta()), t = clock.elapsedTime; U.uTime.value = t; const x = U.uX.value;
  if (S.started && !flight.busy) { const f = new THREE.Vector3(), sp = clamp(cam.position.distanceTo(ctl.target), 30, 900) * dt * .7; cam.getWorldDirection(f); f.y = 0; f.normalize(); const mv = new THREE.Vector3(); if (keys.KeyW) mv.add(f); if (keys.KeyS) mv.sub(f); if (keys.KeyD) mv.add(new THREE.Vector3(-f.z, 0, f.x)); if (keys.KeyA) mv.sub(new THREE.Vector3(-f.z, 0, f.x)); if (keys.KeyE) mv.y += .6; if (keys.KeyQ) mv.y -= .6; if (mv.lengthSq()) { mv.multiplyScalar(sp); cam.position.add(mv); ctl.target.add(mv); flight.base = null; } }
  if (!S.started) { const a = t * .012; cam.position.set(PANO[0][0] + Math.sin(a) * 260, PANO[0][1] - 90, PANO[0][2] - Math.cos(a) * 200); cam.lookAt(ctl.target); } else flight.update(dt, S.mode === 'auto' && S.playing);
  const agl = Math.max(2, cam.position.y - G.H(cam.position.x, cam.position.z)); const nr = clamp(Math.min(agl, cam.position.distanceTo(ctl.target)) * .07, .6, 14); if (Math.abs(nr - cam.near) > cam.near * .1) { cam.near = nr; cam.updateProjectionMatrix(); }
  sky.position.copy(cam.position); scene.fog.color.lerpColors(hazeS, hazeU, x * .8); sky.material.uniforms.uHz.value.copy(scene.fog.color).convertLinearToSRGB(); hemi.intensity = lerp(1.75, 2.2, x);
  if (!Q.low) { const D = cam.position.distanceTo(ctl.target), r = clamp(D * 1.05, 45, 620), c = sun.shadow.camera, step = r / 60; const T = ctl.target; sun.target.position.set(Math.round(T.x / step) * step, T.y, Math.round(T.z / step) * step); sun.position.copy(sun.target.position).addScaledVector(sunDir, 800); if (Math.abs(c.right - r) > r * .08) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); } } else sun.position.copy(sunDir).multiplyScalar(500);
  for (const f of anim) f(t, dt, cam); if ((td += dt) > .14 && S.started) { td = 0; dash(t); } renderer.render(scene, cam);
  // 自適應解析度
  ft = ft * .95 + dt * 1000 * .05; if (t > 6 && ft > 42 && dpr > .8 && !document.hidden) { if (++slow > 60) { slow = 0; dpr = Math.max(.8, dpr * .82); renderer.setPixelRatio(dpr); resize(); } } else slow = 0;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
if (qs.has('debug')) window.__app = { S, G, U, cam, ctl, flight, goto, setView, setMonth, renderer, scene, people, showPerson, showItem, showGate, STATIONS, voice, sound, hits };
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !qs.has('debug')) navigator.serviceWorker.register('./sw.js').catch(() => { });
boot().catch(e => { console.error(e); $('#intro .load span').textContent = location.protocol === 'file:' ? '請透過網站或本機伺服器開啟（見 README），無法直接雙擊 index.html。' : '載入失敗，請檢查網路後重新整理。（' + e.message + '）'; });
