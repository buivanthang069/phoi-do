// Tạo ảnh "mặc thật" bằng AI tạo ảnh (Gemini / ChatGPT).
// Cách 1 (miễn phí): app chuẩn bị sẵn ảnh người mẫu + ảnh các món đồ + câu lệnh, gửi sang app Gemini/ChatGPT của bạn.
// Cách 2 (tuỳ chọn): có Gemini API key thì tạo ảnh ngay trong app.
import { colorById, subtypeOf, CATEGORIES } from './data.js';
import { pieces, itemLabel } from './engine.js';
import { loadImage } from './imaging.js';

const ORDER = ['top', 'dress', 'outer', 'bottom', 'shoes', 'bag', 'acc'];

export function outfitList(o) {
  return pieces(o).slice().sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
}

export function buildPrompt(o, { occasionName, weatherLabel, hasModel }) {
  const list = outfitList(o);
  const lines = list.map((it, i) => `${i + 1}. ${CATEGORIES[it.category].name}: ${itemLabel(it)} (${subtypeOf(it).name.toLowerCase()}, màu ${colorById(it.color).name.toLowerCase()})`);
  return [
    hasModel
      ? 'Ảnh 1 là người mẫu (bạn gái tôi). Ảnh 2 là các món đồ đã đánh số.'
      : 'Ảnh đính kèm là các món đồ đã đánh số.',
    `Hãy tạo 1 ảnh chụp chân thực${hasModel ? ' người mẫu trong ảnh 1' : ' một cô gái châu Á'} đang mặc ĐÚNG các món đồ sau (giữ nguyên màu, chất liệu, hoạ tiết, kiểu dáng như trong ảnh):`,
    ...lines,
    'Cách mặc: áo khoác mặc ngoài cùng (nếu có), áo bên trong, giày đi dưới chân, túi đeo hoặc cầm tay, mũ đội trên đầu.',
    hasModel ? 'Giữ nguyên khuôn mặt, kiểu tóc, dáng người và chiều cao của người mẫu. Không thay đổi gương mặt.' : '',
    `Bối cảnh: ${occasionName ? occasionName.toLowerCase() : 'dạo phố'}${weatherLabel ? `, thời tiết ${weatherLabel}` : ''}. Ảnh toàn thân từ đầu đến chân, đứng tự nhiên, ánh sáng tự nhiên, khung dọc 3:4, phong cách ảnh street style.`,
  ].filter(Boolean).join('\n');
}

const toBlob = (c, type = 'image/jpeg') => new Promise(r => c.toBlob(r, type, 0.92));

// Ảnh người mẫu trên nền trắng
export async function modelImage(profile) {
  if (profile.avatarMode !== 'photo' || !profile.avatarPhoto) return null;
  const img = await loadImage(profile.avatarPhoto);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0);
  return c;
}

// Ghép các món đồ thành 1 tấm, có số thứ tự
export async function itemsCollage(o) {
  const list = outfitList(o);
  const cols = list.length <= 4 ? 2 : 3, cell = 420, pad = 16;
  const rows = Math.ceil(list.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * cell; c.height = rows * cell;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < list.length; i++) {
    const img = await loadImage(list[i].image);
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell;
    const s = Math.min((cell - pad * 2) / img.naturalWidth, (cell - pad * 2 - 30) / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    g.drawImage(img, x + (cell - w) / 2, y + 30 + (cell - 30 - h) / 2, w, h);
    g.fillStyle = '#e0567a'; g.beginPath(); g.arc(x + 30, y + 30, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 22px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), x + 30, y + 31);
  }
  return c;
}

export async function prepare(o, profile, ctx) {
  const model = await modelImage(profile);
  const collage = await itemsCollage(o);
  const prompt = buildPrompt(o, { ...ctx, hasModel: !!model });
  const files = [];
  if (model) files.push(new File([await toBlob(model)], 'nguoi-mau.jpg', { type: 'image/jpeg' }));
  files.push(new File([await toBlob(collage)], 'mon-do.jpg', { type: 'image/jpeg' }));
  return { model, collage, prompt, files };
}

// Tạo ảnh ngay trong app bằng Gemini API (cần key; model tạo ảnh có thể yêu cầu bật thanh toán tuỳ chính sách Google)
export async function generateWithGemini(prep, key, model = 'gemini-2.5-flash-image') {
  const parts = [{ text: prep.prompt }];
  for (const c of [prep.model, prep.collage].filter(Boolean)) {
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.9).split(',')[1] } });
  }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
  });
  const txt = await r.text();
  if (!r.ok) {
    let msg = txt.slice(0, 200);
    try { msg = JSON.parse(txt).error.message; } catch {}
    if (r.status === 429) msg = 'Hết lượt miễn phí hoặc model này chưa có gói miễn phí. ' + msg;
    throw new Error(msg);
  }
  const j = JSON.parse(txt);
  const img = j.candidates?.[0]?.content?.parts?.find(p => p.inline_data || p.inlineData);
  const d = img?.inline_data || img?.inlineData;
  if (!d) throw new Error('AI không trả về ảnh. Thử lại hoặc dùng cách gửi sang app Gemini.');
  return `data:${d.mime_type || d.mimeType || 'image/png'};base64,${d.data}`;
}

// ===== Cloudflare Workers AI (FLUX.2) qua Worker trung gian =====
const EN_COLOR = { black: 'black', white: 'white', cream: 'cream', beige: 'beige', grey: 'grey', brown: 'brown', navy: 'navy blue', denim: 'denim blue', red: 'red', wine: 'burgundy', pink: 'pink', lightpink: 'pastel pink', orange: 'orange', yellow: 'yellow', mustard: 'mustard yellow', green: 'green', olive: 'olive green', mint: 'mint green', blue: 'blue', skyblue: 'light sky blue', purple: 'purple', lavender: 'lavender', pattern: 'patterned' };
const EN_SUB = { tshirt: 't-shirt', polo: 'polo shirt', shirt: 'button shirt', blouse: 'blouse', crop: 'crop top', tank: 'tank top', knit: 'knit sweater', hoodie: 'hoodie', babytee: 'baby tee',
  jeans: 'jeans', slacks: 'trousers', wide: 'wide-leg pants', shorts: 'shorts', jogger: 'sweatpants', miniskirt: 'mini skirt', midiskirt: 'long skirt', pleated: 'pleated mini skirt',
  casualdress: 'casual dress', officedress: 'office dress', maxi: 'maxi dress', party: 'party dress', slip: 'slip dress',
  denimjk: 'denim jacket', blazer: 'blazer jacket', cardigan: 'cardigan', windbreaker: 'jacket', coat: 'long coat', puffer: 'puffer jacket', zipup: 'zip-up jacket',
  sneaker: 'sneakers', flats: 'Mary Jane flats', heels: 'heels', sandal: 'sandals', boots: 'boots', loafer: 'loafers',
  tote: 'tote bag', backpack: 'backpack', crossbody: 'crossbody bag', handbag: 'handbag', clutch: 'clutch',
  cap: 'baseball cap', hat: 'hat', glasses: 'glasses', belt: 'belt', scarf: 'scarf', jewelry: 'jewelry', tights: 'tights' };
const en = it => `${EN_COLOR[it.color] || ''} ${EN_SUB[it.subtype] || it.category}`.trim();

async function square(src, size = 512) {
  const img = typeof src === 'string' ? await loadImage(src) : src;
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  const s = Math.min(size / w, size / h); g.drawImage(img, (size - w * s) / 2, (size - h * s) / 2, w * s, h * s);
  return c.toDataURL('image/jpeg', 0.9);
}

// Tối đa 4 ảnh tham chiếu: người mẫu + các món chính; còn dư thì gộp vào 1 ảnh ghép
export async function cloudflareRequest(o, model, ctx = {}) {
  const PRI = ['top', 'dress', 'bottom', 'outer', 'shoes', 'bag', 'acc'];
  const list = pieces(o).filter(it => !(it.category === 'acc' && it.subtype === 'tights')).sort((a, b) => PRI.indexOf(a.category) - PRI.indexOf(b.category));
  const images = [], refs = [];
  if (model) { images.push(await square(model)); }
  const slots = 4 - images.length;
  const solo = list.length <= slots ? list : list.slice(0, slots - 1);
  const rest = list.length <= slots ? [] : list.slice(slots - 1);
  for (const it of solo) { refs.push(`the ${en(it)} in image ${images.length + 1}`); images.push(await square(it.image)); }
  if (rest.length) { refs.push(`the ${rest.map(en).join(', ')} shown in image ${images.length + 1}`); images.push(await square(await itemsCollage(Object.fromEntries(rest.map(it => [it.category, it]))))); }
  const who = model ? 'the young woman from image 1 (keep her exact face, hairstyle, body shape and height)' : 'a young East Asian woman';
  const prompt = `Realistic full-body fashion photo of ${who}, wearing ${refs.join('; ')}. Keep every garment's exact color, material, pattern and shape from the reference images. Natural standing pose, head to toe visible, ${ctx.scene || 'city street'} background, soft natural daylight, street style photography, 3:4 portrait.`;
  return { prompt, images };
}

export async function generateWithCloudflare(o, profile, settings, ctx) {
  const model = profile.avatarMode === 'photo' && profile.avatarPhoto ? await modelImage(profile) : null;
  const { prompt, images } = await cloudflareRequest(o, model, ctx);
  const r = await fetch(settings.cfUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(settings.cfKey ? { 'X-App-Key': settings.cfKey } : {}) },
    body: JSON.stringify({ prompt, images, model: settings.cfModel || '@cf/black-forest-labs/flux-2-dev', width: 768, height: 1024, steps: 25 }),
  });
  let j; try { j = await r.json(); } catch { throw new Error(`Worker trả lỗi ${r.status}`); }
  if (!r.ok || !j.image) throw new Error(j.error || `Lỗi ${r.status}`);
  return j.image;
}
