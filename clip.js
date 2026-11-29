// Nhận diện loại đồ MIỄN PHÍ ngay trên máy (CLIP zero-shot qua transformers.js), không cần key.
// Lần đầu tải mô hình ~90MB từ internet, sau đó được lưu cache trong trình duyệt và chạy offline.
import { guessType } from './classify.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';
const LABELS = [
  ['top', 'tshirt', 'a t-shirt'], ['top', 'shirt', 'a button-up shirt'], ['top', 'blouse', 'a blouse'], ['top', 'knit', 'a knitted sweater'],
  ['top', 'hoodie', 'a pullover hoodie'], ['top', 'tank', 'a tank top'], ['top', 'crop', 'a crop top'],
  ['bottom', 'jeans', 'a pair of jeans'], ['bottom', 'slacks', 'a pair of trousers'], ['bottom', 'shorts', 'a pair of shorts'],
  ['bottom', 'miniskirt', 'a short skirt'], ['bottom', 'midiskirt', 'a long skirt'], ['bottom', 'jogger', 'a pair of sweatpants'],
  ['dress', 'casualdress', 'a dress'],
  ['outer', 'denimjk', 'a denim jacket'], ['outer', 'blazer', 'a blazer'], ['outer', 'cardigan', 'a cardigan'], ['outer', 'puffer', 'a puffer jacket'],
  ['outer', 'coat', 'a long coat'], ['outer', 'zipup', 'a zip-up hoodie'], ['outer', 'windbreaker', 'a windbreaker jacket'],
  ['shoes', 'sneaker', 'a pair of sneakers'], ['shoes', 'flats', 'a pair of flat mary jane shoes'], ['shoes', 'heels', 'a pair of high heels'],
  ['shoes', 'boots', 'a pair of boots'], ['shoes', 'sandal', 'a pair of sandals'], ['shoes', 'loafer', 'a pair of loafers'],
  ['bag', 'tote', 'a tote bag'], ['bag', 'backpack', 'a backpack'], ['bag', 'handbag', 'a handbag'], ['bag', 'crossbody', 'a shoulder bag'],
  ['acc', 'cap', 'a baseball cap'], ['acc', 'hat', 'a hat'], ['acc', 'scarf', 'a scarf'], ['acc', 'belt', 'a belt'], ['acc', 'tights', 'a pair of tights'], ['acc', 'glasses', 'sunglasses'],
];

let pipe = null, failed = false;
async function load(onProgress) {
  if (pipe) return pipe;
  if (failed) throw new Error('clip-off');
  try {
    const T = await import(/* @vite-ignore */ LIB);
    T.env.allowLocalModels = false;
    pipe = await T.pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', {
      progress_callback: p => { if (p.status === 'progress' && onProgress) onProgress(Math.round(p.progress || 0)); },
    });
    return pipe;
  } catch (e) { failed = true; throw e; }
}

// canvas có thể trong suốt (đã tách nền) => dán lên nền trắng cho mô hình nhìn rõ
function flat(canvas) {
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

// Trả { category, subtype, conf, by } — luôn trả được kết quả: CLIP nếu tải được, không thì đoán theo hình dáng.
export async function recognize(canvas, onProgress) {
  try {
    const p = await load(onProgress);
    const out = await p(flat(canvas), LABELS.map(l => `a photo of ${l[2]}`));
    out.sort((a, b) => b.score - a.score);
    const best = LABELS.find(l => `a photo of ${l[2]}` === out[0].label);
    return { category: best[0], subtype: best[1], conf: out[0].score > 0.45 ? 'high' : 'low', by: 'clip' };
  } catch (e) {
    if (e.message !== 'clip-off') console.warn('CLIP lỗi, dùng đoán theo hình dáng', e);
    return { ...guessType(canvas), by: 'shape' };
  }
}
