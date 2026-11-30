// Gọi Gemini an toàn: tự tìm model còn dùng được với key (ListModels), thử lần lượt khi model bị gỡ (404),
// nhớ model chạy được, và đổi lỗi kỹ thuật thành câu dễ hiểu.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const FALLBACK = {
  text: ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
  image: ['gemini-2.5-flash-image', 'gemini-2.5-flash-image-preview', 'gemini-2.0-flash-preview-image-generation'],
};
const LS_LIST = 'phoido-models', LS_OK = 'phoido-model-ok', TTL = 24 * 3600e3;

const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const keyTag = key => String(key || '').slice(-6);
const isAuto = m => !m || m === 'auto';

const verOf = n => { if (/-latest$/.test(n)) return 99; const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
const isPreview = n => /preview|exp/.test(n);
const SKIP_TEXT = /image|tts|audio|live|embed|vision|learnlm|gemma|robotics|computer-use|native|thinking|nano|aqa|veo|imagen/;

// Xếp hạng model: flash mới nhất trước, bản ổn định trước bản preview, lite sau, pro để cuối (đắt).
export function rankModels(names, kind) {
  const ok = names.filter(n => n.startsWith('gemini') && (kind === 'image' ? /image/.test(n) && !/imagen/.test(n) : !SKIP_TEXT.test(n)));
  const tier = n => /pro/.test(n) ? 0 : /lite/.test(n) ? 1 : /flash/.test(n) ? 2 : 0;
  return ok.sort((a, b) => tier(b) - tier(a) || verOf(b) - verOf(a) || isPreview(a) - isPreview(b) || a.localeCompare(b));
}

// Lấy danh sách model của key (có lưu 24 giờ). force = bỏ qua bản lưu.
export async function listModels(key, { force = false, fetchFn = fetch } = {}) {
  const c = ls.get(LS_LIST);
  if (!force && c && c.k === keyTag(key) && Date.now() - c.at < TTL) return c;
  const names = [];
  let page = '';
  for (let i = 0; i < 5; i++) {
    const r = await fetchFn(`${BASE}/models?pageSize=200${page ? '&pageToken=' + encodeURIComponent(page) : ''}&key=${encodeURIComponent(key)}`);
    if (!r.ok) { const t = await r.text(); throw gemErr(r.status, t); }
    const j = await r.json();
    for (const m of j.models || []) if ((m.supportedGenerationMethods || []).includes('generateContent')) names.push(String(m.name).replace(/^models\//, ''));
    page = j.nextPageToken; if (!page) break;
  }
  const out = { k: keyTag(key), at: Date.now(), all: names.sort(), text: rankModels([...names], 'text'), image: rankModels([...names], 'image') };
  ls.set(LS_LIST, out);
  return out;
}
export const cachedModels = () => ls.get(LS_LIST);
export const workingModel = kind => (ls.get(LS_OK) || {})[kind] || '';

// Thứ tự thử: model bạn chọn tay → model lần trước chạy được → model tốt nhất theo danh sách → dự phòng.
export function candidates(kind, preferred, list) {
  const auto = (list?.[kind] || []).filter(n => kind === 'image' || !/pro/.test(n));
  const fb = list?.all?.length ? FALLBACK[kind].filter(n => list.all.includes(n)) : FALLBACK[kind];
  return [...new Set([isAuto(preferred) ? '' : preferred, workingModel(kind), ...auto.slice(0, 4), ...fb].filter(Boolean))];
}

function gemErr(status, raw) {
  let msg = String(raw || '');
  try { msg = JSON.parse(raw).error.message || msg; } catch {}
  const e = new Error(friendly(status, msg)); e.status = status; e.raw = msg.slice(0, 300); return e;
}
export function friendly(status, msg = '') {
  if (status === 400 && /api key/i.test(msg)) return 'Key Gemini không đúng. Vào tab Tôi, dán lại key.';
  if (status === 401 || status === 403) return 'Key Gemini không có quyền dùng (key sai, bị khoá hoặc chưa bật Gemini API).';
  if (status === 404) return 'Không còn model Gemini nào dùng được với key này. Vào tab Tôi bấm "Tải lại danh sách model".';
  if (status === 429) return 'Hết lượt miễn phí hoặc hết tiền trong tài khoản Gemini. Đợi một lúc hoặc nạp thêm.';
  if (status >= 500) return 'Máy chủ Gemini đang bận. Thử lại sau ít phút.';
  if (status === 0) return 'Không kết nối được Gemini. Kiểm tra mạng rồi thử lại.';
  return 'Gemini lỗi ' + status + ': ' + msg.slice(0, 120);
}
// Lỗi nên thử sang model khác (model bị gỡ, không hỗ trợ, hết lượt riêng của model đó)
const tryNext = (status, msg) => status === 404 || status === 429 || (status === 400 && /not (found|supported)|no longer|deprecat|unsupported|is not available|modalit|thinking/i.test(msg));

// body: object hoặc hàm (model) => object. Trả về { json, model }.
export async function callGemini(key, kind, preferred, body, { fetchFn = fetch } = {}) {
  if (!key) throw new Error('Chưa có key Gemini. Vào tab Tôi để dán key.');
  let list = null;
  try { list = await listModels(key, { fetchFn }); } catch (e) { if (e.status && e.status !== 429 && e.status < 500 && e.status !== 404) throw e; }
  let tried = new Set(), last = null, refreshed = false;
  let queue = candidates(kind, preferred, list);
  while (queue.length) {
    const model = queue.shift();
    if (tried.has(model)) continue; tried.add(model);
    const b = typeof body === 'function' ? body(model) : body;
    let r, txt;
    try {
      r = await fetchFn(`${BASE}/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
      });
      txt = await r.text();
    } catch (e) { last = gemErr(0, e.message); break; }
    if (r.ok) {
      const ok = ls.get(LS_OK) || {}; ok[kind] = model; ls.set(LS_OK, ok);
      return { json: JSON.parse(txt), model };
    }
    last = gemErr(r.status, txt);
    let msg = last.raw;
    // model mới không nhận thinkingConfig → thử lại đúng model đó, bỏ thinkingConfig
    if (r.status === 400 && /thinking/i.test(msg) && b.generationConfig?.thinkingConfig) {
      const b2 = { ...b, generationConfig: { ...b.generationConfig } }; delete b2.generationConfig.thinkingConfig;
      tried.delete(model); body = () => b2; queue.unshift(model); continue;
    }
    if (!tryNext(r.status, msg)) throw last;
    console.warn('Gemini: bỏ qua model', model, r.status, msg);
    if (r.status === 404) { const ok = ls.get(LS_OK) || {}; if (ok[kind] === model) { delete ok[kind]; ls.set(LS_OK, ok); } }
    if (!queue.length && !refreshed) {           // hết danh sách: tải lại danh sách model một lần rồi thử tiếp
      refreshed = true;
      try { list = await listModels(key, { force: true, fetchFn }); queue = candidates(kind, '', list).filter(m => !tried.has(m)); } catch {}
    }
  }
  throw last || new Error(friendly(404));
}

export const textOf = j => (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
