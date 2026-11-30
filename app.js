import { LENGTHS, CATEGORIES, SUBTYPES, COLORS, OCCASIONS, STYLES, BODY_SHAPES, UNDERTONES, colorById, subtypeOf, occById } from './data.js';
import { db, uid } from './db.js';
import { searchCity, forecast, climate } from './weather.js';
import { generate, evaluate, planWeek, slim, hydrate, shoppingSuggestions, pieces, itemLabel, fOf, wOf, outfitKey, fromIds, styleClashes, isAvailable, laundryOf, washEveryOf, defaultWashEvery, markWorn, markClean, releaseWorn, setBanned, isBanned, banCore, buyAdvice, GOOD_SCORE } from './engine.js';
import { fileToImage, toCanvas, canvasToData, removeBackgroundAI, removeBackgroundSimple, dominantColor, placeholderSVG, loadImage, trim } from './imaging.js';
import { renderTryOn, SKINS, HAIRS } from './avatar.js';
import { aiTag, dailyAdvice, geminiPick, shopAdvice } from './ai.js';
import { listModels, cachedModels, workingModel, FALLBACK } from './gemini.js';
import { recognize } from './clip.js';
import { prepare, generateWithGemini, generateWithCloudflare } from './realphoto.js';

export const APP_VERSION = '30/11 · bản 20';
const PALETTES = [
  { id: 'pink', name: 'Hồng dâu sữa', sub: 'ngọt ngào, nổi bật', c1: '#ffe1ec', c2: '#d6336c', meta: '#d6336c' },
  { id: 'latte', name: 'Kem latte', sub: 'nhẹ nhàng kiểu Hàn', c1: '#eadbc8', c2: '#7a4e2d', meta: '#7a4e2d' },
  { id: 'mint', name: 'Xanh mint', sub: 'mát mắt, tươi tắn', c1: '#cff2e4', c2: '#1e8a66', meta: '#1e8a66' },
];
function applyPalette(id) {
  const pl = PALETTES.find(p => p.id === id) || PALETTES[0];
  document.documentElement.dataset.palette = pl.id;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', pl.meta);
  try { localStorage.setItem('phoido-palette', JSON.stringify(pl.id)); } catch {}
}

// ================= TRẠNG THÁI =================
const S = {
  tab: 'outfit',
  items: [],
  profile: {},
  settings: {},
  plan: null,
  fc: [],         // dự báo nơi ở
  fcWeekend: [],  // dự báo nơi đi chơi cuối tuần
  occ: 'hoc',
  dayOffset: 0,
  anchorId: null,
  results: null,
  tryon: {},      // bộ đang mặc thử {top, bottom, ...}
  looks: {},      // ảnh thật (AI) đã lưu cho từng bộ
  advice: null,   // lời khuyên Gemini đã lấy hôm nay
  tryonSel: null,
  closetFilter: 'all',
  history: [],
};
const DEFAULT_PROFILE = { name: '', styles: ['korean', 'street', 'feminine'], bodyShape: '', undertone: '', height: '', occasions: ['hoc', 'choi'], weekdayOcc: 'hoc', skin: SKINS[1], hair: HAIRS[0], hairStyle: 'long', avatarMode: 'draw', avatarPhoto: null };
const DEFAULT_SETTINGS = { location: { name: 'Hà Nội', label: 'Hà Nội, Việt Nam', lat: 21.0245, lon: 105.8412 }, weekendLocation: null, aiKey: '', aiModel: 'auto', imageModel: 'auto', aiPick: true };

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = () => $('#main');

// ================= KHỞI ĐỘNG =================
async function init() {
  S.items = (await db.allItems()) || [];
  S.items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  for (const it of releaseWorn(S.items)) db.putItem(it); // giày, túi… mặc hôm qua thì hôm nay sẵn sàng lại
  for (const it of S.items) {
    if (it.name === 'Boots da đen cổ cao') { it.name = 'Boots da đen cao bắp chân'; db.putItem(it); } // sửa tên theo thực tế
    if (it.subtype === 'boots' && !it.len && /bắp chân/.test(it.name || '')) { it.len = 'midcalf'; it.sizeNote = it.sizeNote || 'cổ boots cao khoảng 20–25 cm, cách đầu gối khoảng 15 cm'; db.putItem(it); }
  }
  S.profile = { ...DEFAULT_PROFILE, ...((await db.get('profile')) || {}) };
  S.settings = { ...DEFAULT_SETTINGS, ...((await db.get('settings')) || {}) };
  // bản cũ lưu cứng tên model (gemini-2.5-flash…) → chuyển sang Tự chọn để app tự tìm model còn dùng được
  if (!S.settings.modelAuto2) { S.settings.aiModel = 'auto'; S.settings.imageModel = 'auto'; S.settings.modelAuto2 = 1; db.set('settings', S.settings); }
  S.plan = (await db.get('plan')) || null;
  S.history = (await db.get('history')) || [];
  S.banned = (await db.get('banned')) || []; setBanned(S.banned);
  try { for (const l of (await db.allLooks()) || []) S.looks[l.key] = l; } catch {}
  S.advice = (await db.get('advice')) || null;
  S.occ = defaultOcc(new Date());
  applyPalette(S.settings.palette || 'pink');
  const ui = restoreUI();
  bindNav();
  render();
  if (ui?.y) requestAnimationFrame(() => window.scrollTo(0, ui.y));
  if (ui?.status) openStatus(ui.status);
  loadWeather();
  // điện thoại hay "đóng ngầm" app khi chuyển sang ứng dụng khác: lưu lại để mở lại đúng chỗ cũ
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveUI(); });
  window.addEventListener('pagehide', saveUI);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

function defaultOcc(d) {
  const wd = d.getDay();
  return wd === 0 || wd === 6 ? 'choi' : (S.profile.weekdayOcc || 'hoc');
}

async function loadWeather() {
  try {
    S.fc = await forecast(S.settings.location);
    if (S.settings.weekendLocation) S.fcWeekend = await forecast(S.settings.weekendLocation);
  } catch (e) { S.fc = []; S.weatherErr = true; }
  if (['outfit', 'week'].includes(S.tab)) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

// ===== Ghi nhớ màn hình đang xem (để quay lại app không bị về trang đầu) =====
const UI_KEY = 'phoido-ui';
function saveUI() {
  try {
    const r = S.results;
    const results = r ? { source: r.source, note: r.note, seen: r.seen, shop: r.shop,
      list: r.list.map(o => ({ ...slim(o), key: o.key, score: o.score, why: o.why, tips: o.tips, ai: o.ai, name: o.name })) } : null;
    const status = document.querySelector('.sheet[data-kind=status]') ? statusTab : null;
    localStorage.setItem(UI_KEY, JSON.stringify({ t: Date.now(), day: ymd(new Date()), tab: S.tab, y: Math.round(window.scrollY), occ: S.occ, dayOffset: S.dayOffset,
      anchorId: S.anchorId, lastWear: S.lastWear, closetFilter: S.closetFilter, closetSort: S.closetSort, results, status }));
  } catch (e) { console.warn(e); }
}
function restoreUI() {
  let u; try { u = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); } catch { u = null; }
  if (!u || Date.now() - u.t > 12 * 3600e3) return null; // để quá 12 tiếng thì mở lại từ đầu
  if (['outfit', 'week', 'closet', 'tryon', 'me'].includes(u.tab) && !location.hash) location.replace('#' + u.tab);
  S.closetFilter = u.closetFilter || 'all'; S.closetSort = u.closetSort;
  if (u.day === ymd(new Date())) { // cùng ngày mới giữ lựa chọn và bộ đồ đang xem
    S.lastWear = u.lastWear || null;
    S.occ = u.occ || S.occ; S.dayOffset = u.dayOffset || 0; S.anchorId = u.anchorId || null;
    if (u.results) {
      const list = u.results.list.map(x => { const o = hydrate(x, S.items); return o ? { ...o, key: x.key, score: x.score, why: x.why, tips: x.tips, ai: x.ai, name: x.name } : null; }).filter(Boolean);
      if (list.length) S.results = { ...u.results, list };
    }
  }
  return u;
}

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayFc = (date, list = S.fc) => list.find(x => x.date === ymd(date));
const WD = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const fmtDate = d => `${WD[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;

// ================= ĐIỀU HƯỚNG =================
// Nút "Quay lại" của điện thoại: đóng bảng đang mở, hoặc về tab trước đó (không văng ra trang đầu)
const scrollPos = {};
let skipPop = 0;
function goTab(tab, { top = false } = {}) {
  if (tab === S.tab) { if (top) window.scrollTo(0, 0); return; }
  scrollPos[S.tab] = window.scrollY;
  S.tab = tab;
  history.pushState({ tab }, '', '#' + tab);
  render();
  window.scrollTo(0, top ? 0 : scrollPos[tab] || 0);
}
function onPop(e) {
  if (skipPop > 0) { skipPop--; return; }
  const open = document.querySelectorAll('.sheet-wrap');
  if (open.length) {
    removeSheet(open[open.length - 1]);
    if (open.length > 1) history.pushState({ tab: S.tab, overlay: true }, '');
    return;
  }
  const tab = e.state?.tab || 'outfit';
  if (tab !== S.tab) { scrollPos[S.tab] = window.scrollY; S.tab = tab; render(); requestAnimationFrame(() => window.scrollTo(0, scrollPos[tab] || 0)); }
}

function bindNav() {
  const t0 = (location.hash || '').slice(1);
  if (['outfit', 'week', 'closet', 'tryon', 'me'].includes(t0)) S.tab = t0;
  history.replaceState({ tab: S.tab }, '', '#' + S.tab);
  window.addEventListener('popstate', onPop);
  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => {
    const tab = b.dataset.tab;
    if (document.querySelector('.sheet-wrap')) { // đang mở bảng: đóng bảng, thay luôn bước lịch sử đó bằng tab mới
      document.querySelectorAll('.sheet-wrap').forEach(removeSheet);
      scrollPos[S.tab] = window.scrollY; S.tab = tab;
      history.replaceState({ tab }, '', '#' + tab); render(); window.scrollTo(0, scrollPos[tab] || 0); return;
    }
    goTab(tab, { top: tab === S.tab });
  }));
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);
}

function render() {
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const v = { outfit: viewOutfit, week: viewWeek, closet: viewCloset, tryon: viewTryOn, me: viewMe }[S.tab];
  main().innerHTML = v();
}

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), ms);
}

// ================= THÀNH PHẦN DÙNG CHUNG =================
const thumb = (it, cls = '') => `<div class="thumb ${cls}" title="${esc(itemLabel(it))}"><img src="${it.image}" alt="${esc(itemLabel(it))}" loading="lazy"></div>`;

// ===== Lời khuyên hôm nay (Gemini) =====
const adviceKeyOf = o => ymd(new Date()) + '|' + S.occ + '|' + S.dayOffset + '|' + o.key;
function adviceBlock() {
  if (!S.settings.aiKey || S.results?.source === 'ai') return '';
  const o = S.results?.list?.[0]; if (!o) return '';
  const k = adviceKeyOf(o);
  const cur = S.advice && S.advice.k === k ? S.advice.text : '';
  return `<section class="card advice"><h3>💬 Lời khuyên hôm nay <small>(Gemini)</small></h3>
    ${cur ? `<p>${esc(cur)}</p>` : '<p class="muted small">Gemini sẽ nhận xét bộ đồ đứng đầu theo thời tiết hôm nay.</p>'}
    <button class="btn sm" data-act="advice">${cur ? '🔄 Hỏi lại' : '✨ Lấy lời khuyên'}</button></section>`;
}
async function getAdvice() {
  const o = S.results?.list?.[0]; if (!o) return;
  const d = new Date(); d.setDate(d.getDate() + S.dayOffset);
  const fc = dayFc(d);
  const btn = document.querySelector('[data-act=advice]');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang hỏi Gemini…'; }
  try {
    const text = await dailyAdvice(S.settings.aiKey, S.settings.aiModel, {
      weather: fc ? `${fc.tmin}–${fc.tmax}°C, ${fc.desc.toLowerCase()}${fc.rain >= 40 ? `, khả năng mưa ${fc.rain}%` : ''}` : 'chưa rõ',
      occasion: occById(S.occ).name.toLowerCase(),
      outfit: pieces(o).map(p => itemLabel(p)).join(', '),
    });
    S.advice = { k: adviceKeyOf(o), text }; await db.set('advice', S.advice);
  } catch (e) { toast(String(e.message || e).slice(0, 160), 5000); }
  render();
}

// ===== Lookbook: ảnh thật đã tạo cho từng bộ =====
const lookKey = o => ['top', 'bottom', 'dress', 'outer', 'shoes'].filter(k => o[k]).map(k => o[k].id).sort().join('|');
const mainKey = o => (o.dress ? [o.dress.id] : [o.top?.id, o.bottom?.id]).filter(Boolean).sort().join('|');
function findLook(o) {
  const exact = S.looks[lookKey(o)];
  if (exact) return { ...exact, exact: true };
  const mk = mainKey(o);
  const near = Object.values(S.looks).find(l => l.main === mk);
  return near ? { ...near, exact: false } : null;
}
let realTarget = null;

function outfitCard(o, opts = {}) {
  const look = findLook(o);
  const ps = pieces(o);
  const why = (o.why || []).slice(0, opts.short ? 2 : 6);
  const kIcon = { color: '🎨', occ: '📍', weather: '🌤️', style: '✨', shape: '💃', ai: '💡' };
  return `<article class="card outfit">
    ${o.ai ? `<div class="ai-head"><span class="tag">🤖 Gemini chọn</span>${o.name ? `<b>${esc(o.name)}</b>` : ''}</div>` : ''}
    ${look ? `<figure class="look"><img src="${look.img}" alt="Ảnh mặc thật của bộ này" loading="lazy"><figcaption>📸 ${look.exact ? 'Ảnh thật của bộ này' : 'Ảnh thật bộ gần giống (khác giày/áo khoác)'}</figcaption></figure>` : ''}
    <div class="ofit-top">
      <div class="collage">${ps.map(p => thumb(p)).join('')}</div>
      ${o.score != null ? `<div class="score" style="--s:${o.score}"><b>${o.score}</b><small>điểm</small></div>` : ''}
    </div>
    <ul class="names">${ps.map(p => `<li>${CATEGORIES[p.category].icon} ${esc(itemLabel(p))}</li>`).join('')}</ul>
    ${why.length ? `<div class="why"><h4>${o.ai ? 'Stylist Gemini nói' : 'Vì sao hợp?'}</h4><ul>${why.map(w => `<li><span>${kIcon[w.k] || '•'}</span>${esc(w.t)}</li>`).join('')}</ul></div>` : ''}
    ${!opts.short && o.tips?.length ? `<div class="tips"><h4>${o.ai ? 'Mẹo mặc' : 'Lưu ý'}</h4><ul>${o.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
    ${opts.actions || ''}
  </article>`;
}

function sheet(html, onMount) {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" data-act="close-sheet" aria-label="Đóng">✕</button>${html}</div>`;
  el.addEventListener('click', e => { if (e.target === el) closeSheet(); });
  document.body.appendChild(el);
  document.body.classList.add('noscroll');
  if (!history.state?.overlay) history.pushState({ tab: S.tab, overlay: true }, '');
  requestAnimationFrame(() => el.classList.add('open'));
  onMount && onMount(el);
  return el;
}
function removeSheet(el) {
  if (!el || el._closing) return;
  el._closing = true;
  el.classList.remove('open');
  setTimeout(() => { el.remove(); if (!document.querySelector('.sheet-wrap')) document.body.classList.remove('noscroll'); }, 200);
}
function closeSheet() {
  const all = [...document.querySelectorAll('.sheet-wrap')].filter(x => !x._closing);
  removeSheet(all[all.length - 1]);
  // đóng bằng nút trong app: bỏ luôn 1 bước lịch sử, trừ khi ngay sau đó lại mở bảng khác
  setTimeout(() => {
    if (!document.querySelector('.sheet-wrap') && history.state?.overlay) { skipPop++; history.back(); }
  }, 260);
}


const emptyCloset = () => `<div class="card empty">
  <p class="big">👗</p>
  <p>Tủ đồ đang trống. Hãy chụp hoặc tải ảnh quần áo lên để app bắt đầu phối đồ.</p>
  <div class="row"><button class="btn primary" data-act="add-item">＋ Thêm đồ</button><button class="btn" data-act="sample">Dùng đồ mẫu để thử</button></div>
</div>`;

// ================= TAB: PHỐI ĐỒ =================
function viewOutfit() {
  const p = S.profile;
  const d = new Date(); d.setDate(d.getDate() + S.dayOffset);
  const day = dayFc(d);
  const cl = climate(day);
  const anchor = S.items.find(i => i.id === S.anchorId);
  const hello = p.name ? `Chào ${esc(p.name)} 👋` : 'Hôm nay mặc gì? 👋';
  return `
  <header class="hero">
    <h1>${hello}</h1>
    <button class="weather" data-act="pick-city" aria-label="Đổi thành phố">
      <span>${day ? cl.label : S.weatherErr ? '⚠️ Chưa lấy được thời tiết' : '⏳ Đang lấy thời tiết…'}</span>
      <small>📍 ${esc(S.settings.location?.name || 'Chọn thành phố')} · ${fmtDate(d)}</small>
    </button>
  </header>
  ${!S.items.length ? emptyCloset() : `
  <section class="card">
    <h3>Mặc cho ngày nào?</h3>
    <div class="chips">${['Hôm nay', 'Ngày mai', 'Ngày kia'].map((t, i) => `<button class="chip ${S.dayOffset === i ? 'on' : ''}" data-act="day" data-v="${i}">${t}</button>`).join('')}</div>
    <h3>Đi đâu?</h3>
    <div class="chips">${OCCASIONS.map(o => `<button class="chip ${S.occ === o.id ? 'on' : ''}" data-act="occ" data-v="${o.id}">${o.icon} ${o.name}</button>`).join('')}</div>
    <h3>Món nhất định muốn mặc <small>(không bắt buộc)</small></h3>
    ${anchor ? `<div class="anchor">${thumb(anchor, 'sm')}<span>${esc(itemLabel(anchor))}</span><button class="link" data-act="anchor-clear">Bỏ chọn</button></div>`
      : `<button class="btn ghost wide" data-act="anchor-pick">📌 Chọn 1 món trong tủ</button>`}
    ${S.settings.aiKey ? `<h3>Ai chọn đồ?</h3>
    <div class="chips"><button class="chip ${useAI() ? 'on' : ''}" data-act="pick-mode" data-v="ai">🤖 Gemini (stylist)</button><button class="chip ${!useAI() ? 'on' : ''}" data-act="pick-mode" data-v="rule">📐 App tự chọn (không cần mạng)</button></div>`
      : `<p class="muted small">💡 Muốn đồ phối đẹp hơn? Dán Gemini API key ở tab <b>Tôi</b> để Gemini chọn đồ như stylist.</p>`}
    <button class="link" data-act="status-open">📋 Tình trạng đồ: ${S.items.filter(isAvailable).length} sẵn sàng · ${S.items.filter(i => laundryOf(i) === 'dirty').length} đã mặc · ${S.items.filter(i => laundryOf(i) === 'washing').length} đang giặt</button>
    <button class="btn primary wide big" data-act="go" ${S.loading ? 'disabled' : ''}>${S.loading ? '⏳ Gemini đang chọn đồ…' : '✨ Phối đồ cho mình'}</button>
  </section>
  <div id="results">${S.loading ? '<div class="card"><p>⏳ Stylist Gemini đang xem tủ đồ và thời tiết… (khoảng 5–15 giây)</p></div>' : S.results ? adviceBlock() + resultsHtml() : ''}</div>`}`;
}

function currentCtx() {
  const d = new Date(); d.setDate(d.getDate() + S.dayOffset);
  const recentKeys = new Set(S.history.slice(-5).map(h => h.key));
  const used = {};
  // món mặc 2 ngày gần đây bị trừ điểm nhẹ
  S.history.filter(h => Date.now() - h.t < 2 * 864e5).forEach(h => (h.ids || []).forEach(id => { used[id] = (used[id] || 0) + 0.3; }));
  return { occasion: S.occ, climate: climate(dayFc(d)), profile: S.profile, anchorId: S.anchorId, used, recent: recentKeys };
}

function runRules(note) {
  const ctx = currentCtx();
  const list = generate(S.items, ctx, 6);
  const anchor = S.items.find(i => i.id === S.anchorId);
  const needShop = anchor && (list.length < 3 || list.filter(o => o.score >= 65).length < 2);
  S.results = { list, source: 'rule', note, shop: needShop ? shoppingSuggestions(S.items, { profile: S.profile, anchor }).filter(s => s.priority === 0 || s.priority === 1).slice(0, 3) : [] };
}

const useAI = () => !!S.settings.aiKey && S.settings.aiPick !== false;

function weatherText(d) {
  const fc = dayFc(d);
  if (!fc) return 'chưa lấy được dự báo';
  return `${fc.tmin}–${fc.tmax}°C${fc.feels != null ? ` (cảm giác cao nhất ${fc.feels}°C)` : ''}, ${fc.desc.toLowerCase()}${fc.rain >= 30 ? `, khả năng mưa ${fc.rain}%` : ''}${S.settings.location?.name ? `, ở ${S.settings.location.name}` : ''}`;
}

// Gemini chọn đồ. Lỗi hoặc không có key thì quay về cách chọn cũ của app.
async function runOutfit(more = false) {
  if (!useAI()) { runRules(); return; }
  const d = new Date(); d.setDate(d.getDate() + S.dayOffset);
  const pool = S.items.filter(isAvailable);
  const anchor = S.items.find(i => i.id === S.anchorId);
  const poolIds = new Set(pool.map(i => i.id));
  const avoidIds = [...new Set(S.history.filter(h => Date.now() - h.t < 2 * 864e5).flatMap(h => h.ids || []))].filter(id => poolIds.has(id));
  const avoidOutfits = more && S.results?.source === 'ai' ? [...(S.results.seen || []), ...S.results.list.filter(o => o.ai).map(o => pieces(o).map(p => p.id))].slice(-9) : [];
  S.loading = true; render();
  try {
    const raw = await geminiPick(S.settings.aiKey, S.settings.aiModel, {
      items: pool, weather: weatherText(d), occasion: occById(S.occ).name.toLowerCase(),
      profile: S.profile, anchor, avoidIds, avoidOutfits: [...avoidOutfits, ...S.banned.map(x => x.ids)].slice(-30), count: 3,
    });
    const list = [], keys = new Set();
    for (const r of raw) {
      let ids = (r.ids || []).map(String);
      if (anchor && !ids.includes(anchor.id)) ids = [anchor.id, ...ids];
      const o = fromIds(ids, pool);
      if (!o) continue;
      const key = outfitKey(o);
      if (keys.has(key)) continue;
      if (styleClashes(o).some(c => c.pen >= 25)) { console.warn('Bỏ bộ Gemini lệch phong cách', r); continue; }
      if (isBanned(o)) continue;
      keys.add(key);
      list.push({ ...o, key, ai: true, name: r.name || '', score: null,
        why: (r.why || []).filter(Boolean).map(t => ({ k: 'ai', t: String(t) })),
        tips: r.tip ? [String(r.tip)] : [] });
    }
    if (!list.length) throw new Error('Gemini chọn món không có trong tủ');
    S.results = { list, source: 'ai', shop: [], seen: avoidOutfits };
  } catch (e) {
    console.warn(e);
    runRules('Gemini chưa chạy được nên app tự chọn tạm. ' + String(e.message || e).slice(0, 140));
  }
  S.loading = false;
}

function resultsHtml() {
  const { list, shop } = S.results;
  if (!list.length) return `<div class="card empty"><p>Chưa đủ đồ để phối. Cần ít nhất 1 áo + 1 quần/váy, hoặc 1 chiếc đầm.</p><button class="btn" data-act="add-item">＋ Thêm đồ</button></div>`;
  const src = S.results.source;
  return `<h2 class="sec">${src === 'ai' ? '🤖 Stylist Gemini gợi ý' : 'Gợi ý cho bạn'} (${list.length} bộ)</h2>
  ${S.results.note ? `<p class="small warn">⚠️ ${esc(S.results.note)}</p>` : ''}
  ${list.map((o, i) => outfitCard(o, { actions: `<div class="row">
      <button class="btn" data-act="tryon-res" data-i="${i}">🧍 Mặc thử</button>
      <button class="btn" data-act="real-res" data-i="${i}">✨ Ảnh thật</button>
      <button class="btn ghost" data-act="ban-res" data-i="${i}" aria-label="Không thích bộ này">👎</button>
      ${S.lastWear?.key === o.key ? `<button class="btn" data-act="wear-undo">↩️ Bỏ chọn</button>` : `<button class="btn primary" data-act="wear-res" data-i="${i}">✅ Chọn bộ này</button>`}</div>` })).join('')}
  ${src === 'ai' ? `<button class="btn wide" data-act="ai-more">🔄 Gemini gợi ý bộ khác</button>` : ''}
  ${shop.length ? `<div class="card shop"><h3>🛍️ Muốn phối món này đẹp hơn, nên có thêm:</h3>${shop.map(shopItem).join('')}</div>` : ''}`;
}

const shopItem = s => `<div class="shop-item"><div><b>${esc(s.title)}</b><p>${esc(s.reason)}</p></div><a class="btn sm" href="${s.link}" target="_blank" rel="noopener">Tìm mua</a></div>`;

// ================= TAB: LỊCH TUẦN =================
function weekDates(next) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const wd = (d.getDay() + 6) % 7; // 0 = thứ 2
  const mon = new Date(d); mon.setDate(d.getDate() - wd + (next ? 7 : 0));
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); return x; });
}

function viewWeek() {
  const p = S.profile, st = S.settings;
  const plan = S.plan;
  const days = plan?.days || [];
  return `
  <header class="hero"><h1>Lịch mặc đồ 7 ngày</h1><p class="muted">Thứ 2 đến thứ 6 không trùng bộ, cuối tuần đi chơi.</p></header>
  ${!S.items.length ? emptyCloset() : `
  <section class="card">
    <label class="field">Tuần
      <select id="wk-which"><option value="0">Tuần này</option><option value="1" ${new Date().getDay() === 0 || new Date().getDay() === 6 ? 'selected' : ''}>Tuần tới</option></select>
    </label>
    <label class="field">Thứ 2 đến thứ 6 bạn
      <select id="wk-occ">${OCCASIONS.filter(o => ['hoc', 'lam'].includes(o.id)).map(o => `<option value="${o.id}" ${p.weekdayOcc === o.id ? 'selected' : ''}>${o.name}</option>`).join('')}</select>
    </label>
    <div class="field">Cuối tuần đi chơi ở đâu?
      <button class="btn ghost wide" data-act="pick-city" data-target="weekend">📍 ${esc(st.weekendLocation?.label || (st.location?.label || 'Hà Nội') + ' (như nơi ở)')}</button>
    </div>
    <button class="btn primary wide big" data-act="plan">🗓️ Lên lịch cả tuần</button>
    <p class="muted small">Dự báo thời tiết chính xác nhất trong khoảng 7 ngày tới.</p>
  </section>
  ${days.map((d, i) => dayCard(d, i)).join('')}`}`;
}

function dayCard(d, i) {
  const date = new Date(d.date + 'T00:00');
  const o = hydrate(d.outfit, S.items);
  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
  const fcList = isWeekend && S.settings.weekendLocation ? S.fcWeekend : S.fc;
  const cl = climate(dayFc(date, fcList));
  const ev = o ? evaluate(o, { occasion: d.occasion, climate: cl, profile: S.profile }) : null;
  const today = ymd(new Date()) === d.date;
  return `<section class="day ${today ? 'today' : ''}">
    <div class="day-h"><b>${fmtDate(date)}${today ? ' · Hôm nay' : ''}</b><span class="tag">${occById(d.occasion).icon} ${occById(d.occasion).name}</span></div>
    <div class="muted small">${dayFc(date, fcList) ? cl.label : 'Chưa có dự báo (quá xa)'}${isWeekend && S.settings.weekendLocation ? ` · ${esc(S.settings.weekendLocation.name)}` : ''}</div>
    ${o ? outfitCard({ ...o, ...ev }, { short: true, actions: `<div class="row">
      <button class="btn sm" data-act="day-swap" data-i="${i}">🔄 Đổi bộ khác</button>
      <button class="btn sm" data-act="day-occ" data-i="${i}">📍 Đổi dịp</button>
      <button class="btn sm" data-act="day-try" data-i="${i}">🧍 Mặc thử</button>
      <button class="btn sm" data-act="day-more" data-i="${i}">💡 Chi tiết</button>
      <button class="btn sm" data-act="day-real" data-i="${i}">✨ Ảnh thật</button></div>` }) : '<p class="muted">Không đủ đồ để phối cho ngày này.</p>'}
  </section>`;
}

async function makePlan() {
  const next = $('#wk-which')?.value === '1';
  const occW = $('#wk-occ')?.value || 'hoc';
  S.profile.weekdayOcc = occW; db.set('profile', S.profile);
  const dates = weekDates(next);
  const days = dates.map(dt => {
    const we = dt.getDay() === 0 || dt.getDay() === 6;
    const fcList = we && S.settings.weekendLocation ? S.fcWeekend : S.fc;
    return { date: ymd(dt), occasion: we ? 'choi' : occW, climate: climate(dayFc(dt, fcList)) };
  });
  const res = planWeek(S.items, days, S.profile);
  S.plan = { created: Date.now(), days: res.map(d => ({ date: d.date, occasion: d.occasion, outfit: d.outfit })) };
  await db.set('plan', S.plan);
  render();
  toast('Đã lên lịch cả tuần ✨');
}

function swapDay(i, newOcc) {
  const days = S.plan.days;
  const d = days[i];
  if (newOcc) d.occasion = newOcc;
  const date = new Date(d.date + 'T00:00');
  const we = date.getDay() === 0 || date.getDay() === 6;
  const cl = climate(dayFc(date, we && S.settings.weekendLocation ? S.fcWeekend : S.fc));
  const used = {};
  days.forEach((x, j) => { if (j !== i && x.outfit) Object.values(x.outfit.ids).forEach(id => { used[id] = (used[id] || 0) + 1; }); });
  const cur = hydrate(d.outfit, S.items);
  const recent = new Set(days.map(x => hydrate(x.outfit, S.items)).filter(Boolean).map(outfitKey));
  d._skip = d._skip || [];
  if (cur && !newOcc) d._skip.push(outfitKey(cur));
  const list = generate(S.items, { occasion: d.occasion, climate: cl, profile: S.profile, used, recent }, 12);
  const pick = list.find(o => !d._skip.includes(o.key)) || list[0];
  if (pick) d.outfit = slim(pick);
  if (d._skip.length > 10) d._skip = [];
  db.set('plan', S.plan);
  render();
}

// ================= TAB: TỦ ĐỒ =================
const LAUNDRY = { clean: '✨ Sẵn sàng (sạch, trong tủ)', dirty: '👕 Đã mặc, chưa giặt', washing: '🫧 Đang giặt' };
const CONDITION = { good: '👍 Tốt', old: '🕰️ Cũ, sắp thanh lý', fix: '🪡 Hỏng, cần sửa' };
const dmy = t => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
const STATUS_FILTER = {
  ready: i => isAvailable(i), dirty: i => laundryOf(i) === 'dirty', washing: i => laundryOf(i) === 'washing',
  fix: i => i.condition === 'fix' || i.condition === 'old', stored: i => !!i.hidden,
};
const CLOSET_SORT = {
  new: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  old: (a, b) => (a.createdAt || 0) - (b.createdAt || 0),
  most: (a, b) => (b.wears || 0) - (a.wears || 0),
  idle: (a, b) => (a.lastWorn || 0) - (b.lastWorn || 0),
};
function itemBadge(it) {
  if (laundryOf(it) === 'dirty') return '<em class="b-dirty">Đã mặc</em>';
  if (laundryOf(it) === 'washing') return '<em class="b-wash">Đang giặt</em>';
  if (it.condition === 'fix') return '<em class="b-fix">Cần sửa</em>';
  if (it.hidden) return '<em>Tạm cất</em>';
  if (it.condition === 'old') return '<em class="b-old">Cũ</em>';
  return '';
}
// ---- Gợi ý nên mua thêm ----
let BUY = null;
function buyCtxs() {
  const cls = S.fc.slice(0, 7).map(climate);
  const cl = cls.length ? cls.reduce((a, b) => (b.temp < a.temp ? b : a)) : { level: 'cool', temp: 14, rain: 0 };
  const occs = (S.profile.occasions?.length ? S.profile.occasions : ['hoc', 'choi']).slice(0, 2);
  return { cl, ctxs: occs.map(id => ({ occasion: id, climate: cl, label: occById(id).name })) };
}
function buyHtml() {
  if (!BUY) return '<p class="muted pad">⏳ Đang thử phối từng món mới với cả tủ đồ…</p>';
  const { r, cl } = BUY;
  const head = `<p class="muted small">Tính cho ${S.fc.length ? `ngày lạnh nhất tuần tới (${cl.temp}°C)` : `trời se lạnh khoảng ${cl.temp}°C (chưa có dự báo)`} và các dịp: ${BUY.labels}. Hiện tủ đồ phối được <b>${r.before.join(' / ')}</b> bộ đẹp (từ ${GOOD_SCORE} điểm).${r.hard.length ? ` Món đang khó phối: ${esc(r.hard.join(', '))}.` : ''}</p>`;
  const list = r.list.length ? r.list.map((x, i) => `<div class="buy-item">
      <div class="row-between"><b>${i + 1}. ${esc(x.name)}</b><span class="badge-gain">+${x.gain} bộ</span></div>
      <p class="small">${esc(x.desc)}</p>
      <p class="muted small">${x.byCtx.map(b => `${esc(b.label)}: +${b.n}`).join(' · ')}${x.saved.length ? ` · cứu được: ${esc(x.saved.join(', '))}` : ''}</p>
      ${x.examples.length ? `<p class="muted small">Ví dụ phối với: ${esc(x.examples[0])}</p>` : ''}
      <div class="chips"><a class="btn sm" href="${x.link}" target="_blank" rel="noopener">Tìm trên Musinsa</a><a class="btn sm ghost" href="https://shopee.vn/search?keyword=${encodeURIComponent(x.name)}" target="_blank" rel="noopener">Shopee</a></div>
    </div>`).join('') : '<p class="muted">Tủ đồ của bạn đã đủ món cơ bản, chưa cần mua thêm gì 🎉</p>';
  const ai = S.settings.aiKey ? `<div class="card soft"><b>💬 Gemini nhận xét</b>${BUY.ai ? `<p class="small pre">${esc(BUY.ai)}</p>` : '<p class="muted small">Gemini đọc tủ đồ và kết quả trên rồi gợi ý cụ thể màu, kiểu nên mua.</p>'}<button class="btn ghost" data-act="buy-ai">${BUY.ai ? '🔄 Hỏi lại' : '✨ Hỏi Gemini'}</button></div>` : '<p class="muted small">Dán key Gemini ở tab Tôi để Gemini viết thêm lời khuyên.</p>';
  return head + list + ai;
}
function openBuy() {
  const el = sheet(`<h2>🛍️ Nên mua thêm gì?</h2><div id="buy-body">${buyHtml()}</div>`);
  const sig = S.items.length + '|' + S.items.map(i => i.condition || '').join('');
  if (BUY && BUY.sig === sig) return;
  BUY = null; $('#buy-body', el) && ($('#buy-body').innerHTML = buyHtml());
  setTimeout(() => {
    const { cl, ctxs } = buyCtxs();
    const r = buyAdvice(S.items, { profile: S.profile, ctxs });
    BUY = { r, cl, sig, labels: ctxs.map(c => c.label.toLowerCase()).join(', ') };
    const b = document.getElementById('buy-body'); if (b) b.innerHTML = buyHtml();
  }, 60);
}
async function buyAI(btn) {
  btn.disabled = true; btn.textContent = '⏳ Đang hỏi Gemini…';
  try {
    const cnt = {}; S.items.forEach(i => { const k = itemLabel(i); cnt[i.category] = (cnt[i.category] || []).concat(k); });
    BUY.ai = await shopAdvice(S.settings.aiKey, S.settings.aiModel, {
      city: S.settings.location?.name || 'Hàn Quốc', weather: BUY.cl.label || `${BUY.cl.temp}°C`, occasions: BUY.labels, count: S.items.length,
      summary: Object.entries(cnt).map(([c, l]) => `${CATEGORIES[c]?.name || c}: ${l.join(', ')}`).join('; '),
      computed: BUY.r.list.map(x => `${x.name} (+${x.gain} bộ)`).join('; ') || 'không món nào tăng đáng kể',
    });
  } catch (e) { toast(String(e.message || e).slice(0, 160), 5000); }
  const b = document.getElementById('buy-body'); if (b) b.innerHTML = buyHtml();
}
function laundryCard() {
  const n = k => S.items.filter(STATUS_FILTER[k]).length;
  return `<button class="card status-card" data-act="status-open">
    <h3>📋 Tình trạng đồ</h3>
    <div class="st-row"><span><b>${n('ready')}</b>✨ Sẵn sàng</span><span><b>${n('dirty')}</b>👕 Đã mặc</span><span><b>${n('washing')}</b>🫧 Đang giặt</span></div>
    <small class="muted">Bấm để xem và đổi tình trạng từng món</small></button>`;
}
let statusTab = 'dirty';
function statusSheet() {
  const tabs = [['ready', '✨ Sẵn sàng'], ['dirty', '👕 Đã mặc'], ['washing', '🫧 Đang giặt']];
  const list = S.items.filter(STATUS_FILTER[statusTab]).sort(CLOSET_SORT[statusTab === 'ready' ? 'idle' : 'new']);
  const btns = it => {
    const l = laundryOf(it), b = [];
    if (l !== 'clean') b.push(`<button class="btn sm" data-act="l-set" data-id="${it.id}" data-v="clean">✨ Sạch</button>`);
    if (l === 'dirty') b.push(`<button class="btn sm" data-act="l-set" data-id="${it.id}" data-v="washing">🫧 Giặt</button>`);
    if (l === 'clean') b.push(`<button class="btn sm" data-act="l-set" data-id="${it.id}" data-v="dirty">👕 Đã mặc</button>`);
    return b.join('');
  };
  const row = it => `<div class="l-row"><img src="${it.image}" alt=""><div class="grow"><b>${esc(itemLabel(it))}</b><br><span class="small muted">${statusTab === 'ready' ? (it.wears ? `Mặc ${it.wears} lần · lần cuối ${dmy(it.lastWorn)}` : 'Chưa mặc lần nào') : it.lastWorn ? `Mặc ngày ${dmy(it.lastWorn)}` : ''}</span></div>${btns(it)}</div>`;
  const bulk = statusTab === 'dirty' && list.length ? `<div class="row wrap"><button class="btn sm" data-act="wash-all">🫧 Cho hết vào giặt</button><button class="btn sm primary" data-act="clean-all">✨ Sạch hết</button></div>`
    : statusTab === 'washing' && list.length ? `<div class="row wrap"><button class="btn sm primary" data-act="clean-all">✨ Giặt xong hết, cất vào tủ</button></div>` : '';
  return `<h2>📋 Tình trạng đồ</h2>
    <div class="chips">${tabs.map(([k, t]) => `<button class="chip ${statusTab === k ? 'on' : ''}" data-act="status-tab" data-v="${k}">${t} ${S.items.filter(STATUS_FILTER[k]).length}</button>`).join('')}</div>
    <p class="muted small">${{ ready: 'Đồ sạch trong tủ, app chỉ phối từ nhóm này. Món lâu chưa mặc xếp lên đầu.', dirty: 'Đồ đã mặc, chưa giặt. App sẽ không gợi ý các món này.', washing: 'Đồ đang giặt. Giặt xong bấm Sạch để quay lại tủ.' }[statusTab]}</p>
    ${bulk}
    ${list.length ? list.map(row).join('') : '<p class="muted pad">Không có món nào.</p>'}`;
}
function refreshStatusSheet() {
  const sh = document.querySelector('.sheet-wrap:last-of-type .sheet');
  if (sh && sh.dataset.kind === 'status') sh.innerHTML = '<button class="sheet-x" data-act="close-sheet" aria-label="Đóng">✕</button>' + statusSheet();
}
function openStatus(tab) {
  if (tab) statusTab = tab;
  sheet(statusSheet(), el => { el.querySelector('.sheet').dataset.kind = 'status'; });
}
function undoWear() {
  const w = S.lastWear; if (!w) return;
  for (const sn of w.snaps) {
    const it = S.items.find(i => i.id === sn.id); if (!it) continue;
    for (const [k, val] of Object.entries(sn.f)) { if (val === undefined) delete it[k]; else it[k] = val; }
    db.putItem(it);
  }
  const hi = S.history.map(h => h.key).lastIndexOf(w.key);
  if (hi >= 0) { S.history.splice(hi, 1); db.set('history', S.history); }
  S.lastWear = null;
}
function setLaundry(it, v) {
  if (v === 'clean') markClean(it); else it.laundry = v;
  db.putItem(it);
}

function viewCloset() {
  const f = S.closetFilter;
  const list = S.items.filter(i => f === 'all' || (STATUS_FILTER[f] ? STATUS_FILTER[f](i) : i.category === f)).sort(CLOSET_SORT[S.closetSort || 'new']);
  const nSt = k => S.items.filter(STATUS_FILTER[k]).length;
  const counts = Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, S.items.filter(i => i.category === c).length]));
  return `
  <header class="hero row-between"><div><h1>Tủ đồ</h1><p class="muted">${S.items.length} món · chạm vào món đồ để sửa hoặc xoá</p></div>
    <button class="btn primary" data-act="add-item">＋ Thêm</button></header>
  ${!S.items.length ? emptyCloset() : `
  ${S.items.some(i => i.needsReview) ? `<button class="card banner" data-act="review">🏷️ <b>${S.items.filter(i => i.needsReview).length} món chưa phân loại</b><span>Bấm để chọn loại áo/quần/giày… cho nhanh</span></button>` : ''}
  ${laundryCard()}
  <button class="card status-card buy-card" data-act="buy-open"><h3>🛍️ Nên mua thêm gì?</h3><small class="muted">App thử thêm từng món vào tủ, xem món nào phối được nhiều bộ mới nhất</small></button>
  <button class="link" data-act="reclass">🔄 Tự nhận diện lại loại đồ cho tất cả món</button>
  <div class="chips scroll">
    <button class="chip ${f === 'all' ? 'on' : ''}" data-act="cfilter" data-v="all">Tất cả ${S.items.length}</button>
    ${Object.entries(CATEGORIES).map(([k, c]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="cfilter" data-v="${k}">${c.icon} ${c.name} ${counts[k]}</button>`).join('')}
  </div>
  <div class="chips scroll">
    ${[['ready', '✨ Sẵn sàng'], ['dirty', '👕 Đã mặc'], ['washing', '🫧 Đang giặt'], ['fix', '🪡 Cũ / cần sửa'], ['stored', '📦 Tạm cất']].map(([k, t]) => `<button class="chip sm ${f === k ? 'on' : ''}" data-act="cfilter" data-v="${k}">${t} ${nSt(k)}</button>`).join('')}
  </div>
  <label class="field inline">Sắp xếp
    <select id="c-sort">${[['new', 'Mới nhập trước'], ['old', 'Nhập lâu nhất trước'], ['most', 'Mặc nhiều nhất'], ['idle', 'Lâu chưa mặc']].map(([k, t]) => `<option value="${k}" ${(S.closetSort || 'new') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  ${!list.length ? '<p class="muted pad">Không có món nào ở mục này.</p>' : ''}
  <div class="grid">${list.map(it => `<button class="item ${isAvailable(it) ? '' : 'off'}" data-act="edit-item" data-id="${it.id}">
      <img src="${it.image}" alt="" loading="lazy"><span class="dot" style="background:${colorById(it.color).hex}"></span>
      <small>${esc(itemLabel(it))}</small><small class="muted meta">${S.closetSort === 'most' || S.closetSort === 'idle' ? `Mặc ${it.wears || 0} lần` : it.createdAt ? `Nhập ${dmy(it.createdAt)}` : ''}</small>${itemBadge(it)}</button>`).join('')}</div>`}
`;
}

// ---- Thêm hàng loạt (hợp khi up nhiều ảnh trên máy tính) ----
function addChooser() {
  sheet(`<h2>Thêm đồ</h2>
    <button class="list-btn" data-act="add-one"><b>📷 Thêm từng món</b><br><span class="muted small">Chọn ảnh, chỉnh kỹ loại, màu, phong cách cho từng món.</span></button>
    <button class="list-btn" data-act="add-bulk"><b>📚 Thêm hàng loạt (nhiều ảnh)</b><br><span class="muted small">Chọn cả chục ảnh 1 lúc. App tự tách nền, tự đoán màu${S.settings.aiKey ? ' và loại đồ (Gemini)' : ''}, bạn phân loại nhanh sau.</span></button>
    <label class="check"><input type="checkbox" id="bulk-ai" checked> Tự tách nền bằng AI (khuyên dùng trên máy tính, lần đầu tải ~40MB)</label>`);
}

function pickBulk(cutAI) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
  input.onchange = () => input.files.length && bulkAdd([...input.files], cutAI);
  input.click();
}

async function bulkAdd(files, cutAI) {
  let stop = false;
  const el = sheet(`<h2>Đang thêm ${files.length} ảnh…</h2>
    <progress id="bk-p" max="${files.length}" value="0"></progress>
    <p id="bk-t" class="muted small">Chuẩn bị…</p>
    <div class="editor-img checker"><img id="bk-img" alt=""></div>
    <p class="muted small">Cứ để trang mở, đừng tắt. Đồ thêm xong được lưu ngay, dừng giữa chừng không mất.</p>
    <button class="btn wide" id="bk-stop">Dừng</button>`);
  el.querySelector('#bk-stop').onclick = () => { stop = true; };
  let aiOK = cutAI, done = 0, ok = 0, t = Date.now(); const bad = [];
  for (const f of files) {
    if (stop) break;
    const msg = el.querySelector('#bk-t');
    try {
      msg.textContent = `Ảnh ${done + 1}/${files.length}: ${f.name}`;
      let c = toCanvas(await fileToImage(f), 800), cut = false;
      if (aiOK) {
        try { c = await removeBackgroundAI(c, p => { msg.textContent = `Ảnh ${done + 1}/${files.length}: đang tải mô hình AI… ${p}%`; }); cut = true; }
        catch (e) { console.warn(e); aiOK = false; toast('Không tải được AI tách nền, sẽ giữ ảnh gốc. Sửa từng món sau cũng được.', 4000); }
      }
      if (cut) c = toCanvas(c, 600);
      const g = await recognize(c, pc => { msg.textContent = `Ảnh ${done + 1}/${files.length}: đang tải mô hình nhận diện lần đầu… ${pc}%`; }); // miễn phí trên máy; có key Gemini thì ghi đè bên dưới
      const it = { id: uid(), category: g.category, subtype: g.subtype, color: dominantColor(c), styles: [], name: '', createdAt: t--, needsReview: true, guess: g.conf, image: canvasToData(c, cut) };
      if (S.settings.aiKey) {
        try {
          const r = await aiTag(canvasToData(toCanvas(c, 512), false), S.settings.aiKey, S.settings.aiModel);
          if (CATEGORIES[r.category]) { it.category = r.category; it.subtype = (SUBTYPES[r.category].find(s => s.id === r.subtype) || SUBTYPES[r.category][0]).id; it.needsReview = false; delete it.guess; }
          if (COLORS.some(x => x.id === r.color)) it.color = r.color;
          if (Array.isArray(r.styles)) it.styles = r.styles.filter(s => STYLES.some(x => x.id === s)).slice(0, 3);
          if (r.name) it.name = r.name;
        } catch (e) { console.warn(e); }
      }
      await db.putItem(it); S.items.unshift(it);
      el.querySelector('#bk-img').src = it.image; ok++;
    } catch (e) { console.warn('Lỗi ảnh', f.name, e); bad.push(f.name); }
    done++;
    el.querySelector('#bk-p').value = done;
  }
  closeSheet();
  S.results = null; goTab('closet', { top: true }); render();
  toast(`Đã thêm ${ok}/${files.length} món ✅${bad.length ? ` · ${bad.length} ảnh lỗi` : ''}`, 5000);
  if (bad.length) setTimeout(() => alert(`${bad.length} ảnh không đọc được nên chưa thêm:\n${bad.slice(0, 15).join('\n')}${bad.length > 15 ? '\n…' : ''}\n\nThường do định dạng lạ. Hãy đổi sang JPG/PNG rồi thêm lại.`), 300);
  if (S.items.some(i => i.needsReview)) setTimeout(reviewSheet, 400);
}

function reviewSheet() {
  const list = S.items.filter(i => i.needsReview).sort((a, b) => (b.guess === 'low') - (a.guess === 'low'));
  if (!list.length) return;
  sheet(`<h2>Phân loại nhanh (${list.length} món)</h2>
    <p class="muted small">Bấm ô đầu tiên để chọn món đó là gì (áo, quần, váy, áo khoác, giày, túi, mũ…). App đã tự đoán loại và màu theo hình dáng; dòng nền vàng là món app chưa chắc, hãy xem kỹ. Muốn chỉnh kỹ hơn thì chạm món đó trong Tủ đồ.</p>
    ${list.map(it => `<div class="rv-row" data-id="${it.id}" ${it.guess === 'low' ? 'style="background:#fff4d6;border-radius:12px"' : ''}>
      <img src="${it.image}" alt="">
      <div class="rv-f">
        <select class="rv-type" aria-label="Loại đồ">${Object.entries(CATEGORIES).map(([k, c]) => `<optgroup label="${c.icon} ${c.name}">${SUBTYPES[k].map(st => `<option value="${k}:${st.id}" ${it.category === k && it.subtype === st.id ? 'selected' : ''}>${c.icon} ${st.name}</option>`).join('')}</optgroup>`).join('')}</select>
        <select class="rv-col">${COLORS.map(c => `<option value="${c.id}" ${it.color === c.id ? 'selected' : ''}>● ${c.name}</option>`).join('')}</select>
      </div>
      <button class="link danger" data-act="rv-del" data-id="${it.id}" aria-label="Xoá">🗑️</button>
    </div>`).join('')}
    <button class="btn primary wide big" data-act="rv-save">Lưu tất cả</button>`);
}

async function saveReview() {
  for (const row of document.querySelectorAll('.rv-row')) {
    const it = S.items.find(i => i.id === row.dataset.id); if (!it) continue;
    [it.category, it.subtype] = row.querySelector('.rv-type').value.split(':');
    it.color = row.querySelector('.rv-col').value;
    delete it.formality; delete it.warmth; it.needsReview = false; delete it.guess;
    await db.putItem(it);
  }
  closeSheet(); S.results = null; render(); toast('Đã phân loại xong 👌');
}

// ---- Thêm / sửa đồ ----
let addQueue = [];
function openAdd() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
  input.onchange = async () => {
    addQueue = [...input.files];
    if (addQueue.length) nextAdd();
  };
  input.click();
}

async function nextAdd() {
  const file = addQueue.shift();
  if (!file) return;
  const img = await fileToImage(file);
  const canvas = toCanvas(img, 800);
  const g0 = await recognize(canvas), draft = { id: uid(), category: g0.category, subtype: g0.subtype, color: dominantColor(canvas), styles: [], name: '', createdAt: Date.now(), _orig: canvas, _cur: canvas, _cut: false };
  itemEditor(draft, true);
}

function itemEditor(it, isNew) {
  const sub = SUBTYPES[it.category] || [];
  const st = subtypeOf(it);
  const html = `<h2>${isNew ? 'Thêm đồ mới' : 'Sửa món đồ'}${isNew && addQueue.length ? ` <small>(còn ${addQueue.length} ảnh)</small>` : ''}</h2>
  <div class="editor-img checker"><img id="ed-img" src="${it._cur ? canvasToData(it._cur, it._cut) : it.image}" alt=""></div>
  ${isNew || it._orig ? `<div class="row wrap">
    <button class="btn sm" data-act="cut-ai">✨ Tách nền bằng AI</button>
    <button class="btn sm" data-act="cut-simple">⚡ Tách nền nhanh</button>
    <button class="btn sm ghost" data-act="cut-undo">↩︎ Ảnh gốc</button>
  </div><p class="muted small" id="cut-msg">Tách nền giúp ghép lên người mẫu đẹp hơn. "AI" tải mô hình 1 lần (~40MB) rồi chạy trên máy. "Nhanh" hợp với ảnh chụp trên nền trơn.</p>` : `<div class="row wrap"><button class="btn sm" data-act="reimg">📷 Đổi ảnh</button></div>`}
  ${S.settings.aiKey ? `<button class="btn ghost wide" data-act="ai-tag">🤖 Tự nhận diện bằng Gemini</button>` : ''}
  <label class="field">Loại
    <select id="ed-cat">${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${it.category === k ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('')}</select></label>
  <label class="field">Kiểu
    <select id="ed-sub">${sub.map(s => `<option value="${s.id}" ${it.subtype === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
  <div class="field">Màu chính <small class="muted">(app tự đoán, sửa nếu sai)</small>
    <div class="swatches">${COLORS.map(c => `<button class="sw ${it.color === c.id ? 'on' : ''}" data-act="ed-color" data-v="${c.id}" title="${c.name}" style="background:${c.pattern ? 'repeating-linear-gradient(45deg,#f3d9e8 0 6px,#8a5ab4 6px 10px)' : c.hex}"></button>`).join('')}</div>
    <small id="ed-colorname">${colorById(it.color).name}</small></div>
  <div class="field">Phong cách <small class="muted">(chọn 1-3)</small>
    <div class="chips">${STYLES.map(s => `<button class="chip sm ${it.styles?.includes(s.id) ? 'on' : ''}" data-act="ed-style" data-v="${s.id}">${s.name}</button>`).join('')}</div></div>
  <label class="field">Độ trang trọng: <b id="ed-fv">${fOf(it)}</b>/5 <small class="muted">(1 = rất thoải mái, 5 = dự tiệc)</small>
    <input type="range" min="1" max="5" step="1" id="ed-f" value="${fOf(it)}"></label>
  <label class="field">Độ ấm: <b id="ed-wv">${['', 'Mỏng mát', 'Vừa', 'Ấm/dày'][wOf(it)]}</b>
    <input type="range" min="1" max="3" step="1" id="ed-w" value="${wOf(it)}"></label>
  <label class="field">Tên gọi <small class="muted">(không bắt buộc)</small>
    <input id="ed-name" value="${esc(it.name)}" placeholder="VD: ${esc(st.name)} ${esc(colorById(it.color).name.toLowerCase())}"></label>
  <h3>📏 Kích thước để AI vẽ đúng</h3>
  <div id="ed-sizebox">${sizeFields(it)}</div>
  <h3>💕 Gu riêng của bạn</h3>
  <div id="ed-prefs">${prefFields(it)}</div>
  <label class="field">Ghi chú gu <small class="muted">(Gemini sẽ đọc, VD: chỉ đi với váy)</small><input id="ed-stylenote" value="${esc(it.styleNote || '')}"></label>
  <h3>📋 Tình trạng</h3>
  <label class="field">Giặt giũ
    <select id="ed-laundry">${Object.entries(LAUNDRY).map(([k, t]) => `<option value="${k}" ${laundryOf(it) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label class="field">Cần giặt sau
    <select id="ed-wash">${[[1, 'Mỗi lần mặc'], [2, '2 lần mặc'], [3, '3 lần mặc'], [5, '5 lần mặc'], [10, '10 lần mặc'], [0, 'Không cần theo dõi (giày, túi…)']].map(([n, t]) => `<option value="${n}" ${washEveryOf(it) === n ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label class="field">Tình trạng đồ
    <select id="ed-cond">${Object.entries(CONDITION).map(([k, t]) => `<option value="${k}" ${(it.condition || 'good') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label class="field">Ngày nhập vào tủ <input type="date" id="ed-date" value="${it.createdAt ? ymd(new Date(it.createdAt)) : ymd(new Date())}"></label>
  <label class="check"><input type="checkbox" id="ed-hidden" ${it.hidden ? 'checked' : ''}> Tạm cất (trái mùa, không đưa vào phối đồ)</label>
  ${!isNew ? `<p class="muted small">Đã mặc ${it.wears || 0} lần${it.lastWorn ? ` · lần cuối ${dmy(it.lastWorn)}` : ''}${washEveryOf(it) ? ` · từ lần giặt trước: ${it.sinceWash || 0}/${washEveryOf(it)} lần` : ''}${it.lastWashed ? ` · giặt gần nhất ${dmy(it.lastWashed)}` : ''}</p>` : ''}
  <label class="field">Ghi chú <small class="muted">(VD: sứt cúc, giặt tay, mua ở…)</small> <input id="ed-note" value="${esc(it.note || '')}"></label>
  <div class="row">
    ${!isNew ? `<button class="btn danger" data-act="del-item">🗑️ Xoá</button>` : `<button class="btn ghost" data-act="skip-item">Bỏ qua</button>`}
    <button class="btn primary grow" data-act="save-item">Lưu</button>
  </div>`;
  const el = sheet(html);
  el._item = it; el._new = isNew;
}

function sizeFields(it) {
  const opts = LENGTHS[it.category] || [];
  return `${opts.length ? `<div class="field">${it.category === 'shoes' ? 'Giày/boots cao tới đâu?' : 'Dài tới đâu?'}
      <div class="chips">${opts.map(l => `<button class="chip sm ${it.len === l.id ? 'on' : ''}" data-act="ed-len" data-v="${l.id}">${esc(l.vi)}</button>`).join('')}</div></div>` : ''}
    <label class="field">Ghi chú kích thước <small class="muted">(VD: cao 22 cm, cách gối 15 cm)</small><input id="ed-size" value="${esc(it.sizeNote || '')}"></label>
    <label class="field">Chất liệu, form dáng <small class="muted">(VD: da trơn, ống ôm, đế bằng)</small><input id="ed-mat" value="${esc(it.material || '')}"></label>`;
}
function prefFields(it) {
  const pill = (id, kind) => { const x = S.items.find(i => i.id === id); return x ? `<span class="pref ${kind}">${esc(itemLabel(x))}<button data-act="pref-del" data-kind="${kind}" data-id="${id}" aria-label="Bỏ">✕</button></span>` : ''; };
  return `<div class="field">🚫 Không thích phối với<div class="chips">${(it.avoidWith || []).map(id => pill(id, 'avoid')).join('')}<button class="chip sm" data-act="pref-pick" data-kind="avoid">＋ Chọn món</button></div></div>
    <div class="field">💞 Thích phối với<div class="chips">${(it.loveWith || []).map(id => pill(id, 'love')).join('')}<button class="chip sm" data-act="pref-pick" data-kind="love">＋ Chọn món</button></div></div>`;
}
function prefPicker(kind) {
  const it = edItem(); const key = kind === 'avoid' ? 'avoidWith' : 'loveWith';
  const cur = new Set(it[key] || []);
  sheet(`<h2>${kind === 'avoid' ? '🚫 Không thích phối với' : '💞 Thích phối với'}</h2><p class="muted small">Chạm để chọn / bỏ chọn, xong bấm Xong.</p>
    <div class="grid">${S.items.filter(x => x.id !== it.id && x.category !== it.category).map(x => `<button class="item ${cur.has(x.id) ? 'sel' : ''}" data-act="pref-toggle" data-id="${x.id}"><img src="${x.image}" alt="" loading="lazy"><small>${esc(itemLabel(x))}</small></button>`).join('')}</div>
    <button class="btn primary wide" data-act="pref-done">Xong</button>`, el => { el._pref = { it, key, cur }; });
}

const edEl = () => { const all = [...document.querySelectorAll('.sheet-wrap')].filter(x => !x._closing); return all.find(x => x._item) && all[all.length - 1]._pref ? all.reverse().find(x => x._item) : all[all.length - 1]; };
const edItem = () => edEl()?._item;

async function cut(mode) {
  const it = edItem(); if (!it) return;
  const msg = $('#cut-msg');
  if (mode === 'undo') { it._cur = it._orig; it._cut = false; }
  else if (mode === 'simple') { it._cur = removeBackgroundSimple(it._orig); it._cut = true; }
  else {
    msg.textContent = '⏳ Đang tải mô hình AI tách nền (lần đầu hơi lâu)…';
    try {
      it._cur = await removeBackgroundAI(it._orig, p => { msg.textContent = `⏳ Đang tải mô hình… ${p}%`; });
      it._cut = true;
      msg.textContent = '✅ Đã tách nền.';
    } catch (e) {
      console.warn(e);
      it._cur = removeBackgroundSimple(it._orig); it._cut = true;
      msg.textContent = '⚠️ Không tải được AI (cần mạng). Đã dùng cách tách nhanh thay thế.';
    }
  }
  $('#ed-img').src = canvasToData(it._cur, it._cut);
  if (it._cut) {
    it.color = dominantColor(it._cur);
    refreshColor(it);
  }
}

function refreshColor(it) {
  edEl().querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.v === it.color));
  $('#ed-colorname').textContent = colorById(it.color).name;
}

async function saveItem() {
  const el = edEl(); const it = el._item;
  it.category = $('#ed-cat').value;
  it.subtype = $('#ed-sub').value;
  it.formality = +$('#ed-f').value;
  it.warmth = +$('#ed-w').value;
  it.name = $('#ed-name').value.trim();
  if ($('#ed-hidden')) it.hidden = $('#ed-hidden').checked;
  const lv = $('#ed-laundry').value;
  if (lv === 'clean' && laundryOf(it) !== 'clean') markClean(it); else it.laundry = lv;
  const we = +$('#ed-wash').value;
  if (we === defaultWashEvery(it)) delete it.washEvery; else it.washEvery = we;
  it.condition = $('#ed-cond').value;
  it.note = $('#ed-note').value.trim();
  it.sizeNote = $('#ed-size').value.trim(); it.material = $('#ed-mat').value.trim(); it.styleNote = $('#ed-stylenote').value.trim();
  for (const k of ['sizeNote', 'material', 'styleNote', 'len']) if (!it[k]) delete it[k];
  for (const k of ['avoidWith', 'loveWith']) if (!it[k]?.length) delete it[k];
  const dv = $('#ed-date').value;
  if (dv) { const nd = new Date(dv + 'T12:00').getTime(); if (!it.createdAt || ymd(new Date(it.createdAt)) !== dv) it.createdAt = nd; }
  it.needsReview = false;
  if (it._cur) {
    const c = it._cut ? it._cur : toCanvas(it._cur, 700);
    it.image = canvasToData(c, it._cut);
  }
  const clean = { ...it }; delete clean._orig; delete clean._cur; delete clean._cut;
  await db.putItem(clean);
  const idx = S.items.findIndex(x => x.id === it.id);
  if (idx >= 0) S.items[idx] = clean; else S.items.unshift(clean);
  closeSheet();
  S.results = null;
  render();
  toast(el._new ? 'Đã thêm vào tủ đồ 👚' : 'Đã lưu');
  if (el._new && addQueue.length) setTimeout(nextAdd, 250);
}

// ================= TAB: THỬ ĐỒ =================
function viewTryOn() {
  const o = S.tryon;
  const has = pieces(o).length;
  const ev = (o.top && o.bottom) || o.dress ? evaluate(o, { occasion: S.occ, climate: climate(dayFc(new Date())), profile: S.profile }) : null;
  const sel = S.items.find(i => i.id === S.tryonSel && pieces(o).includes(i));
  const f = sel?.fit || { s: 1, dx: 0, dy: 0 };
  return `
  <header class="hero row-between"><div><h1>Thử đồ ảo</h1><p class="muted">Chạm món đồ bên dưới để mặc / cởi.</p></div>
  ${has ? `<button class="btn sm ghost" data-act="tryon-clear">Cởi hết</button>` : ''}</header>
  <div class="tryon-wrap">
    ${has && findLook(o) ? `<figure class="look"><img src="${findLook(o).img}" alt="Ảnh mặc thật"><figcaption>📸 Ảnh thật đã lưu${findLook(o).exact ? '' : ' (bộ gần giống)'}</figcaption></figure>` : ''}
    <div class="stage checker-soft">${renderTryOn(o, S.profile, { selected: sel?.id })}</div>
    ${has ? `<button class="btn primary wide big" data-act="real-tryon" ${(o.top && o.bottom) || o.dress ? '' : 'disabled'}><span>📸 Tạo ảnh thật bộ này</span></button>${(o.top && o.bottom) || o.dress ? '' : '<p class="muted small center">Chọn thêm áo + quần/váy (hoặc 1 đầm) để tạo ảnh thật.</p>'}` : ''}
    ${ev ? `<div class="mini-score"><b>${ev.score}</b> điểm cho dịp ${occById(S.occ).name.toLowerCase()}</div>` : ''}
  </div>
  ${has ? `<section class="card">
    <h3>Chỉnh vị trí cho vừa người</h3>
    <div class="chips">${pieces(o).map(p => `<button class="chip sm ${sel?.id === p.id ? 'on' : ''}" data-act="tsel" data-id="${p.id}">${CATEGORIES[p.category].icon} ${esc(itemLabel(p))}</button>`).join('')}</div>
    ${sel ? `<label class="field">To / nhỏ <input type="range" id="fit-s" min="0.5" max="1.8" step="0.02" value="${f.s}"></label>
      <label class="field">Trái / phải <input type="range" id="fit-x" min="-80" max="80" step="1" value="${f.dx}"></label>
      <label class="field">Lên / xuống <input type="range" id="fit-y" min="-120" max="120" step="1" value="${f.dy}"></label>
      <button class="link" data-act="fit-reset">Đặt lại</button>` : '<p class="muted small">Chọn 1 món để chỉnh to nhỏ, vị trí. App sẽ nhớ cho lần sau.</p>'}
  </section>` : ''}
  ${ev ? `<details class="card"><summary><b>Vì sao bộ này hợp / chưa hợp?</b></summary>
    <ul class="plain">${ev.why.map(w => `<li>✔︎ ${esc(w.t)}</li>`).join('')}${ev.tips.map(t => `<li>💡 ${esc(t)}</li>`).join('')}</ul></details>` : ''}
  ${!S.items.length ? emptyCloset() : Object.entries(CATEGORIES).map(([k, c]) => {
    const list = S.items.filter(i => i.category === k);
    if (!list.length) return '';
    return `<h3 class="sec">${c.icon} ${c.name}</h3><div class="hscroll">${list.map(it => `<button class="pick ${o[k]?.id === it.id ? 'on' : ''}" data-act="twear" data-id="${it.id}"><img src="${it.image}" alt="${esc(itemLabel(it))}" loading="lazy"></button>`).join('')}</div>`;
  }).join('')}
  <p class="muted small pad">Muốn giống mình hơn? Vào tab <b>Tôi</b> để chỉnh màu da, tóc, dáng người hoặc dùng ảnh toàn thân của bạn.</p>`;
}

function wear(it) {
  const o = S.tryon;
  if (o[it.category]?.id === it.id) { delete o[it.category]; }
  else {
    o[it.category] = it;
    if (it.category === 'dress') { delete o.top; delete o.bottom; }
    if (it.category === 'top' || it.category === 'bottom') delete o.dress;
  }
  S.tryonSel = it.id;
  render();
}

// ================= TAB: TÔI =================
function viewMe() {
  const p = S.profile, st = S.settings;
  return `
  <header class="hero"><h1>Hồ sơ của tôi</h1><p class="muted">Càng điền đủ, app phối càng hợp với bạn.</p></header>
  <section class="card"><h3>🎨 Màu giao diện</h3>
    ${PALETTES.map(pl => `<button class="palette-opt ${(st.palette || 'pink') === pl.id ? 'on' : ''}" data-act="palette" data-v="${pl.id}"><span class="dots"><i style="background:${pl.c1}"></i><i style="background:${pl.c2}"></i></span><span><b>${pl.name}</b><small>${pl.sub}</small></span>${(st.palette || 'pink') === pl.id ? '<em>Đang dùng</em>' : ''}</button>`).join('')}
  </section>
  <section class="card"><h3>🚫 Bộ đã loại (${S.banned.length})</h3>
    ${S.banned.length ? S.banned.map((x, i) => `<div class="l-row"><div class="grow small">${esc(x.names.join(' + '))}<br><span class="muted">loại ngày ${dmy(x.t)}</span></div><button class="btn sm" data-act="unban" data-v="${i}">Khôi phục</button></div>`).join('') : '<p class="muted small">Chưa loại bộ nào. Gặp bộ không ưng, bấm 👎 dưới bộ đó là app sẽ không gợi ý lại nữa.</p>'}
  </section>
  <section class="card"><h3>📦 Phiên bản app: ${APP_VERSION}</h3>
    <p class="muted small">Vừa tải bản mới lên mà vẫn thấy số cũ? Bấm nút dưới (tủ đồ và dữ liệu vẫn giữ nguyên).</p>
    <button class="btn sm" data-act="force-update">🔄 Tải lại bản mới nhất</button></section>
  <section class="card">
    <h3>Người mẫu của bạn</h3>
    <div class="me-avatar">${renderTryOn({}, p)}</div>
    <div class="chips"><button class="chip ${p.avatarMode !== 'photo' ? 'on' : ''}" data-act="av-mode" data-v="draw">Người mẫu vẽ</button><button class="chip ${p.avatarMode === 'photo' ? 'on' : ''}" data-act="av-mode" data-v="photo">Ảnh của tôi</button></div>
    ${p.avatarMode === 'photo' ? `<p class="muted small">Chụp ảnh đứng thẳng, toàn thân, mặc đồ ôm gọn, nền trơn. App sẽ tách nền và dùng làm người mẫu.</p>
      <button class="btn wide" data-act="av-photo">📷 ${p.avatarPhoto ? 'Đổi ảnh' : 'Tải ảnh toàn thân'}</button><p class="muted small" id="av-msg"></p>` : `
    <div class="field">Màu da<div class="swatches">${SKINS.map(c => `<button class="sw ${p.skin === c ? 'on' : ''}" data-act="av-skin" data-v="${c}" style="background:${c}"></button>`).join('')}</div></div>
    <div class="field">Màu tóc<div class="swatches">${HAIRS.map(c => `<button class="sw ${p.hair === c ? 'on' : ''}" data-act="av-hair" data-v="${c}" style="background:${c}"></button>`).join('')}</div></div>
    <div class="field">Kiểu tóc<div class="chips">${[['long', 'Dài'], ['medium', 'Ngang vai'], ['short', 'Ngắn'], ['bun', 'Búi']].map(([k, n]) => `<button class="chip sm ${p.hairStyle === k ? 'on' : ''}" data-act="av-hs" data-v="${k}">${n}</button>`).join('')}</div></div>`}
  </section>
  <section class="card">
    <h3>Về bạn</h3>
    <label class="field">Tên gọi <input id="p-name" value="${esc(p.name)}" placeholder="VD: Bé Na"></label>
    <label class="field">Chiều cao (cm) <input id="p-height" type="number" inputmode="numeric" value="${esc(p.height)}" placeholder="VD: 155"></label>
    <label class="field">Dáng người <select id="p-shape">${BODY_SHAPES.map(b => `<option value="${b.id}" ${p.bodyShape === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}</select></label>
    <label class="field">Tông da <select id="p-tone">${UNDERTONES.map(b => `<option value="${b.id}" ${p.undertone === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}</select></label>
    <div class="field">Phong cách muốn hướng tới<div class="chips">${STYLES.map(s => `<button class="chip sm ${p.styles.includes(s.id) ? 'on' : ''}" data-act="p-style" data-v="${s.id}">${s.name}</button>`).join('')}</div></div>
    <div class="field">Bạn hay đi đâu?<div class="chips">${OCCASIONS.map(o => `<button class="chip sm ${p.occasions.includes(o.id) ? 'on' : ''}" data-act="p-occ" data-v="${o.id}">${o.icon} ${o.name}</button>`).join('')}</div></div>
  </section>
  <section class="card">
    <h3>Nơi ở (để xem thời tiết)</h3>
    <button class="btn ghost wide" data-act="pick-city">📍 ${esc(st.location?.label || 'Chọn thành phố')}</button>
  </section>
  <section class="card">
    <h3>🤖 Gemini AI <small>(tuỳ chọn)</small></h3>
    <p class="muted small">Có key thì Gemini sẽ <b>chọn đồ như stylist</b> (chỉ gửi tên, loại, màu của đồ, không gửi ảnh, rất rẻ), nhận diện đồ từ ảnh và tạo ảnh mặc thật. Lấy key ở aistudio.google.com (Get API key) rồi dán vào đây. Key chỉ lưu trên máy này, không nằm trong code và không có trong file sao lưu.</p>
    <label class="field">Gemini API key <input id="s-key" type="password" value="${esc(st.aiKey)}" placeholder="AIza…"></label>
    ${modelPickers(st)}
    <p class="muted small">Tạo ảnh qua API có thể không nằm trong gói miễn phí của Google. Nếu báo lỗi hết lượt, dùng nút "Gửi sang Gemini/ChatGPT" (miễn phí với tài khoản Gemini/ChatGPT thường).</p>
  </section>
  <section class="card">
    <h3>🌩️ Cloudflare Workers AI <small>(tạo ảnh mặc thật)</small></h3>
    <p class="muted small">Dán địa chỉ Worker bạn đã tạo theo hướng dẫn (dạng https://ten.taikhoan.workers.dev) và mật khẩu APP_KEY nếu có đặt.</p>
    <label class="field">Địa chỉ Worker <input id="s-cfurl" value="${esc(st.cfUrl || '')}" placeholder="https://phoido-ai.xxx.workers.dev"></label>
    <label class="field">Mật khẩu (APP_KEY) <input id="s-cfkey" type="password" value="${esc(st.cfKey || '')}"></label>
    <label class="field">Model <input id="s-cfmodel" value="${esc(st.cfModel || '@cf/black-forest-labs/flux-2-dev')}"></label>
    <button class="btn sm" data-act="cf-test">Kiểm tra kết nối</button> <span id="cf-msg" class="small muted"></span>
  </section>
  <section class="card">
    <h3>Dữ liệu</h3>
    <p class="muted small">Tất cả ảnh và dữ liệu chỉ nằm trên máy này. Nhớ sao lưu thỉnh thoảng hoặc khi đổi điện thoại.</p>
    <div class="row wrap">
      <button class="btn sm" data-act="export">⬇️ Sao lưu</button>
      <button class="btn sm" data-act="import">⬆️ Khôi phục</button>
      <button class="btn sm" data-act="sample">Thêm đồ mẫu</button>
      <button class="btn sm danger" data-act="wipe">Xoá hết</button>
    </div>
  </section>
  <section class="card">
    <h3>📲 Cài app lên màn hình chính</h3>
    <p class="small"><b>iPhone (Safari):</b> bấm nút Chia sẻ ⬆️ → "Thêm vào MH chính".<br><b>Android (Chrome):</b> bấm ⋮ → "Cài đặt ứng dụng" / "Thêm vào màn hình chính".</p>
  </section>
  <p class="muted small pad center">Phối Đồ · dữ liệu thời tiết từ Open-Meteo</p>`;
}

function saveProfile() { db.set('profile', S.profile); }
function modelPickers(st) {
  const c = cachedModels();
  const sel = (id, kind, cur) => {
    const names = [...new Set([...(c?.[kind] || []), ...FALLBACK[kind], ...(cur && cur !== 'auto' ? [cur] : [])])];
    return `<select id="${id}"><option value="auto" ${!cur || cur === 'auto' ? 'selected' : ''}>✨ Tự chọn (khuyên dùng)</option>${names.map(n => `<option value="${esc(n)}" ${cur === n ? 'selected' : ''}>${esc(n)}${c && !c.all.includes(n) ? ' (key không có)' : ''}</option>`).join('')}</select>`;
  };
  const now = k => workingModel(k) ? `<small class="muted">Lần gần nhất chạy được: ${esc(workingModel(k))}</small>` : '';
  return `<label class="field">Model chữ (chọn đồ, lời khuyên, nhận diện) ${sel('s-model', 'text', st.aiModel)}${now('text')}</label>
    <label class="field">Model tạo ảnh ${sel('s-imodel', 'image', st.imageModel)}${now('image')}</label>
    <button class="btn ghost wide" data-act="reload-models">🔄 Tải lại danh sách model</button>
    <p class="muted small">${c ? `Key này có ${c.text.length} model chữ, ${c.image.length} model ảnh (cập nhật ${new Date(c.at).toLocaleString('vi-VN')}).` : 'Chưa tải danh sách model. Bấm nút trên sau khi dán key.'} Để "Tự chọn" thì khi Google gỡ model cũ, app tự chuyển sang model khác.</p>`;
}
function saveSettings() { db.set('settings', S.settings); }

// ================= CHỌN THÀNH PHỐ =================
function cityPicker(target) {
  sheet(`<h2>Chọn thành phố</h2>
    <div class="row"><input id="city-q" class="grow" placeholder="VD: Đà Lạt, Hà Nội, Sài Gòn…"><button class="btn primary" data-act="city-search">Tìm</button></div>
    <button class="btn ghost wide" data-act="city-gps">📡 Dùng vị trí hiện tại</button>
    ${target === 'weekend' ? `<button class="btn ghost wide" data-act="city-same">Giống nơi ở</button>` : ''}
    <div id="city-res"></div>`, el => { el._target = target; setTimeout(() => $('#city-q')?.focus(), 250); });
}

async function setCity(loc) {
  const target = edEl()?._target;
  if (target === 'weekend') { S.settings.weekendLocation = loc; }
  else { S.settings.location = loc; }
  saveSettings();
  closeSheet();
  toast('Đang cập nhật thời tiết…');
  await loadWeather();
  render();
}

// ================= SAO LƯU =================
async function exportData() {
  const data = { app: 'phoido', v: 1, at: new Date().toISOString(), items: S.items, profile: S.profile, settings: { ...S.settings, aiKey: '', cfKey: '' }, plan: S.plan, history: S.history, banned: S.banned, looks: Object.values(S.looks) };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `phoido-saoluu-${ymd(new Date())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
}
function importData() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'application/json,.json';
  input.onchange = async () => {
    try {
      const d = JSON.parse(await input.files[0].text());
      if (d.app !== 'phoido') throw 0;
      for (const it of d.items || []) await db.putItem(it);
      if (d.profile) await db.set('profile', { ...S.profile, ...d.profile });
      if (d.plan) await db.set('plan', d.plan);
      if (d.history) await db.set('history', d.history);
      if (d.banned) await db.set('banned', d.banned);
      for (const l of d.looks || []) await db.putLook(l);
      if (d.settings) await db.set('settings', { ...d.settings, aiKey: S.settings.aiKey, cfKey: S.settings.cfKey });
      toast('Đã khôi phục ✅'); setTimeout(() => location.reload(), 600);
    } catch { toast('File sao lưu không hợp lệ'); }
  };
  input.click();
}

async function addSamples() {
  const samples = [
    ['top', 'tshirt', 'white', ['basic', 'minimal']], ['top', 'shirt', 'skyblue', ['elegant', 'korean']], ['top', 'babytee', 'lightpink', ['feminine', 'korean']],
    ['top', 'blouse', 'cream', ['elegant', 'feminine']], ['top', 'knit', 'beige', ['korean', 'minimal']], ['top', 'tshirt', 'black', ['street', 'basic']],
    ['top', 'crop', 'pattern', ['street', 'vintage']],
    ['bottom', 'jeans', 'denim', ['basic', 'street']], ['bottom', 'pleated', 'grey', ['korean', 'feminine']], ['bottom', 'wide', 'black', ['elegant', 'minimal']],
    ['bottom', 'midiskirt', 'beige', ['elegant', 'feminine']], ['bottom', 'shorts', 'white', ['sporty', 'basic']],
    ['dress', 'casualdress', 'lavender', ['feminine', 'korean']], ['dress', 'officedress', 'navy', ['elegant']],
    ['outer', 'cardigan', 'cream', ['korean', 'feminine']], ['outer', 'blazer', 'beige', ['elegant', 'minimal']], ['outer', 'denimjk', 'denim', ['street', 'basic']],
    ['shoes', 'sneaker', 'white', ['basic', 'sporty']], ['shoes', 'flats', 'black', ['elegant', 'feminine']], ['shoes', 'boots', 'brown', ['vintage']],
    ['bag', 'tote', 'cream', ['basic', 'korean']], ['bag', 'crossbody', 'black', ['minimal', 'elegant']],
  ];
  let t = Date.now();
  for (const [category, subtype, color, styles] of samples) {
    const it = { id: uid(), category, subtype, color, styles, name: '', sample: true, createdAt: t--, image: placeholderSVG(category, subtype, color) };
    await db.putItem(it); S.items.push(it);
  }
  S.items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  render();
  toast('Đã thêm 22 món đồ mẫu. Xoá được trong Tủ đồ.');
}

// ================= SỰ KIỆN =================
async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, v = b.dataset.v;
  switch (act) {
    case 'close-sheet': closeSheet(); break;
    case 'add-item': addChooser(); break;
    case 'add-one': closeSheet(); openAdd(); break;
    case 'add-bulk': { const ai = $('#bulk-ai')?.checked; closeSheet(); pickBulk(ai); break; }
    case 'review': reviewSheet(); break;
    case 'reclass': {
      if (!confirm('Nhận diện lại loại đồ cho tất cả món? Bạn sẽ được xem và sửa lại ở màn hình phân loại trước khi lưu.')) break;
      toast('Đang nhận diện…', 2500);
      for (const it of S.items) {
        try {
          const g = await recognize(toCanvas(await loadImage(it.image), 600));
          it.category = g.category; it.subtype = g.subtype; it.guess = g.conf; it.needsReview = true; delete it.formality; delete it.warmth;
          if (S.settings.aiKey) { try { const r = await aiTag(it.image, S.settings.aiKey, S.settings.aiModel); if (CATEGORIES[r.category]) { it.category = r.category; it.subtype = (SUBTYPES[r.category].find(x => x.id === r.subtype) || SUBTYPES[r.category][0]).id; delete it.guess; } if (COLORS.some(x => x.id === r.color)) it.color = r.color; } catch (e) { console.warn(e); } }
          await db.putItem(it);
        } catch (e) { console.warn(e); }
      }
      render(); reviewSheet(); break;
    }
    case 'rv-save': saveReview(); break;
    case 'rv-del': { const id = b.dataset.id; await db.deleteItem(id); S.items = S.items.filter(i => i.id !== id); b.closest('.rv-row').remove(); break; }
    case 'sample': addSamples(); break;
    case 'day': S.dayOffset = +v; S.occ = defaultOcc(new Date(Date.now() + S.dayOffset * 864e5)); S.results = null; render(); break;
    case 'occ': S.occ = v; S.results = null; render(); break;
    case 'go': if (S.loading) break; { const p = runOutfit(); render(); $('#results')?.scrollIntoView({ behavior: 'smooth' }); await p; render(); $('#results')?.scrollIntoView({ behavior: 'smooth' }); } break;
    case 'ai-more': if (S.loading) break; await runOutfit(true); render(); $('#results')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'pick-mode': S.settings.aiPick = v === 'ai'; saveSettings(); S.results = null; render(); break;
    case 'anchor-clear': S.anchorId = null; S.results = null; render(); break;
    case 'anchor-pick':
      sheet(`<h2>Chọn món muốn mặc</h2><p class="muted small">App sẽ phối các món khác xoay quanh món này.</p>
        <div class="grid">${S.items.filter(isAvailable).map(it => `<button class="item" data-act="anchor-set" data-id="${it.id}"><img src="${it.image}" alt=""><small>${esc(itemLabel(it))}</small></button>`).join('')}</div>`);
      break;
    case 'anchor-set': S.anchorId = b.dataset.id; closeSheet(); { const p = runOutfit(); render(); await p; render(); } break;
    case 'tryon-res': { const o = S.results.list[+b.dataset.i]; S.tryon = pickSlots(o); goTab('tryon', { top: true }); break; }
    case 'wear-res': {
      const o = S.results.list[+b.dataset.i];
      if (S.lastWear) undoWear(); // đổi ý chọn bộ khác: trả bộ trước về như cũ
      const ps = pieces(o), ids = ps.map(p => p.id);
      S.lastWear = { key: o.key, snaps: ps.map(p => ({ id: p.id, f: { wears: p.wears, lastWorn: p.lastWorn, laundry: p.laundry, sinceWash: p.sinceWash, autoReady: p.autoReady } })) };
      S.history.push({ t: Date.now(), key: o.key, ids }); S.history = S.history.slice(-60); db.set('history', S.history);
      let wash = 0;
      for (const p of ps) { if (markWorn(p)) wash++; db.putItem(p); }
      render();
      toast(`Đã chọn! Hôm nay xinh nha 💖 Cả ${ps.length} món đã vào 👕 Đã mặc.${ps.length - wash ? ` Giày, túi và đồ chưa cần giặt sẽ tự về Sẵn sàng từ mai.` : ''} Bấm "Bỏ chọn" nếu chọn nhầm.`, 5500); break;
    }
    case 'wear-undo': undoWear(); render(); toast('Đã bỏ chọn, các món trở lại như cũ'); break;
    case 'pick-city': cityPicker(b.dataset.target); break;
    case 'reload-models': {
      if (!S.settings.aiKey) { toast('Dán key Gemini trước đã'); break; }
      b.disabled = true; b.textContent = '⏳ Đang hỏi Google…';
      try { const c = await listModels(S.settings.aiKey, { force: true }); toast(`Đã tải: ${c.text.length} model chữ, ${c.image.length} model ảnh`); }
      catch (e) { toast(e.message, 5000); }
      render(); break;
    }
    case 'city-search': {
      const q = $('#city-q').value.trim(); if (!q) break;
      $('#city-res').innerHTML = '<p class="muted">Đang tìm…</p>';
      try {
        const r = await searchCity(q);
        $('#city-res').innerHTML = r.length ? r.map((c, i) => `<button class="list-btn" data-act="city-set" data-i="${i}">${esc(c.label)}</button>`).join('') : '<p class="muted">Không thấy, thử tên khác.</p>';
        edEl()._cities = r;
      } catch { $('#city-res').innerHTML = '<p class="muted">Lỗi mạng, thử lại sau.</p>'; }
      break;
    }
    case 'city-set': setCity(edEl()._cities[+b.dataset.i]); break;
    case 'city-same': S.settings.weekendLocation = null; saveSettings(); closeSheet(); render(); break;
    case 'city-gps':
      navigator.geolocation?.getCurrentPosition(
        pos => setCity({ name: 'Vị trí của tôi', label: 'Vị trí hiện tại', lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => toast('Không lấy được vị trí. Hãy gõ tên thành phố.'));
      break;
    case 'plan': makePlan(); break;
    case 'day-swap': swapDay(+b.dataset.i); break;
    case 'day-occ':
      sheet(`<h2>Ngày này đi đâu?</h2><div class="chips">${OCCASIONS.map(o => `<button class="chip" data-act="day-occ-set" data-i="${b.dataset.i}" data-v="${o.id}">${o.icon} ${o.name}</button>`).join('')}</div>`);
      break;
    case 'day-occ-set': closeSheet(); swapDay(+b.dataset.i, v); break;
    case 'day-try': { const o = hydrate(S.plan.days[+b.dataset.i].outfit, S.items); if (o) { S.tryon = pickSlots(o); S.occ = S.plan.days[+b.dataset.i].occasion; goTab('tryon', { top: true }); } break; }
    case 'day-more': {
      const d = S.plan.days[+b.dataset.i]; const date = new Date(d.date + 'T00:00');
      const we = date.getDay() === 0 || date.getDay() === 6;
      const o = hydrate(d.outfit, S.items);
      const ev = evaluate(o, { occasion: d.occasion, climate: climate(dayFc(date, we && S.settings.weekendLocation ? S.fcWeekend : S.fc)), profile: S.profile });
      sheet(`<h2>${fmtDate(date)}</h2>${outfitCard({ ...o, ...ev })}`);
      break;
    }
    case 'cfilter': S.closetFilter = v; render(); break;
    case 'ed-len': { const it = edItem(); it.len = it.len === v ? undefined : v; $('#ed-sizebox').innerHTML = sizeFields({ ...it, sizeNote: $('#ed-size').value, material: $('#ed-mat').value }); break; }
    case 'pref-pick': prefPicker(b.dataset.kind); break;
    case 'pref-toggle': { const p = b.closest('.sheet-wrap')._pref; const id = b.dataset.id; p.cur.has(id) ? p.cur.delete(id) : p.cur.add(id); b.classList.toggle('sel'); break; }
    case 'pref-done': { const p = b.closest('.sheet-wrap')._pref; p.it[p.key] = [...p.cur]; const other = p.key === 'avoidWith' ? 'loveWith' : 'avoidWith'; p.it[other] = (p.it[other] || []).filter(id => !p.cur.has(id)); closeSheet(); setTimeout(() => { const box = $('#ed-prefs'); if (box) box.innerHTML = prefFields(p.it); }, 50); break; }
    case 'pref-del': { const it = edItem(); const key = b.dataset.kind === 'avoid' ? 'avoidWith' : 'loveWith'; it[key] = (it[key] || []).filter(id => id !== b.dataset.id); $('#ed-prefs').innerHTML = prefFields(it); break; }
    case 'wash-all': S.items.filter(STATUS_FILTER.dirty).forEach(it => setLaundry(it, 'washing')); refreshStatusSheet(); render(); toast('Đã cho vào máy giặt 🫧'); break;
    case 'clean-all': { const l = S.items.filter(STATUS_FILTER[statusTab === 'washing' ? 'washing' : 'dirty']); l.forEach(it => setLaundry(it, 'clean')); S.results = null; refreshStatusSheet(); render(); toast(`${l.length} món đã sạch, sẵn sàng phối ✨`); break; }
    case 'status-open': openStatus(); break;
    case 'buy-open': openBuy(); break;
    case 'buy-ai': buyAI(b); break;
    case 'status-tab': statusTab = v; refreshStatusSheet(); break;
    case 'l-set': { const it = S.items.find(i => i.id === b.dataset.id); if (it) setLaundry(it, v); S.results = null; refreshStatusSheet(); render(); break; }
    case 'edit-item': { const it = S.items.find(i => i.id === b.dataset.id); if (it) itemEditor({ ...it, styles: [...(it.styles || [])] }, false); break; }
    case 'reimg': {
      const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
      input.onchange = async () => {
        const c = toCanvas(await fileToImage(input.files[0]), 800); const it = edItem();
        it._orig = c; it._cur = c; it._cut = false; it.color = dominantColor(c);
        const el = edEl(); closeSheet(); setTimeout(() => itemEditor(it, el._new), 220);
      };
      input.click(); break;
    }
    case 'cut-ai': cut('ai'); break;
    case 'cut-simple': cut('simple'); break;
    case 'cut-undo': cut('undo'); break;
    case 'ed-color': { const it = edItem(); it.color = v; refreshColor(it); break; }
    case 'ed-style': { const it = edItem(); it.styles = it.styles || []; it.styles = it.styles.includes(v) ? it.styles.filter(x => x !== v) : [...it.styles, v]; b.classList.toggle('on'); break; }
    case 'ai-tag': {
      const it = edItem(); b.textContent = '⏳ Đang nhận diện…';
      try {
        const src = it._cur ? canvasToData(toCanvas(it._cur, 512), false) : it.image;
        const r = await aiTag(src, S.settings.aiKey, S.settings.aiModel);
        if (CATEGORIES[r.category]) it.category = r.category;
        if ((SUBTYPES[it.category] || []).some(s => s.id === r.subtype)) it.subtype = r.subtype; else it.subtype = SUBTYPES[it.category][0].id;
        if (COLORS.some(c => c.id === r.color)) it.color = r.color;
        if (Array.isArray(r.styles)) it.styles = r.styles.filter(s => STYLES.some(x => x.id === s)).slice(0, 3);
        if (r.name) it.name = r.name;
        delete it.formality; delete it.warmth;
        const el = edEl(); closeSheet(); setTimeout(() => itemEditor(it, el._new), 220);
      } catch (err) { b.textContent = '🤖 Tự nhận diện bằng Gemini'; toast('AI lỗi: ' + err.message.slice(0, 80), 4000); }
      break;
    }
    case 'save-item': saveItem(); break;
    case 'skip-item': closeSheet(); if (addQueue.length) setTimeout(nextAdd, 250); break;
    case 'del-item': {
      const it = edItem();
      if (!confirm('Xoá món này khỏi tủ đồ?')) break;
      await db.deleteItem(it.id); S.items = S.items.filter(i => i.id !== it.id);
      if (S.anchorId === it.id) S.anchorId = null;
      Object.keys(S.tryon).forEach(k => { if (S.tryon[k].id === it.id) delete S.tryon[k]; });
      S.results = null; closeSheet(); render(); toast('Đã xoá'); break;
    }
    case 'twear': wear(S.items.find(i => i.id === b.dataset.id)); break;
    case 'tsel': S.tryonSel = b.dataset.id; render(); break;
    case 'advice': getAdvice(); break;
    case 'real-res': openReal(S.results.list[+b.dataset.i], occById(S.occ).name); break;
    case 'real-tryon': openReal({ ...S.tryon }, occById(S.occ).name); break;
    case 'day-real': { const d = S.plan.days[+b.dataset.i]; const o = hydrate(d.outfit, S.items); if (o) openReal(o, occById(d.occasion).name, new Date(d.date + 'T00:00')); break; }
    case 'real-share': shareReal(); break;
    case 'real-copy': copyPrompt(); break;
    case 'real-dl': downloadReal(); break;
    case 'real-gen': genReal(b); break;
    case 'real-cf': genCF(b); break;
    case 'cf-test': {
      const m = $('#cf-msg'); m.textContent = '⏳ Đang kiểm tra…';
      try { const r = await fetch(S.settings.cfUrl); const j = await r.json(); m.textContent = j.ok ? '✅ Kết nối được Worker' : '⚠️ ' + (j.error || 'Không rõ'); }
      catch { m.textContent = '❌ Không kết nối được. Kiểm tra lại địa chỉ.'; }
      break;
    }
    case 'real-upload': uploadLook(); break;
    case 'real-del': { const k = lookKey(realTarget.o); await db.deleteLook(k); delete S.looks[k]; closeSheet(); render(); toast('Đã xoá ảnh'); break; }
    case 'tryon-clear': S.tryon = {}; S.tryonSel = null; render(); break;
    case 'fit-reset': { const it = S.items.find(i => i.id === S.tryonSel); if (it) { it.fit = { s: 1, dx: 0, dy: 0 }; db.putItem(it); render(); } break; }
    case 'av-mode': S.profile.avatarMode = v; saveProfile(); render(); break;
    case 'av-skin': S.profile.skin = v; saveProfile(); render(); break;
    case 'av-hair': S.profile.hair = v; saveProfile(); render(); break;
    case 'av-hs': S.profile.hairStyle = v; saveProfile(); render(); break;
    case 'av-photo': avatarPhoto(); break;
    case 'p-style': { const a = S.profile.styles; S.profile.styles = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; saveProfile(); b.classList.toggle('on'); break; }
    case 'p-occ': { const a = S.profile.occasions; S.profile.occasions = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; saveProfile(); b.classList.toggle('on'); break; }
    case 'export': exportData(); break;
    case 'import': importData(); break;
    case 'ban-res': {
      const o = S.results.list[+b.dataset.i];
      S.banned.push({ ids: banCore(o), names: pieces(o).filter(p => banCore(o).includes(p.id)).map(p => itemLabel(p)), t: Date.now() });
      await db.set('banned', S.banned); setBanned(S.banned);
      S.results.list.splice(+b.dataset.i, 1); render();
      toast('Đã loại bộ này, app và Gemini sẽ không gợi ý lại. Xem lại ở tab Tôi.', 4000); break;
    }
    case 'unban': S.banned.splice(+v, 1); await db.set('banned', S.banned); setBanned(S.banned); render(); toast('Đã khôi phục bộ này'); break;
    case 'palette': S.settings.palette = v; saveSettings(); applyPalette(v); render(); toast('Đã đổi màu ♡'); break;
    case 'force-update': {
      toast('Đang tải bản mới…');
      try {
        const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
        await Promise.all(regs.map(r => r.unregister()));
        const keys = await caches.keys(); await Promise.all(keys.filter(k => k.startsWith('phoido-v')).map(k => caches.delete(k)));
      } catch (e) { console.warn(e); }
      saveUI(); location.reload(); break;
    }
    case 'wipe':
      if (!confirm('Xoá toàn bộ tủ đồ và dữ liệu? Không khôi phục được nếu chưa sao lưu.')) break;
      await db.clearItems(); await db.set('plan', null); await db.set('history', []);
      S.items = []; S.plan = null; S.history = []; S.results = null; S.tryon = {}; render(); toast('Đã xoá hết'); break;
  }
}

// ===== Tạo ảnh thật bằng AI =====
async function openReal(o, occasionName, date = new Date(Date.now() + S.dayOffset * 864e5)) {
  const fc = dayFc(date);
  const prep = await prepare(o, S.profile, { occasionName, weatherLabel: fc ? `${fc.tmin}–${fc.tmax}°C, ${fc.desc.toLowerCase()}` : '' });
  realTarget = { o, prep };
  const look = S.looks[lookKey(o)];
  const noModel = !prep.model;
  const key = !!S.settings.aiKey;
  sheet(`<h2>📸 Ảnh mặc thật ♡</h2>
    <div id="real-out">${look ? `<figure class="look"><img src="${look.img}" alt=""><figcaption>📸 Ảnh đã lưu cho bộ này</figcaption></figure>` : `<div class="real-ph"><b>Ảnh AI sẽ hiện ở đây</b><small>${noModel ? 'Chưa có ảnh của bạn: vào Tôi → "Ảnh của tôi" để AI giữ đúng mặt, dáng' : 'Dùng ảnh của bạn + ảnh từng món đồ'}</small></div>`}</div>
    ${key ? `<button class="btn primary wide big" data-act="real-gen"><span>✨ Tạo ảnh bằng Gemini</span></button><p class="muted small center">Khoảng 1.000đ mỗi ảnh · 10–30 giây</p>`
      : `<p class="small">Dán Gemini API key ở tab <b>Tôi</b> để tạo ảnh ngay trong app.</p>`}
    ${S.settings.cfUrl ? `<button class="btn wide" data-act="real-cf">🌩️ Tạo bằng Cloudflare AI</button>` : ''}
    <details class="alt-box" ${key ? '' : 'open'}><summary>💬 ${key ? 'Hết lượt Gemini? Gửi sang ChatGPT' : 'Tạo miễn phí bằng ChatGPT / app Gemini'}</summary>
      <p class="muted small">App gửi ảnh + câu lệnh (đã tự sao chép), bạn chỉ cần dán và gửi. Có ảnh đẹp thì lưu về máy rồi bấm "Lưu ảnh từ máy".</p>
      <div class="row wrap">
        <button class="btn sm" data-act="real-share">📤 Gửi sang ChatGPT</button>
        <button class="btn sm" data-act="real-copy">📋 Chép câu lệnh</button>
        <button class="btn sm" data-act="real-dl">⬇️ Tải ảnh</button>
      </div>
      <div class="row wrap"><a class="btn sm ghost" href="https://chatgpt.com/" target="_blank" rel="noopener">Mở ChatGPT</a><a class="btn sm ghost" href="https://gemini.google.com/app" target="_blank" rel="noopener">Mở app Gemini</a></div>
    </details>
    <button class="btn wide" data-act="real-upload">📥 Lưu ảnh từ máy vào bộ này</button>
    ${look ? `<button class="link danger" data-act="real-del">Xoá ảnh đã lưu</button>` : ''}
    <details><summary class="small">Xem AI được dặn những gì (kích thước từng món)</summary>
      <pre class="prompt">${esc(prep.apiPrompt || prep.prompt)}</pre>
      <div class="real-prev">${prep.model ? `<img src="${prep.model.toDataURL('image/jpeg', 0.7)}" alt="Người mẫu">` : ''}<img src="${prep.collage.toDataURL('image/jpeg', 0.7)}" alt="Các món đồ"></div>
    </details>`);
}

async function copyPrompt(silent) {
  try { await navigator.clipboard.writeText(realTarget.prep.prompt); if (!silent) toast('Đã sao chép câu lệnh 📋'); return true; }
  catch { if (!silent) toast('Không sao chép được, hãy mở "Xem câu lệnh" và tự chép'); return false; }
}

async function shareReal() {
  const { prep } = realTarget;
  await copyPrompt(true);
  const data = { files: prep.files, text: prep.prompt, title: 'Phối đồ' };
  if (navigator.canShare && navigator.canShare({ files: prep.files })) {
    try { await navigator.share(data); toast('Nhớ dán câu lệnh (đã sao chép) rồi gửi nhé'); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  downloadReal();
  toast('Máy không hỗ trợ chia sẻ trực tiếp: đã tải ảnh và sao chép câu lệnh. Mở Gemini/ChatGPT, đính kèm ảnh rồi dán.', 6000);
}

function downloadReal() {
  for (const f of realTarget.prep.files) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
  }
}

async function saveLook(dataUrlOrImg) {
  const img = typeof dataUrlOrImg === 'string' ? await loadImage(dataUrlOrImg) : dataUrlOrImg;
  const c = toCanvas(img, 1000);
  const o = realTarget.o;
  const l = { key: lookKey(o), main: mainKey(o), img: c.toDataURL('image/jpeg', 0.8), t: Date.now() };
  await db.putLook(l); S.looks[l.key] = l;
  closeSheet(); render(); toast('Đã lưu ảnh thật cho bộ này 📸');
}

function uploadLook() {
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
  input.onchange = async () => { if (input.files[0]) saveLook(await fileToImage(input.files[0])); };
  input.click();
}

const SCENE = { hoc: 'university campus', lam: 'modern office lobby', choi: 'city street cafe', hen: 'cozy evening street with warm lights', tiec: 'elegant party venue' };
async function genCF(b) {
  const out = $('#real-out');
  const label = b.textContent;
  b.disabled = true; b.textContent = '⏳ Đang tạo ảnh (20–60 giây)…';
  try {
    const url = await generateWithCloudflare(realTarget.o, S.profile, S.settings, { scene: SCENE[S.occ] });
    out.innerHTML = `<figure class="look"><img src="${url}" alt="Ảnh AI tạo"></figure><div class="row"><button class="btn" data-act="real-cf">🔄 Tạo lại</button><button class="btn primary grow" id="real-keep">💾 Lưu ảnh này vào bộ</button></div>`;
    $('#real-keep').onclick = () => saveLook(url);
    out.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    out.innerHTML = `<p class="small warn">⚠️ ${esc(e.message)}</p>`;
  }
  b.disabled = false; b.textContent = label;
}

async function genReal(b) {
  const out = $('#real-out');
  b.disabled = true; b.textContent = '⏳ Gemini đang vẽ (10–30 giây)…';
  try {
    const url = await generateWithGemini(realTarget.prep, S.settings.aiKey, S.settings.imageModel || 'auto');
    out.innerHTML = `<figure class="look"><img src="${url}" alt="Ảnh AI tạo"></figure><button class="btn primary wide" id="real-keep">💾 Lưu ảnh này vào bộ</button>`;
    $('#real-keep').onclick = () => saveLook(url);
    b.textContent = '🔄 Tạo lại';
  } catch (e) {
    out.innerHTML = `<p class="small warn">⚠️ ${esc(e.message)}</p><p class="small">Bấm <b>"Hết lượt Gemini? Gửi sang ChatGPT"</b> bên dưới để tạo bằng ChatGPT.</p>`;
    const alt = document.querySelector('.alt-box'); if (alt) alt.open = true;
    b.textContent = '✨ Thử lại với Gemini';
  }
  b.disabled = false;
}

function pickSlots(o) {
  const r = {};
  for (const k of ['top', 'bottom', 'dress', 'outer', 'shoes', 'bag', 'acc']) if (o[k]) r[k] = o[k];
  return r;
}

async function avatarPhoto() {
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
  input.onchange = async () => {
    const msg = $('#av-msg');
    const c = toCanvas(await fileToImage(input.files[0]), 900);
    msg.textContent = '⏳ Đang tách nền ảnh (lần đầu tải mô hình ~40MB)…';
    let out;
    try { out = await removeBackgroundAI(c, p => { msg.textContent = `⏳ Đang tải mô hình… ${p}%`; }); }
    catch { out = removeBackgroundSimple(c); msg.textContent = '⚠️ Không tải được AI, đã tách nền nhanh.'; }
    S.profile.avatarPhoto = canvasToData(out, true); delete S.profile.avatarAnchors;
    saveProfile(); render(); toast('Đã cập nhật người mẫu');
  };
  input.click();
}

function onChange(e) {
  const id = e.target.id;
  if (id === 'c-sort') { S.closetSort = e.target.value; render(); return; }
  if (id === 's-model') { S.settings.aiModel = e.target.value; saveSettings(); toast('Đã đổi model chữ'); return; }
  if (id === 's-imodel') { S.settings.imageModel = e.target.value; saveSettings(); toast('Đã đổi model ảnh'); return; }
  if (id === 'ed-cat') {
    const it = edItem(); it.category = e.target.value; it.subtype = SUBTYPES[it.category][0].id; delete it.formality; delete it.warmth;
    if (it.washEvery == null && $('#ed-wash')) $('#ed-wash').value = String(defaultWashEvery(it));
    $('#ed-sub').innerHTML = SUBTYPES[it.category].map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    syncFW(it);
  } else if (id === 'ed-sub') {
    const it = edItem(); it.subtype = e.target.value; delete it.formality; delete it.warmth; syncFW(it);
  } else if (e.target.classList.contains('rv-cat')) {
    const row = e.target.closest('.rv-row');
    row.querySelector('.rv-sub').innerHTML = SUBTYPES[e.target.value].map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  } else if (id === 'p-shape') { S.profile.bodyShape = e.target.value; saveProfile(); }
  else if (id === 'p-tone') { S.profile.undertone = e.target.value; saveProfile(); }
}
function syncFW(it) {
  $('#ed-f').value = fOf(it); $('#ed-fv').textContent = fOf(it);
  $('#ed-w').value = wOf(it); $('#ed-wv').textContent = ['', 'Mỏng mát', 'Vừa', 'Ấm/dày'][wOf(it)];
}

function onInput(e) {
  const id = e.target.id, val = e.target.value;
  if (id === 'ed-f') $('#ed-fv').textContent = val;
  else if (id === 'ed-w') $('#ed-wv').textContent = ['', 'Mỏng mát', 'Vừa', 'Ấm/dày'][val];
  else if (id === 'p-name') { S.profile.name = val; saveProfile(); }
  else if (id === 'p-height') { S.profile.height = +val || ''; saveProfile(); }
  else if (id === 's-key') { S.settings.aiKey = val.trim(); saveSettings(); }
  else if (id === 's-cfurl') { S.settings.cfUrl = val.trim(); saveSettings(); }
  else if (id === 's-cfkey') { S.settings.cfKey = val.trim(); saveSettings(); }
  else if (id === 's-cfmodel') { S.settings.cfModel = val.trim(); saveSettings(); }
  else if (['fit-s', 'fit-x', 'fit-y'].includes(id)) {
    const it = S.items.find(i => i.id === S.tryonSel); if (!it) return;
    it.fit = { s: +$('#fit-s').value, dx: +$('#fit-x').value, dy: +$('#fit-y').value };
    $('.stage').innerHTML = renderTryOn(S.tryon, S.profile, { selected: it.id });
    clearTimeout(it._t); it._t = setTimeout(() => { const c = { ...it }; delete c._t; db.putItem(c); }, 400);
  }
}

init();
