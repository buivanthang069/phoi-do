// Người mẫu ảo 2D + mặc thử đồ (ghép ảnh đã tách nền lên người mẫu). Miễn phí, chạy trên máy.
import { subtypeOf } from './data.js';
import { pieces } from './engine.js';

export const SKINS = ['#f6d7c3', '#eec1a1', '#e0a982', '#c68a62', '#9a6342', '#6b4330'];
export const HAIRS = ['#1b1512', '#3b2418', '#6a4128', '#a0703f', '#d9b57a', '#8e3b46', '#c9c3d6'];

const SHAPE = { // [vai, eo, hông] nửa bề ngang
  '': [52, 34, 50], pear: [46, 34, 60], apple: [52, 46, 52], hourglass: [52, 30, 54], rectangle: [50, 42, 50], invtriangle: [60, 36, 46],
};

function body(p) {
  const [sh, wa, hi] = SHAPE[p.bodyShape || ''] || SHAPE[''];
  const skin = p.skin || SKINS[1];
  const hair = p.hair || HAIRS[0];
  const cx = 150;
  const hairBack = {
    long: `<path d="M${cx - 40} 70 Q${cx - 44} 20 ${cx} 22 Q${cx + 44} 20 ${cx + 40} 70 L${cx + 46} 190 Q${cx} 205 ${cx - 46} 190 Z" fill="${hair}"/>`,
    medium: `<path d="M${cx - 40} 70 Q${cx - 44} 20 ${cx} 22 Q${cx + 44} 20 ${cx + 40} 70 L${cx + 44} 130 Q${cx} 140 ${cx - 44} 130 Z" fill="${hair}"/>`,
    short: `<path d="M${cx - 38} 74 Q${cx - 42} 22 ${cx} 24 Q${cx + 42} 22 ${cx + 38} 74 L${cx + 38} 100 L${cx - 38} 100 Z" fill="${hair}"/>`,
    bun: `<circle cx="${cx}" cy="22" r="20" fill="${hair}"/>`,
  }[p.hairStyle || 'long'];
  return `
  <g>
    ${hairBack}
    <!-- chân -->
    <path d="M${cx - hi + 10} 300 Q${cx - 30} 420 ${cx - 26} 548 L${cx - 8} 548 Q${cx - 6} 420 ${cx} 330 Q${cx + 6} 420 ${cx + 8} 548 L${cx + 26} 548 Q${cx + 30} 420 ${cx + hi - 10} 300 Z" fill="${skin}"/>
    <ellipse cx="${cx - 18}" cy="556" rx="16" ry="7" fill="${skin}"/><ellipse cx="${cx + 18}" cy="556" rx="16" ry="7" fill="${skin}"/>
    <!-- tay -->
    <path d="M${cx - sh} 128 Q${cx - sh - 18} 210 ${cx - sh - 14} 300 L${cx - sh} 302 Q${cx - sh + 2} 220 ${cx - sh + 12} 160 Z" fill="${skin}"/>
    <path d="M${cx + sh} 128 Q${cx + sh + 18} 210 ${cx + sh + 14} 300 L${cx + sh} 302 Q${cx + sh - 2} 220 ${cx + sh - 12} 160 Z" fill="${skin}"/>
    <!-- thân -->
    <path d="M${cx - 12} 100 L${cx + 12} 100 L${cx + 14} 118 Q${cx + sh} 118 ${cx + sh} 132 Q${cx + wa + 6} 190 ${cx + wa} 232 Q${cx + hi} 270 ${cx + hi - 4} 310 L${cx - hi + 4} 310 Q${cx - hi} 270 ${cx - wa} 232 Q${cx - wa - 6} 190 ${cx - sh} 132 Q${cx - sh} 118 ${cx - 14} 118 Z" fill="${skin}"/>
    <!-- đồ lót mặc định -->
    <path d="M${cx - wa - 4} 150 Q${cx} 140 ${cx + wa + 4} 150 L${cx + wa + 2} 175 Q${cx} 182 ${cx - wa - 2} 175 Z" fill="#ffffffcc"/>
    <path d="M${cx - hi + 6} 280 L${cx + hi - 6} 280 L${cx + 20} 330 L${cx - 20} 330 Z" fill="#ffffffcc"/>
    <!-- đầu -->
    <ellipse cx="${cx}" cy="66" rx="32" ry="38" fill="${skin}"/>
    <path d="M${cx - 33} 64 Q${cx - 30} 24 ${cx} 26 Q${cx + 30} 24 ${cx + 33} 64 Q${cx + 10} 40 ${cx - 33} 64 Z" fill="${hair}"/>
    <circle cx="${cx - 12}" cy="70" r="3" fill="#2b2b2b"/><circle cx="${cx + 12}" cy="70" r="3" fill="#2b2b2b"/>
    <path d="M${cx - 8} 86 Q${cx} 92 ${cx + 8} 86" stroke="#b5564f" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <circle cx="${cx - 20}" cy="80" r="5" fill="#f19a9a55"/><circle cx="${cx + 20}" cy="80" r="5" fill="#f19a9a55"/>
  </g>`;
}

// Mốc cơ thể (theo khung 300x600). Người mẫu vẽ dùng mốc mặc định; ảnh thật có mốc riêng (profile.avatarAnchors)
export const DEFAULT_ANCHORS = { headTop: 28, headBottom: 104, shY: 118, shL: 92, shR: 208, waistY: 228, hipY: 290, hipL: 96, hipR: 204, kneeY: 420, ankleY: 540, footY: 562, cx: 150 };

// Vị trí của từng loại đồ trên người mẫu: [x, y, rộng, cao, căn ảnh]
function slot(item, A) {
  const st = subtypeOf(item);
  const shW = A.shR - A.shL, hipW = A.hipR - A.hipL;
  const legLen = A.ankleY - A.waistY;
  switch (item.category) {
    case 'top': {
      const short = ['crop', 'babytee'].includes(item.subtype);
      const y = A.shY - 14;
      const bottom = short ? A.waistY + 4 : A.hipY + 18;
      return [A.shL - 14, y, shW + 28, bottom - y, 'xMidYMin'];
    }
    case 'outer': {
      const y = A.shY - 20;
      const bottom = st.shape === 'coat' ? A.kneeY + 30 : A.hipY + 40;
      return [A.shL - 26, y, shW + 52, bottom - y, 'xMidYMin'];
    }
    case 'bottom': {
      const y = A.waistY - 6;
      let bottom = A.ankleY + 8;
      if (st.len === 'short') bottom = A.hipY + (A.kneeY - A.hipY) * 0.55;
      if (st.len === 'midi') bottom = A.kneeY + (A.ankleY - A.kneeY) * 0.45;
      const wide = ['wide', 'midiskirt', 'pleated', 'miniskirt', 'shorts', 'jogger', 'slacks', 'jeans'].includes(item.subtype) ? 22 : 10;
      return [A.hipL - wide, y, hipW + wide * 2, bottom - y, 'xMidYMin'];
    }
    case 'dress': {
      const y = A.shY - 12;
      const bottom = st.shape === 'maxi' ? A.ankleY : A.kneeY + 15;
      return [A.shL - 18, y, shW + 36, bottom - y, 'xMidYMin'];
    }
    case 'shoes': {
      const top = st.shape === 'boot' ? A.kneeY + (A.ankleY - A.kneeY) * 0.45 : A.ankleY - 14;
      return [A.cx - hipW * 0.5, top, hipW, A.footY + 6 - top, 'xMidYMax'];
    }
    case 'bag': return [A.hipR + 2, A.waistY - 30, 80, 110, 'xMidYMid'];
    case 'acc': {
      const headH = A.headBottom - A.headTop;
      if (['cap', 'hat'].includes(item.subtype)) return [A.cx - headH * 0.62, A.headTop - headH * 0.12, headH * 1.24, headH * 0.6, 'xMidYMax'];
      if (item.subtype === 'scarf') return [A.cx - shW * 0.35, A.headBottom - 8, shW * 0.7, A.waistY - A.headBottom, 'xMidYMin'];
      if (item.subtype === 'tights') return [A.hipL, A.hipY, hipW, A.ankleY - A.hipY, 'xMidYMax'];
      return [A.cx - 40, A.headTop + headH * 0.3, 80, 40, 'xMidYMid'];
    }
  }
  return [100, 100, 100, 100, 'xMidYMid'];
}
const ORDER = ['acc-tights', 'bottom', 'shoes', 'top', 'dress', 'outer', 'acc-scarf', 'bag', 'acc'];
const ord = it => { const k = it.category === 'acc' && ['tights', 'scarf'].includes(it.subtype) ? 'acc-' + it.subtype : it.category; const i = ORDER.indexOf(k); return i < 0 ? 99 : i; };

export function renderTryOn(outfit, profile = {}, opts = {}) {
  const list = outfit ? pieces(outfit).slice().sort((a, b) => ord(a) - ord(b)) : [];
  const photo = profile.avatarMode === 'photo' && profile.avatarPhoto;
  const bg = photo
    ? `<image href="${profile.avatarPhoto}" x="0" y="0" width="300" height="600" preserveAspectRatio="xMidYMid meet"/>`
    : body(profile);
  const A = { ...DEFAULT_ANCHORS, ...(photo && profile.avatarAnchors ? profile.avatarAnchors : {}) };
  const layers = list.map(it => {
    const [x, y, w, h, al] = slot(it, A);
    const f = it.fit || { s: 1, dx: 0, dy: 0 };
    const W = w * f.s, H = h * f.s;
    const X = x + (w - W) / 2 + (f.dx || 0), Y = y + (f.dy || 0);
    const sel = opts.selected === it.id ? `<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="none" stroke="#e0567a" stroke-dasharray="6 4" stroke-width="2"/>` : '';
    return `<image data-id="${it.id}" href="${it.image}" x="${X}" y="${Y}" width="${W}" height="${H}" preserveAspectRatio="${al} meet"/>${sel}`;
  }).join('');
  return `<svg class="tryon-svg" viewBox="0 0 300 600" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Người mẫu ảo mặc thử">
    <ellipse cx="150" cy="565" rx="80" ry="10" fill="#00000014"/>${bg}${layers}</svg>`;
}
