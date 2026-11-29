// Xử lý ảnh trên máy: thu nhỏ, tách nền, nhận màu
import { COLORS, colorById, SUBTYPES } from './data.js';

function decode(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không đọc được ảnh'));
    img.src = url;
  });
}
// Ảnh iPhone (.HEIC) máy tính Windows/Chrome không đọc được: tự đổi sang JPG (thư viện miễn phí heic2any)
let heicLib;
function loadHeicLib() {
  if (window.heic2any) return Promise.resolve(window.heic2any);
  if (!heicLib) heicLib = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
    sc.onload = () => resolve(window.heic2any);
    sc.onerror = () => { heicLib = null; reject(new Error('Không tải được bộ đổi ảnh HEIC')); };
    document.head.appendChild(sc);
  });
  return heicLib;
}
export async function fileToImage(file) {
  const isHeic = /\.(heic|heif)$/i.test(file.name || '') || /hei[cf]/i.test(file.type || '');
  // Safari đọc được HEIC trực tiếp; máy khác lỗi thì đổi sang JPG
  try { return await decode(file); } catch (e) { if (!isHeic && !/^image\/?$|^$/.test(file.type || '')) throw e; }
  const h = await loadHeicLib();
  let out = await h({ blob: file, toType: 'image/jpeg', quality: 0.9 });
  if (Array.isArray(out)) out = out[0];
  return decode(out);
}
export function loadImage(src) {
  return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
}

export function toCanvas(img, max = 900) {
  const s = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const c = document.createElement('canvas');
  c.width = Math.round((img.naturalWidth || img.width) * s);
  c.height = Math.round((img.naturalHeight || img.height) * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// Ảnh tách nền: ưu tiên WebP (nhẹ, giữ nền trong suốt), máy không hỗ trợ thì dùng PNG
export const canvasToData = (c, transparent) => {
  if (!transparent) return c.toDataURL('image/jpeg', 0.82);
  const w = c.toDataURL('image/webp', 0.85);
  return w.startsWith('data:image/webp') ? w : c.toDataURL('image/png');
};

// Cách 1: AI tách nền chạy ngay trên máy (thư viện miễn phí, tải 1 lần ~40MB rồi dùng mãi)
let bgLib;
export async function removeBackgroundAI(blobOrCanvas, onProgress) {
  if (!bgLib) bgLib = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
  const blob = blobOrCanvas instanceof Blob ? blobOrCanvas : await new Promise(r => blobOrCanvas.toBlob(r, 'image/png'));
  const out = await bgLib.removeBackground(blob, {
    progress: (key, cur, total) => onProgress && total && onProgress(Math.round((cur / total) * 100)),
    output: { format: 'image/png' },
  });
  const img = await loadImage(URL.createObjectURL(out));
  return trim(toCanvas(img, 900));
}

// Cách 2 (dự phòng, không cần mạng): xoá nền phẳng (nền trắng/tường trơn) bằng loang màu từ 4 góc
export function removeBackgroundSimple(canvas, tol = 38) {
  const c = document.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h);
  const px = d.data;
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h * 4 + 8);
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, 0], [0, h >> 1], [w - 1, h >> 1]];
  for (const [sx, sy] of corners) {
    const si = (sy * w + sx) * 4;
    const r0 = px[si], g0 = px[si + 1], b0 = px[si + 2];
    let top = 0;
    stack[top++] = sy * w + sx;
    while (top) {
      const p = stack[--top];
      if (seen[p]) continue;
      const i = p * 4;
      if (Math.abs(px[i] - r0) + Math.abs(px[i + 1] - g0) + Math.abs(px[i + 2] - b0) > tol * 3) continue;
      seen[p] = 1;
      px[i + 3] = 0;
      const x = p % w, y = (p - x) / w;
      if (x + 1 < w && !seen[p + 1]) stack[top++] = p + 1;
      if (x > 0 && !seen[p - 1]) stack[top++] = p - 1;
      if (y + 1 < h && !seen[p + w]) stack[top++] = p + w;
      if (y > 0 && !seen[p - w]) stack[top++] = p - w;
      if (top >= stack.length - 4) break;
    }
  }
  ctx.putImageData(d, 0, 0);
  return trim(c);
}

// Cắt bỏ phần trong suốt thừa xung quanh
export function trim(c) {
  const ctx = c.getContext('2d');
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return c;
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

// Nhận màu chủ đạo: lấy mẫu điểm ảnh (bỏ nền trong suốt, hoặc chỉ lấy vùng giữa nếu còn nền)
export function dominantColor(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  let hasAlpha = false;
  for (let i = 3; i < d.length; i += 400) if (d[i] < 200) { hasAlpha = true; break; }
  const counts = {};
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 4000)));
  let total = 0;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    if (!hasAlpha && (x < w * 0.25 || x > w * 0.75 || y < h * 0.2 || y > h * 0.8)) continue;
    const i = (y * w + x) * 4;
    if (d[i + 3] < 128) continue;
    const id = nearestColor(d[i], d[i + 1], d[i + 2]);
    counts[id] = (counts[id] || 0) + 1; total++;
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return 'black';
  // nhiều màu đều nhau => hoạ tiết
  const nonTiny = sorted.filter(([, n]) => n / total > 0.12);
  if (nonTiny.length >= 3 && sorted[0][1] / total < 0.45) return 'pattern';
  return sorted[0][0];
}

const PAL = COLORS.filter(c => !c.pattern).map(c => ({ id: c.id, lab: rgb2lab(...hex2rgb(c.hex)) }));
function nearestColor(r, g, b) {
  const lab = rgb2lab(r, g, b);
  let best = PAL[0], bd = Infinity;
  for (const p of PAL) {
    const dd = (lab[0] - p.lab[0]) ** 2 + (lab[1] - p.lab[1]) ** 2 + (lab[2] - p.lab[2]) ** 2;
    if (dd < bd) { bd = dd; best = p; }
  }
  return best.id;
}
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function rgb2lab(r, g, b) {
  [r, g, b] = [r, g, b].map(v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  [x, y, z] = [x, y, z].map(v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// Hình vẽ minh hoạ (khi chưa có ảnh, và cho đồ mẫu)
export function placeholderSVG(category, subtype, colorId) {
  const c = colorById(colorId);
  const fill = c.pattern ? 'url(#p)' : c.hex;
  const st = (SUBTYPES[category] || []).find(s => s.id === subtype);
  const shape = st?.shape || 'acc';
  const S = 'stroke="#00000033" stroke-width="2"';
  const paths = {
    tee: `<path d="M30 20 L55 10 Q60 22 70 22 Q80 22 85 10 L110 20 L125 48 L105 56 L102 45 L102 120 L38 120 L38 45 L35 56 L15 48 Z" fill="${fill}" ${S}/>`,
    shirt: `<path d="M30 20 L55 10 L70 26 L85 10 L110 20 L128 70 L108 74 L102 45 L102 122 L38 122 L38 45 L32 74 L12 70 Z" fill="${fill}" ${S}/><path d="M70 26 V122" stroke="#00000033" stroke-width="2"/>`,
    blouse: `<path d="M32 20 L56 12 Q70 30 84 12 L108 20 L126 60 L106 64 L102 48 Q108 90 112 118 L28 118 Q32 90 38 48 L34 64 L14 60 Z" fill="${fill}" ${S}/>`,
    crop: `<path d="M30 30 L55 20 Q70 32 85 20 L110 30 L125 56 L105 62 L102 52 L102 95 L38 95 L38 52 L35 62 L15 56 Z" fill="${fill}" ${S}/>`,
    tank: `<path d="M48 12 L54 12 Q58 40 70 40 Q82 40 86 12 L92 12 Q96 40 104 50 L104 120 L36 120 L36 50 Q44 40 48 12 Z" fill="${fill}" ${S}/>`,
    sweater: `<path d="M28 22 L55 12 Q70 24 85 12 L112 22 L132 112 L112 116 L102 52 L102 124 L38 124 L38 52 L28 116 L8 112 Z" fill="${fill}" ${S}/>`,
    jacket: `<path d="M26 22 L55 10 L66 40 L70 124 L36 124 L38 54 L28 116 L8 112 Z M114 22 L85 10 L74 40 L70 124 L104 124 L102 54 L112 116 L132 112 Z" fill="${fill}" ${S}/>`,
    coat: `<path d="M26 22 L55 10 L66 40 L70 136 L30 136 L38 54 L28 120 L8 116 Z M114 22 L85 10 L74 40 L70 136 L110 136 L102 54 L112 120 L132 116 Z" fill="${fill}" ${S}/>`,
    pants: `<path d="M38 10 L102 10 L108 136 L80 136 L70 50 L60 136 L32 136 Z" fill="${fill}" ${S}/>`,
    wide: `<path d="M40 10 L100 10 L118 136 L76 136 L70 56 L64 136 L22 136 Z" fill="${fill}" ${S}/>`,
    shorts: `<path d="M38 20 L102 20 L110 80 L76 82 L70 50 L64 82 L30 80 Z" fill="${fill}" ${S}/>`,
    skirt: `<path d="M44 20 L96 20 L118 90 L22 90 Z" fill="${fill}" ${S}/>`,
    longskirt: `<path d="M46 10 L94 10 L114 130 L26 130 Z" fill="${fill}" ${S}/>`,
    dress: `<path d="M50 6 L56 6 Q60 30 70 30 Q80 30 84 6 L90 6 Q94 34 98 50 L88 62 L120 132 L20 132 L52 62 L42 50 Q46 34 50 6 Z" fill="${fill}" ${S}/>`,
    maxi: `<path d="M50 4 L56 4 Q60 24 70 24 Q80 24 84 4 L90 4 Q94 30 96 44 L88 54 L116 138 L24 138 L52 54 L44 44 Q46 30 50 4 Z" fill="${fill}" ${S}/>`,
    sneaker: `<path d="M14 90 Q16 60 40 62 L62 66 Q80 80 110 84 Q128 88 126 104 L14 104 Z" fill="${fill}" ${S}/><path d="M14 104 L126 104 L126 112 L14 112 Z" fill="#eee" ${S}/>`,
    flat: `<path d="M16 96 Q18 78 44 80 L100 84 Q124 88 124 102 L16 104 Z" fill="${fill}" ${S}/>`,
    heel: `<path d="M20 70 Q60 70 90 96 L122 98 Q126 106 118 108 L84 108 Q60 92 34 92 L30 116 L24 116 Z" fill="${fill}" ${S}/>`,
    boot: `<path d="M40 20 L74 20 L76 84 Q110 86 122 100 L122 112 L36 112 Z" fill="${fill}" ${S}/>`,
    tote: `<path d="M30 50 L110 50 L104 130 L36 130 Z" fill="${fill}" ${S}/><path d="M50 50 Q50 18 70 18 Q90 18 90 50" fill="none" stroke="${c.hex}" stroke-width="6"/>`,
    backpack: `<rect x="34" y="30" width="72" height="100" rx="22" fill="${fill}" ${S}/><rect x="48" y="80" width="44" height="36" rx="8" fill="#00000022"/>`,
    bag: `<rect x="28" y="60" width="84" height="60" rx="12" fill="${fill}" ${S}/><path d="M48 60 Q48 30 70 30 Q92 30 92 60" fill="none" stroke="${c.hex}" stroke-width="6"/>`,
    cap: `<path d="M30 90 Q30 40 70 40 Q110 40 110 90 Z" fill="${fill}" ${S}/><path d="M100 86 Q130 90 132 98 L100 96 Z" fill="${fill}" ${S}/>`,
    acc: `<circle cx="70" cy="70" r="40" fill="${fill}" ${S}/>`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140"><defs><pattern id="p" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#f3d9e8"/><circle cx="8" cy="8" r="4" fill="#8a5ab4"/></pattern></defs>${paths[shape] || paths.acc}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
