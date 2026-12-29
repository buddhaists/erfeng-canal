import { STATIONS, QUIZ, BELIEFS, ACTIONS } from './data.js';
import { sound } from './audio.js';
const KEY = 'erfeng.v1', $ = s => document.querySelector(s);
export const store = Object.assign({ visited: {}, quiz: {}, belief: {}, words: '', act: {}, name: '', gate: {} }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { } };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 依站點固定錯開選項順序，避免答案總在同一格
const mix = (id, L) => { const k = [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % L.length; return L.map((_, j) => { const i = (j + k) % L.length; return [L[i], i]; }); };
export function quizHTML(id) { const q = QUIZ[id], ok = store.quiz[id]; return `<h2>站點任務</h2><p>${q[0]}</p><div class="opts">${mix(id, q[1]).map(([a, i]) => `<button data-q="${i}" class="${ok && i === q[2] ? 'ok' : ''}" ${ok ? 'disabled' : ''}>${a}</button>`).join('')}</div><p class="fb" aria-live="polite">${ok ? '已收集這滴伏流水。' + q[3] : ''}</p>`; }
export function bindQuiz(root, id, done) { root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = QUIZ[id], ok = +b.dataset.q === q[2]; b.classList.add(ok ? 'ok' : 'no'); b.disabled = true; sound.chime(ok); root.querySelector('.fb').textContent = ok ? '答對了，收集到一滴伏流水！' + q[3] : '再想想看。提示：回頭聽聽這一站的解說，或切換視角觀察。'; if (ok) { store.quiz[id] = 1; save(); root.querySelectorAll('[data-q]').forEach(x => x.disabled = true); done?.(); } }); }

const drop = '<svg><use href="#i-water"/></svg>';
let api, tab = 'know';
export function initLearn(a) { api = a; $('#learn .x').onclick = close; $('#learn').onclick = e => { if (e.target.id === 'learn') close(); }; document.querySelectorAll('#learn .tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); }); }
const close = () => { $('#learn').hidden = true; $('#bLearn').focus(); };
export function openLearn(t) { tab = t || tab; $('#learn').hidden = false; render(); $('#learn .x').focus(); }
function render() {
  document.querySelectorAll('#learn .tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); const el = $('#learn .body'); el.scrollTop = 0; const got = Object.keys(store.quiz).length;
  if (tab === 'know') {
    el.innerHTML = `<h3>收集 ${STATIONS.length} 滴伏流水</h3><p>飛到每一站，完成站點任務就能收集一滴水。目前收集到 ${got} 滴。</p><div class="drops">${STATIONS.map((s, i) => `<button data-i="${i}" class="${store.quiz[s.id] ? 'got' : ''}">${drop}<span>${s.name}</span></button>`).join('')}</div>
    <h3>四個觀察重點</h3><p>一、比較「豐水期」和「枯水期」：河面、溢流堰和地下水位，哪一個變化最大？</p><p>二、切換「地下剖面」：水依序穿過哪些東西才進入廊道？</p><p>三、打開「水銀行模擬」：關掉人工湖補注，播放三年，沿海地區會發生什麼事？</p><p>四、看高程剖面圖：為什麼渠道的水面線一定要高於林邊溪、又要低於起點？</p>`;
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { close(); api.goto(+b.dataset.i, true); });
  } else if (tab === 'belief') {
    el.innerHTML = `<p>這裡沒有標準答案。選出最接近你想法的說法，再和同學交換理由，聽完別人的看法後可以改變選擇。</p>${BELIEFS.map(b => `<h3>${b.q}</h3><div class="opts" data-b="${b.id}">${b.a.map((x, i) => `<button data-v="${i}" class="${store.belief[b.id] === i ? 'sel' : ''}" aria-pressed="${store.belief[b.id] === i}">${x}</button>`).join('')}</div>`).join('')}<h3>寫下我相信的事</h3><textarea id="words" rows="3" maxlength="120" placeholder="我相信水……，因為……">${esc(store.words)}</textarea><p class="note">內容只存在這台裝置的瀏覽器，不會上傳。</p>`;
    el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const p = b.parentNode; store.belief[p.dataset.b] = +b.dataset.v; save(); p.querySelectorAll('button').forEach(x => { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', x === b); }); }); $('#words').oninput = e => { store.words = e.target.value; save(); };
  } else {
    el.innerHTML = `<h3>選擇我做得到的行動</h3><p>勾選這個星期就能開始的事。後面的數字是每人每天大約可以省下的水，為教學估計值。</p>${ACTIONS.map(a => `<label class="chk"><input type="checkbox" data-a="${a[0]}" ${store.act[a[0]] ? 'checked' : ''}><span>${a[1]}</span><em>${a[2] ? '約 ' + a[2] + ' 公升' : '守護行動'}</em></label>`).join('')}<p class="sum" id="sum" aria-live="polite"></p>
    <h3>領取守水承諾書</h3><input type="text" id="nm" maxlength="14" placeholder="姓名或小組名稱（可用暱稱）" value="${esc(store.name)}" aria-label="姓名或小組名稱"><button class="btn" id="cert">下載承諾書圖片</button> <button class="btn alt" id="reset">清除學習紀錄</button>`;
    const sum = () => { const l = ACTIONS.reduce((s, a) => s + (store.act[a[0]] ? a[2] : 0), 0); $('#sum').innerHTML = l ? `我每天可以省下約 <b>${l}</b> 公升。如果全班 28 人一起做一年，大約是 <b>${Math.round(l * 28 * 365 / 1000)}</b> 立方公尺。` : '選擇一項行動，看看累積起來的力量。'; }; sum();
    el.querySelectorAll('[data-a]').forEach(c => c.onchange = () => { store.act[c.dataset.a] = c.checked; save(); sum(); }); $('#nm').oninput = e => { store.name = e.target.value; save(); }; $('#cert').onclick = cert;
    $('#reset').onclick = e => { if (e.target.dataset.sure) { Object.assign(store, { visited: {}, quiz: {}, belief: {}, words: '', act: {}, name: '', gate: {} }); save(); api.refresh(); render(); } else { e.target.dataset.sure = 1; e.target.textContent = '再按一次確認清除'; } };
  }
}
function cert() {
  const c = document.createElement('canvas'), W = 1600, H = 1130; c.width = W; c.height = H; const x = c.getContext('2d'), S = '"Noto Serif TC","PMingLiU","Microsoft JhengHei",serif', F = '"Noto Sans TC","Microsoft JhengHei",sans-serif'; x.fillStyle = '#f3f8f6'; x.fillRect(0, 0, W, H); x.fillStyle = '#12302f'; x.fillRect(0, 0, W, 250); 
  for (let i = 0; i < 40; i++) { x.save(); x.translate(20 + i * 40, 250); x.rotate(Math.PI / 4); x.fillStyle = i % 2 ? '#e9a820' : '#c23c26'; x.fillRect(-11, -11, 22, 22); x.restore(); }
  for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 20)x.lineTo(i, H - 130 + k * 34 + Math.sin(i / 120 + k * 1.7) * 18); x.lineTo(W, H); x.fillStyle = ['#8fc9c6', '#3d9ba3', '#0a7886'][k]; x.fill(); }
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = `700 84px ${S}`; x.fillText('二峰圳守水承諾書', W / 2, 150); x.fillStyle = '#12302f'; x.font = `700 58px ${S}`; x.fillText(store.name || '守水夥伴', W / 2, 372); x.font = `34px ${F}`; x.fillText(`完成飛越二峰圳的旅程，收集 ${Object.keys(store.quiz).length}／${STATIONS.length} 滴伏流水`, W / 2, 438);
  const wrap = (t, y, max, lh, f) => { x.font = f; let l = ''; for (const ch of t) { if (x.measureText(l + ch).width > max) { x.fillText(l, W / 2, y); y += lh; l = ch; } else l += ch; } x.fillText(l, W / 2, y); return y + lh; }; let y = 520; if (store.words) { x.fillStyle = '#0a7886'; y = wrap('「' + store.words + '」', y, 1250, 52, `700 38px ${S}`) + 14; }
  x.fillStyle = '#12302f'; const acts = ACTIONS.filter(a => store.act[a[0]]).slice(0, 6); x.font = `32px ${F}`; (acts.length ? acts : [[0, '每天想一想：我用的水從哪裡來？']]).forEach(a => { x.fillText('✓ ' + a[1], W / 2, y); y += 48; }); x.fillStyle = '#fff'; x.font = `28px ${F}`; x.fillText(new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }), W / 2, H - 24);
  const a = document.createElement('a'); a.download = '二峰圳守水承諾書.png'; a.href = c.toDataURL('image/png'); a.click();
}
