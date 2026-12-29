// 地下水銀行模擬器：存水（人工湖）與取水（二峰圳、沿海抽水）的豐枯循環。數值為教學模型，不是監測資料。
import { U, clamp, lerp } from './terrain.js';
const F = '"Noto Sans TC","Microsoft JhengHei",sans-serif', W = 1000, H = 430;
export const sim = { on: true, pump: .5, L: .62, sub: 0, salt: 0, in: 0, out: 0, months: 0 };
/** 前進 dt 個月；season 0 枯～1 豐 */
export function step(dt, season) {
  const inL = sim.on ? .15 * season : 0, nat = .018 + .07 * season, out = .20 * sim.pump * (1.25 - .5 * season) + .05 * sim.L; sim.in = inL + nat; sim.out = out;
  sim.L = clamp(sim.L + (inL + nat - out) * dt, .04, .98); sim.sub += Math.max(0, .46 - sim.L) * 1.5 * dt; sim.salt += (clamp((.52 - sim.L) * 2, 0, 1) - sim.salt) * Math.min(1, dt * .4); sim.months += dt;
}
export const reset = () => Object.assign(sim, { L: .62, sub: 0, salt: 0, months: 0 });
export const cycleHTML = `<h2>地下水銀行模擬</h2><p>豐水期存水、枯水期領水。調整下面的條件，看看地下水位、地面和海水會怎麼變化。</p>
<canvas id="cCyc" width="${W}" height="${H}" role="img" aria-label="由山區到沿海的地下水剖面動畫"></canvas>
<div class="cyc"><div class="seg2" role="group" aria-label="季節"><button data-cs="8">豐水期存水</button><button data-cs="1">枯水期領水</button></div>
<label class="tog"><input type="checkbox" id="cyOn"><span>人工湖補注</span></label><label class="rng">沿海抽水量<input type="range" id="cyP" min="0" max="100"></label>
<button class="btn" id="cyPlay">播放三年循環</button><button class="btn alt" id="cyReset">重來</button></div>
<div class="facts" id="cyF"></div><p class="judge" id="cyJ" aria-live="polite"></p><p class="note">簡化的教學模型：水位、下陷與鹽化只表示變化方向，不可當成實測或預測。</p>`;
export function verdict() {
  if (sim.sub > 9) return ['bad', '地面已經明顯下沉。就算現在開始存水，壓扁的黏土也大多回不來了，所以要及早預防。'];
  if (sim.L < .4) return ['bad', sim.on ? '領的比存的多，帳戶快見底了。試著減少沿海抽水。' : '沒有補注，又持續抽水，地下水位一路下降。打開人工湖補注，或減少抽水試試看。'];
  if (sim.salt > .25) return ['bad', '海水正在往內陸推進。地下水位要夠高，才能把海水擋在外面。'];
  return ['good', sim.L > .7 ? '存款充足。地下水位高，土層撐得住，海水也進不來。' : '目前存量還算安全。播放三年，看看能不能一直維持。'];
}
export function draw(cv, t, season, month) {
  const c = cv.getContext('2d'), L = sim.L, sink = clamp(sim.sub * 1.7, 0, 34), coast = 800;
  const ground = x => { const k = x / W; let y = x < 170 ? lerp(52, 128, Math.pow(x / 170, .7)) : x < coast ? lerp(128, 196, (x - 170) / (coast - 170)) : lerp(196, 262, (x - coast) / (W - coast)); if (x < 150) y += Math.sin(x * .13) * 6; const d = Math.exp(-(((x - 705) / 78) ** 2)); return y + d * sink + (x > 330 && x < 470 ? 0 : 0) * k; };
  const lake = [318, 452], bed = x => x > lake[0] && x < lake[1] ? 24 * Math.min(1, Math.min(x - lake[0], lake[1] - x) / 20) : 0, G = x => ground(x) + bed(x);
  const wt = x => { const base = lerp(250, 208, L) + (x - 200) * .06 - (x < 200 ? (200 - x) * .30 : 0), mound = (sim.on ? season : 0) * 46 * Math.exp(-(((x - 385) / 95) ** 2)), cone = sim.pump * 46 * (1.2 - season * .4) * Math.exp(-(((x - 705) / 55) ** 2)); return Math.max(G(x) + (x < coast ? 5 : 0), base - mound + cone); };
  const area = (f, col, x0 = 0, x1 = W) => { c.beginPath(); c.moveTo(x0, H); for (let x = x0; x <= x1; x += 5) c.lineTo(x, f(x)); c.lineTo(x1, H); c.closePath(); c.fillStyle = col; c.fill(); };
  const sky = c.createLinearGradient(0, 0, 0, 240); sky.addColorStop(0, season > .5 ? '#8fb0ba' : '#a9d3e2'); sky.addColorStop(1, '#e9f3f1'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  if (season > .3) { c.fillStyle = `rgba(90,110,120,${season * .7})`; for (const [x, y, r] of [[90, 26, 30], [130, 20, 38], [175, 28, 28], [380, 24, 30], [420, 20, 34]]) { c.beginPath(); c.arc(x + Math.sin(t * .3) * 6, y, r, 0, 7); c.fill(); } c.strokeStyle = `rgba(50,110,140,${season * .65})`; c.lineWidth = 2; for (let i = 0; i < 46; i++) { const x = (i < 26 ? 60 + i * 5.6 : 350 + (i - 26) * 5.6), y = 40 + ((i * 37 + t * 150) % 80); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 10); c.stroke(); } } else { c.fillStyle = '#f3c553'; c.beginPath(); c.arc(560, 44, 22, 0, 7); c.fill(); }
  area(G, '#b89d6e'); c.save(); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 5) c.lineTo(x, G(x)); c.lineTo(W, H); c.clip();
  c.fillStyle = 'rgba(92,70,42,.30)'; for (let i = 0; i < 520; i++) { const x = (i * 97.3) % W, y = 90 + (i * 61.7) % 330, r = 2 + (i % 5) * (x < 500 ? 1.3 : .6); c.beginPath(); c.ellipse(x, y, r * 1.4, r, i, 0, 7); c.fill(); }
  area(wt, 'rgba(24,128,160,.62)'); c.beginPath(); for (let x = 0; x <= coast; x += 5) x ? c.lineTo(x, wt(x)) : c.moveTo(x, wt(x)); c.strokeStyle = '#d6fbff'; c.lineWidth = 3; c.stroke();
  // 黏土層：下陷時變薄
  const cl = sink * .6; c.beginPath(); for (let x = 520; x <= W; x += 6) c.lineTo(x, 318 + Math.sin(x * .02) * 5 + Math.exp(-(((x - 705) / 78) ** 2)) * cl); for (let x = W; x >= 520; x -= 6) c.lineTo(x, 318 + clamp((x - 520) / 80, 0, 1) * 34 + Math.sin(x * .017) * 4); c.closePath(); c.fillStyle = '#7d4f30'; c.fill();
  const tip = lerp(coast + 40, 610, sim.salt); c.beginPath(); c.moveTo(W, 262); c.lineTo(coast + 10, 205); c.quadraticCurveTo(tip + 50, 330, tip, H); c.lineTo(W, H); c.closePath(); c.fillStyle = 'rgba(206,92,70,.50)'; c.fill();
  c.fillStyle = 'rgba(190,250,255,.9)'; for (let i = 0; i < 70; i++) { const p = (t * .035 + i / 70 * 3.7) % 1, x = lerp(210, 790, p), y = wt(x) + 14 + (i * 23) % 74; c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
  if (sim.on && season > .05) for (let i = 0; i < 44; i++) { const x = lake[0] + 14 + (i * 41) % 108, a = G(x), b = wt(x), p = (t * .4 + i * .137) % 1; c.globalAlpha = season; c.beginPath(); c.arc(x, lerp(a, Math.max(a + 6, b), p), 3, 0, 7); c.fill(); c.globalAlpha = 1; }
  c.restore();
  // 湖、海、地表
  const wl = season * (sim.on ? 1 : 0); if (wl > .04) { c.beginPath(); c.moveTo(lake[0], ground(lake[0]) + 4); for (let x = lake[0]; x <= lake[1]; x += 4) c.lineTo(x, Math.max(G(x), 0)); c.lineTo(lake[1], ground(lake[1]) + 24 - 20 * wl); c.lineTo(lake[0], ground(lake[1]) + 24 - 20 * wl); c.closePath(); c.fillStyle = '#1b93ab'; c.fill(); }
  c.fillStyle = '#2f7f9c'; c.beginPath(); c.moveTo(coast + 4, 200); for (let x = coast + 4; x <= W; x += 6) c.lineTo(x, 200 + Math.sin(x * .06 + t * 2) * 2); for (let x = W; x >= coast + 4; x -= 6) c.lineTo(x, ground(x)); c.closePath(); c.fill();
  c.lineWidth = 6; c.strokeStyle = '#4e7a3c'; c.beginPath(); for (let x = 0; x <= coast; x += 5) if (x < lake[0] - 4 || x > lake[1] + 4) { x === 0 || Math.abs(x - lake[1] - 5) < 5 ? c.moveTo(x, G(x)) : c.lineTo(x, G(x)); } c.stroke();
  c.strokeStyle = '#3f6a30'; c.lineWidth = 3; for (let x = 480; x < 640; x += 11) { const y = G(x); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 4, y - 12); c.moveTo(x, y); c.lineTo(x + 4, y - 12); c.stroke(); }
  // 二峰圳取水
  const ex = 214, ey = Math.max(G(ex) + 34, 160); c.fillStyle = '#efe7cf'; c.beginPath(); c.moveTo(ex - 14, ey + 18); c.lineTo(ex + 12, ey + 18); c.lineTo(ex + 12, ey - 6); c.closePath(); c.fill(); c.strokeStyle = '#efe7cf'; c.lineWidth = 6; c.beginPath(); c.moveTo(ex + 12, ey + 14); c.lineTo(290, G(290) - 2); c.stroke(); c.strokeStyle = '#33c5dd'; c.lineWidth = 3; c.setLineDash([9, 8]); c.lineDashOffset = -t * 34; c.stroke(); c.setLineDash([]);
  // 沿海抽水井與房舍
  for (const x of [682, 728]) { const y = G(x); c.strokeStyle = '#efe7cf'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x, 300); c.stroke(); if (sim.pump > .04) { c.strokeStyle = '#33c5dd'; c.lineWidth = 3; c.setLineDash([8, 9]); c.lineDashOffset = t * (20 + sim.pump * 60); c.stroke(); c.setLineDash([]); } c.fillStyle = '#12302f'; c.fillRect(x - 8, y - 22, 16, 12); }
  for (const [x, col] of [[704, '#c9654a'], [752, '#d9a53e'], [660, '#6b8f9a']]) { const y = G(x) + 2; c.save(); c.translate(x, y); c.rotate((sink / 34) * (x < 700 ? .16 : x > 740 ? -.16 : .05)); c.fillStyle = '#f4efe2'; c.fillRect(-13, -20, 26, 20); c.fillStyle = col; c.beginPath(); c.moveTo(-17, -20); c.lineTo(0, -33); c.lineTo(17, -20); c.fill(); c.restore(); }
  if (sink > 2) { c.strokeStyle = '#c23c26'; c.lineWidth = 2.5; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(600, lerp(128, 196, (600 - 170) / 630)); c.lineTo(790, lerp(128, 196, (790 - 170) / 630)); c.stroke(); c.setLineDash([]); }
  // 文字
  const T = (s, x, y, col = '#12302f', al = 'center', z = 21) => { c.font = `700 ${z}px ${F}`; c.textAlign = al; c.lineWidth = 5; c.strokeStyle = 'rgba(247,251,249,.88)'; c.lineJoin = 'round'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
  T('二峰圳（取水）', 212, 96, '#0a5f6b'); T('人工湖（存水）', 392, 108, '#0a5f6b'); T('農田', 560, 142); T('沿海聚落', 706, 122); T('海', 940, 190, '#1c5b75'); T('地下水面', 520, Math.min(wt(520) + 26, 300), '#0a5f6b', 'center', 19); T('黏土層', 900, 340, '#5b3820', 'center', 19); if (sim.salt > .06) T('海水入侵', 850, 392, '#a83a26', 'center', 19); if (sink > 2) T('地面下沉', 640, 240, '#c23c26', 'center', 19); T(`${month} 月`, 24, 34, '#12302f', 'left', 25);
}
/** 儀表板用：濁度過濾前後對照瓶 */
export function drawJars(cv, t, n1, n2) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height; c.clearRect(0, 0, w, h); const mud = clamp(Math.log10(n2) / 3, 0, 1);
  const jar = (x, col, dots, dc) => { c.fillStyle = '#dfe9e6'; c.beginPath(); c.roundRect(x, 26, 120, 128, 14); c.fill(); c.save(); c.clip(); c.fillStyle = col; c.fillRect(x, 48 + Math.sin(t * 2 + x) * 1.5, 120, 110); c.fillStyle = dc; for (let i = 0; i < dots; i++) { const px = x + 6 + (i * 47.3) % 108, py = 56 + ((i * 31.7 + t * (5 + i % 7)) % 94); c.beginPath(); c.arc(px, py, 1.5 + i % 3, 0, 7); c.fill(); } c.restore(); c.strokeStyle = '#48625f'; c.lineWidth = 3; c.beginPath(); c.roundRect(x, 26, 120, 128, 14); c.stroke(); };
  jar(14, `rgba(${lerp(150, 158, mud)},${lerp(180, 122, mud)},${lerp(160, 66, mud)},${lerp(.35, .95, mud)})`, Math.round(mud * 90), 'rgba(88,58,24,.75)'); jar(426, 'rgba(74,190,206,.55)', 3, 'rgba(255,255,255,.8)');
  c.fillStyle = '#b39b70'; c.beginPath(); c.roundRect(168, 26, 224, 128, 10); c.fill(); c.save(); c.clip(); for (let i = 0; i < 190; i++) { const x = 168 + (i * 53.9) % 224, y = 26 + (i * 29.3) % 128, r = lerp(11, 3, (x - 168) / 224) * (.7 + (i % 4) * .16); c.fillStyle = ['#8a7a58', '#9d8d6a', '#77694c', '#a99a78'][i % 4]; c.beginPath(); c.ellipse(x, y, r * 1.2, r, i, 0, 7); c.fill(); }
  for (let i = 0; i < 46; i++) { const p = (t * .13 + i / 46) % 1, x = 164 + p * 236, y = 40 + (i * 37) % 104 + Math.sin(p * 20 + i) * 5; const k = Math.pow(p, .6); c.fillStyle = `rgb(${lerp(lerp(120, 126, mud), 120, k)},${lerp(lerp(190, 84, mud), 240, k)},${lerp(lerp(180, 36, mud), 250, k)})`; c.beginPath(); c.arc(x, y, 3.6, 0, 7); c.fill(); } c.restore();
  c.font = `700 20px ${F}`; c.textAlign = 'center'; c.fillStyle = '#12302f'; c.fillText('過濾前', 74, 18); c.fillText('砂礫石層', 280, 18); c.fillText('過濾後', 486, 18); c.font = `700 23px ${F}`; c.fillStyle = '#8a5a1f'; c.fillText(`${Math.round(n2)} NTU`, 74, 184); c.fillStyle = '#0a7886'; c.fillText(`${n1.toFixed(1)} NTU`, 486, 184); c.fillStyle = '#48625f'; c.font = `500 19px ${F}`; c.fillText(`濁度降低約 ${(100 - n1 / n2 * 100).toFixed(1)}%`, 280, 184);
}
