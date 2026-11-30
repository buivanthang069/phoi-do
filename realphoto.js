import { callGemini } from './gemini.js';
// Tạo ảnh "mặc thật" bằng AI tạo ảnh (Gemini / ChatGPT).
// Cách 1 (miễn phí): app chuẩn bị sẵn ảnh người mẫu + ảnh các món đồ + câu lệnh, gửi sang app Gemini/ChatGPT của bạn.
// Cách 2 (tuỳ chọn): có Gemini API key thì tạo ảnh ngay trong app.
import { colorById, subtypeOf, CATEGORIES, lengthOf } from './data.js';
import { pieces, itemLabel } from './engine.js';
import { loadImage } from './imaging.js';

const ORDER = ['top', 'dress', 'outer', 'bottom', 'shoes', 'bag', 'acc'];

export function outfitList(o) {
  return pieces(o).slice().sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
}

// Mô tả 1 món cho AI tạo ảnh: loại, màu, chất liệu, độ dài/chiều cao + câu cấm
export function itemSpec(it) {
  const L = lengthOf(it);
  const parts = [`${itemLabel(it)} — ${en(it)}`];
  if (it.material) parts.push(`material/fit: ${it.material}`);
  if (L) parts.push(`LENGTH: ${L.en}`);
  if (it.sizeNote) parts.push(`exact size: ${it.sizeNote}`);
  return { text: parts.join('; '), neg: L?.neg ? `${itemLabel(it)}: ${L.neg}.` : '' };
}

// mode 'api': mỗi món là 1 ảnh riêng (Image 2, 3, …). mode 'collage': các món nằm trong 1 ảnh ghép đánh số.
export function buildPrompt(o, { occasionName, weatherLabel, hasModel, mode = 'collage' }) {
  const list = outfitList(o).filter(it => !(it.category === 'acc' && it.subtype === 'tights'));
  const tights = pieces(o).find(it => it.subtype === 'tights');
  const first = hasModel ? 2 : 1;
  const ref = i => mode === 'api' ? `Image ${first + i}` : `Item #${i + 1} in the numbered collage`;
  const specs = list.map(itemSpec);
  const negs = specs.map(s => s.neg).filter(Boolean);
  return [
    hasModel ? 'Image 1 is the model (my girlfriend).' : '',
    mode === 'collage' ? `The ${hasModel ? 'second' : ''} attached image is a collage of the clothing items, each with a pink number.` : '',
    `Create ONE realistic full-body photo of ${hasModel ? 'the woman in Image 1' : 'a young Korean woman'} wearing EXACTLY these items, keeping each item's real color, material, pattern, SHAPE and LENGTH from its reference photo:`,
    ...list.map((it, i) => `${i + 1}. ${ref(i)}: ${specs[i].text}`),
    tights ? `- Under the skirt she wears ${en(tights)} (${itemLabel(tights)}).` : '',
    negs.length ? 'STRICT SIZE RULES (very important, do not exaggerate lengths):\n' + negs.map(n => '- ' + n).join('\n') : '',
    'Layering: outerwear on the outside (open or worn naturally), top inside, shoes on the feet, bag carried or worn on the shoulder.',
    hasModel ? "Keep the model's exact face, hairstyle, body shape, height and proportions. Do not change her face." : '',
    `Scene: ${occasionName ? occasionName.toLowerCase() : 'city street'}${weatherLabel ? `, weather ${weatherLabel}` : ''}. Head-to-toe visible (feet included), natural standing pose, natural daylight, Korean street-style photo, vertical 3:4.`,
    '(Tiếng Việt: tạo 1 ảnh toàn thân chân thực mặc đúng các món trên, đúng màu, chất liệu và ĐÚNG ĐỘ DÀI từng món như mô tả.)',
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
  const prompt = buildPrompt(o, { ...ctx, hasModel: !!model, mode: 'collage' });       // để gửi sang ChatGPT / app Gemini
  const apiPrompt = buildPrompt(o, { ...ctx, hasModel: !!model, mode: 'api' });        // để gọi Gemini API
  const itemImgs = [];
  for (const it of outfitList(o).filter(it => !(it.category === 'acc' && it.subtype === 'tights'))) itemImgs.push(await square(it.image, 640));
  const files = [];
  if (model) files.push(new File([await toBlob(model)], 'nguoi-mau.jpg', { type: 'image/jpeg' }));
  files.push(new File([await toBlob(collage)], 'mon-do.jpg', { type: 'image/jpeg' }));
  return { model, collage, prompt, apiPrompt, itemImgs, files };
}

// Tạo ảnh ngay trong app bằng Gemini API: gửi ảnh người mẫu + TỪNG món đồ riêng (AI nhìn rõ kích thước hơn ảnh ghép)
export async function generateWithGemini(prep, key, model = 'auto') {
  const parts = [{ text: prep.apiPrompt || prep.prompt }];
  if (prep.model) parts.push({ text: 'Image 1 (model):' }, { inline_data: { mime_type: 'image/jpeg', data: prep.model.toDataURL('image/jpeg', 0.9).split(',')[1] } });
  const first = prep.model ? 2 : 1;
  if (prep.itemImgs?.length) prep.itemImgs.forEach((d, i) => parts.push({ text: `Image ${first + i}:` }, { inline_data: { mime_type: 'image/jpeg', data: d.split(',')[1] } }));
  else parts.push({ inline_data: { mime_type: 'image/jpeg', data: prep.collage.toDataURL('image/jpeg', 0.9).split(',')[1] } });
  const { json: j } = await callGemini(key, 'image', model, { contents: [{ parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '3:4' } } });
  const img = j.candidates?.[0]?.content?.parts?.find(p => p.inline_data || p.inlineData);
  const d = img?.inline_data || img?.inlineData;
  if (!d) throw new Error('AI không trả về ảnh. Bấm tạo lại, hoặc gửi sang ChatGPT.');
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
