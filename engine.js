// Bộ máy phối đồ: chạy hoàn toàn trên máy, dựa trên quy tắc của stylist
import { colorById, subtypeOf, occById, styleName, COLORS, SUBTYPES } from './data.js';

const MAIN = ['top', 'bottom', 'dress', 'outer'];

export const fOf = it => it.formality ?? subtypeOf(it).f;
export const wOf = it => it.warmth ?? subtypeOf(it).w;
const cname = id => colorById(id).name.toLowerCase();
const sname = it => subtypeOf(it).name.toLowerCase();
const label = it => it.name || `${subtypeOf(it).name} ${cname(it.color)}`;

export function pieces(o) {
  return [o.top, o.bottom, o.dress, o.outer, o.shoes, o.bag, o.acc, ...(o.extra || [])].filter(Boolean);
}

// ===== Giặt giũ & tình trạng đồ =====
// laundry: 'clean' (sạch, sẵn sàng) | 'dirty' (đã mặc, cần giặt) | 'washing' (đang giặt)
// condition: 'good' (tốt) | 'old' (cũ, sắp thanh lý) | 'fix' (hỏng, cần sửa)
// washEvery: mặc bao nhiêu lần thì cần giặt (0 = không theo dõi, VD giày, túi)
export function defaultWashEvery(it) {
  if (it.category === 'top' || it.category === 'dress') return 1;
  if (it.category === 'bottom') return 2;
  if (it.category === 'outer') return 5;
  if (it.category === 'acc') return it.subtype === 'tights' ? 1 : 0;
  return 0; // giày, túi
}
export const washEveryOf = it => it.washEvery ?? defaultWashEvery(it);
export const laundryOf = it => it.laundry || 'clean';
// Có được đưa vào phối đồ không
export const isAvailable = it => !it.hidden && laundryOf(it) === 'clean' && it.condition !== 'fix';
// Ghi nhận đã mặc. Trả về true nếu món chuyển sang "cần giặt".
// Cả bộ vừa chọn đều vào "Đã mặc". Món chưa tới lúc giặt (giày, túi, áo khoác mới mặc 1-2 lần…)
// sẽ tự về "Sẵn sàng" từ hôm sau (autoReady). Trả về true nếu món thật sự cần giặt.
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function markWorn(it, now = Date.now()) {
  it.wears = (it.wears || 0) + 1;
  it.lastWorn = now;
  it.laundry = 'dirty';
  const every = washEveryOf(it);
  if (every) it.sinceWash = (it.sinceWash || 0) + 1;
  const needWash = !!every && it.sinceWash >= every;
  if (needWash) delete it.autoReady; else it.autoReady = dayOf(now);
  return needWash;
}
// Gọi khi mở app: món "Đã mặc" không cần giặt thì sang ngày mới tự về "Sẵn sàng". Trả về các món đã đổi.
export function releaseWorn(items, now = Date.now()) {
  const today = dayOf(now), changed = [];
  for (const it of items) if (it.autoReady && it.autoReady !== today && laundryOf(it) === 'dirty') { it.laundry = 'clean'; delete it.autoReady; changed.push(it); }
  return changed;
}
export function markClean(it, now = Date.now()) { it.laundry = 'clean'; it.sinceWash = 0; it.lastWashed = now; delete it.autoReady; }

// Ghép bộ đồ từ danh sách id (dùng cho Gemini chọn đồ). Món thứ 2 cùng loại (VD: 2 áo khoác) vào "extra".
export function fromIds(ids, items) {
  const o = { extra: [] }, seen = new Set();
  for (const id of ids || []) {
    const it = items.find(i => i.id === id);
    if (!it || seen.has(id)) continue;
    seen.add(id);
    if (!o[it.category]) o[it.category] = it; else o.extra.push(it);
  }
  if (o.dress && (o.top || o.bottom)) { // đầm + áo/quần: giữ đầm, áo quần coi như lớp thêm
    for (const k of ['top', 'bottom']) if (o[k]) { o.extra.push(o[k]); delete o[k]; }
  }
  if (!o.extra.length) delete o.extra;
  const ok = o.dress || (o.top && o.bottom);
  return ok ? o : null;
}
// Bộ người dùng đã bấm "Không thích": không bao giờ gợi ý lại (so theo áo/quần/đầm/áo khoác/giày)
let BANNED = [];
export const banCore = o => ['top', 'bottom', 'dress', 'outer', 'shoes'].map(k => o[k]?.id).filter(Boolean);
export function setBanned(list) { BANNED = (list || []).map(b => b.ids || b); }
export const isBanned = o => { const ids = new Set(pieces(o).map(p => p.id)); return BANNED.some(b => b.length && b.every(id => ids.has(id))); };
export const outfitKey = o => pieces(o).map(p => p.id).sort().join('|');

function hueDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Quan hệ giữa 2 màu: điểm 0..1 + tên quan hệ
export function colorPair(aId, bId) {
  const a = colorById(aId), b = colorById(bId);
  if (a.pattern && b.pattern) return { s: 0.15, rel: 'pattern2' };
  if (a.pattern || b.pattern) {
    const other = a.pattern ? b : a;
    return { s: other.neutral ? 0.9 : 0.45, rel: other.neutral ? 'pattern-solid' : 'pattern-color' };
  }
  if (a.id === b.id) return { s: a.neutral ? 0.75 : 0.7, rel: 'same' };
  if (a.neutral && b.neutral) {
    // đen + nâu, navy + đen hơi khó
    const hard = (x, y) => (a.id === x && b.id === y) || (a.id === y && b.id === x);
    if (hard('black', 'navy') || hard('black', 'brown')) return { s: 0.5, rel: 'neutral-hard' };
    return { s: 0.85, rel: 'neutral' };
  }
  if (a.neutral || b.neutral) return { s: 0.92, rel: 'neutral-accent' };
  const d = hueDiff(a.hue, b.hue);
  if (d <= 40) return { s: 0.8, rel: 'analog' };
  if (d >= 150) return { s: 0.68, rel: 'complement' };
  if (d >= 100 && d < 150) return { s: 0.5, rel: 'triad' };
  return { s: 0.3, rel: 'clash' };
}

function levelText(l) {
  return { hot: 'nóng', warm: 'ấm', cool: 'se lạnh', cold: 'lạnh' }[l];
}

// ===== LUẬT PHỐI KIỂU GIỚI TRẺ HÀN (viết lại 30/11/2026) =====
// Căn cứ (đọc ngày 30/11/2026):
//  [V1] Vogue Korea 09/12/2024 "롱부츠 필승 조합 7"   [A2] Allure Korea 31/10/2025 "겨울 부츠 코디"
//  [V3] Vogue Korea 19/01/2026 "트레이닝 팬츠"        [W4] W Korea 04/12/2025 "스웨트 팬츠"
//  [A5] Allure Korea 07/11/2026 "플리츠 스커트"        [A6] Allure Korea 25/12/2023 "겨울 치마 코디"
//  [W7] W Korea 03/12/2025 "미디스커트+롱부츠"        [M8] Musinsa 09/11/2026 "겨울 스타일링"
//  [N10] News-WA 20/10/2025 "기온별 옷차림"
// Điều nào không có trong nguồn mà là suy luận thì ghi (suy luận).
const lname = p => (p?.name || '').toLowerCase();
const isLegging = p => /legging/.test(lname(p));
export const isSweatBottom = p => !!p && p.category === 'bottom' && !isLegging(p) && (p.subtype === 'jogger' || /nỉ|jogger|thể thao|jogging/.test(lname(p)));
const isSportyTop = p => !!p && (p.subtype === 'hoodie' || (p.category === 'top' && /nỉ|hoodie/.test(lname(p))));
const isCozyShoe = p => !!p && /lót lông|ugg|bông/.test(lname(p));
const isTallBoot = p => !!p && p.subtype === 'boots' && (p.len ? ['midcalf', 'belowknee', 'overknee'].includes(p.len) : !/cổ ngắn|cổ thấp|ankle/.test(lname(p)));
const isTailored = p => !!p && p.category === 'outer' && (['coat', 'blazer'].includes(p.subtype) || /dạ|tweed|măng tô|trench|blazer|vest/.test(lname(p)));
const isFurOrPuffer = p => !!p && p.category === 'outer' && (['puffer', 'zipup', 'windbreaker'].includes(p.subtype) || /lông|phao|da biker|da lộn/.test(lname(p)));
const isDressyBag = p => !!p && p.category === 'bag' && (['handbag', 'clutch'].includes(p.subtype) || /túi da/.test(lname(p)));
const isFormalBottom = p => !!p && p.category === 'bottom' && (['slacks', 'midiskirt'].includes(p.subtype) || /tweed|ống loe/.test(lname(p)));
const isLongPants = p => !!p && p.category === 'bottom' && subtypeOf(p).len === 'long';
const isSkirt = p => !!p && p.category === 'bottom' && ['miniskirt', 'midiskirt', 'pleated'].includes(p.subtype);
const isShortBottom = p => !!p && p.category === 'bottom' && ['miniskirt', 'pleated', 'shorts'].includes(p.subtype);
const TONE = { black: 'dark', navy: 'dark', grey: 'grey', white: 'light', cream: 'light', beige: 'warm', brown: 'warm', denim: 'denim' };
const sameTone = (a, b) => a && b && (a.color === b.color || (TONE[a.color] && TONE[a.color] === TONE[b.color]));

// Lỗi phối: [{pen: điểm trừ, t: lời giải thích}]
export function styleClashes(o) {
  const ps = pieces(o), out = [];
  // Gu riêng do người dùng đặt trên từng món: luôn được tôn trọng trước tiên
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (a.avoidWith?.includes(b.id) || b.avoidWith?.includes(a.id)) out.push({ pen: 60, t: `Bạn đã đặt: không phối ${label(a)} với ${label(b)}.` });
  }
  const bot = o.bottom, shoes = o.shoes;
  const outers = ps.filter(p => p.category === 'outer');
  const sweat = ps.find(isSweatBottom);
  if (sweat) {
    // [V3][M8]: quần nỉ/track pants luôn đi sneaker; [A2][W4]: hoặc boots lót lông kiểu UGG.
    // [W4] có boots ống rộng nhưng phải nhét gấu quần vào boots, kiểu này khó và không hợp quần ống rộng (suy luận).
    if (isTallBoot(shoes) && !isCozyShoe(shoes)) out.push({ pen: 40, t: `${cap(label(sweat))} đi ${label(shoes).toLowerCase()} bị lệch: quần nỉ ống rộng trùm lên boots trông như mặc đồ ngủ đi giày đi tiệc. Tạp chí Hàn chỉ phối quần nỉ với sneaker hoặc boots lót lông kiểu UGG.` });
    else if (shoes && !isCozyShoe(shoes) && ['flats', 'heels', 'loafer', 'boots'].includes(shoes.subtype)) out.push({ pen: 30, t: `Quần nỉ không đi ${label(shoes).toLowerCase()}. Đổi sang sneaker (hoặc giày lót lông).` });
    // [V3]: track pants + áo khoác lịch sự CHỈ khi đi sneaker và cùng tông (tone-on-tone). Ngoài ra là lệch.
    const tail = outers.find(isTailored);
    if (tail && !(shoes?.subtype === 'sneaker' && sameTone(tail, sweat))) out.push({ pen: 22, t: `${cap(label(tail))} đi với quần nỉ dễ lệch. Muốn mặc thì phải cùng tông màu với quần và đi sneaker; dễ nhất là khoác áo phao, áo lông, hoodie khoá kéo.` });
    if (isDressyBag(o.bag)) out.push({ pen: 12, t: 'Túi da lịch sự không hợp quần nỉ, nên đổi sang balo hoặc túi vải.' });
  }
  // [A2]: quần dài + boots cao: gấu quần lửng lơ ở cổ boots ("애매한 기장") là lỗi; quần ống rộng nên đi boots cổ ngắn.
  if (!sweat && isLongPants(bot) && isTallBoot(shoes)) out.push({ pen: 15, t: `${cap(label(bot))} đi boots cao bắp chân thì gấu quần lửng lơ ở cổ boots. Quần dài nên đi sneaker, loafer hoặc boots cổ ngắn; boots cao để dành cho váy.` });
  // Legging mặc thay quần ra đường (suy luận: không nguồn nào gợi ý)
  const leg = ps.find(isLegging);
  if (leg) out.push({ pen: 25, t: `${cap(label(leg))} nên mặc lót trong váy, mặc thay quần đi học trông như đồ tập.` });
  if (isSportyTop(o.top) && (isFormalBottom(bot) || ['heels', 'loafer'].includes(shoes?.subtype))) out.push({ pen: 20, t: 'Áo nỉ/hoodie thể thao không đi với quần tây, váy dài lịch sự hay giày cao gót (suy luận).' });
  const ref = bot || o.dress;
  if (shoes && ref && !sweat && Math.abs(fOf(shoes) - fOf(ref)) >= 3) out.push({ pen: 12, t: `${cap(label(shoes))} và ${label(ref).toLowerCase()} chênh nhau quá nhiều về độ trang trọng.` });
  return out;
}

// Công thức được tạp chí / shop Hàn gợi ý: [{bonus, t}]
export function koreanFormulas(o, temp = 20, occasion = 'choi') {
  const ps = pieces(o), out = [];
  const school = occasion === 'hoc';
  const bot = o.bottom, shoes = o.shoes, outer = o.outer;
  const tops = ps.filter(p => p.category === 'top');
  const knit = tops.find(t => ['knit', 'hoodie'].includes(t.subtype) || /len/.test(lname(t)));
  const sweat = ps.find(isSweatBottom);
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (a.loveWith?.includes(b.id) || b.loveWith?.includes(a.id)) out.push({ bonus: 10, t: `Đúng gu bạn: ${label(a)} đi với ${label(b)}.` });
  }
  if (sweat && shoes?.subtype === 'sneaker') out.push({ bonus: 8, t: 'Quần nỉ + sneaker: công thức thể thao chuẩn trên Musinsa và Vogue Korea.' });
  if (sweat && isFurOrPuffer(outer) && (shoes?.subtype === 'sneaker' || isCozyShoe(shoes))) out.push({ bonus: 6, t: 'Áo phao/áo lông + quần nỉ: kiểu "sporty" mùa đông Musinsa hay gợi ý; thêm mũ len hoặc băng đô là chuẩn.' });
  if (isSkirt(bot) && isTallBoot(shoes) && school) out.push({ bonus: -6, t: 'Váy + boots cao đẹp nhưng hơi điệu cho ngày đi học, hợp đi chơi, hẹn hò hơn.' });
  else if (isSkirt(bot) && isTallBoot(shoes)) {
    if (knit) out.push({ bonus: 10, t: `Áo len dày + ${label(bot).toLowerCase()} + boots cao: bộ ba mùa đông W Korea và Vogue Korea gợi ý, vừa ấm vừa nữ tính.` });
    else out.push({ bonus: 6, t: 'Chân váy đi boots cao là cách mặc váy mùa đông quen thuộc của con gái Hàn.' });
  }
  if (bot?.subtype === 'pleated' && shoes?.subtype === 'sneaker' && temp >= 15) out.push({ bonus: 5, t: 'Chân váy xếp ly ngắn + sneaker: kiểu trẻ trung Allure Korea gợi ý cho ngày mát.' });
  if (isShortBottom(bot) && temp < 15) {
    if (ps.some(p => p.subtype === 'tights')) out.push({ bonus: 6, t: 'Có quần tất lót lông: mặc váy ngắn ngày lạnh vẫn ấm.' });
    else if (!isTallBoot(shoes)) out.push({ bonus: -12, t: `Trời ${temp}°C mà váy/quần ngắn không có boots hay quần tất sẽ lạnh chân. Thêm quần tất lót lông hoặc đổi sang boots.` });
  }
  if (bot && bot.subtype === 'jeans' && /ống rộng/.test(lname(bot)) && shoes?.subtype === 'sneaker' && outer && !isTailored(outer)) out.push({ bonus: 5, t: 'Jeans ống rộng + sneaker + áo khoác ngắn: kiểu "heritage" Musinsa hay phối.' });
  // Đi học: đơn giản, thoải mái (theo ý người dùng 30/11: "đi học thì kết hợp bình thường thôi")
  if (school) {
    if (isLongPants(bot) && (shoes?.subtype === 'sneaker' || isCozyShoe(shoes))) out.push({ bonus: 8, t: 'Quần dài + sneaker: gọn gàng, thoải mái đi lại cả ngày ở trường.' });
    if (['backpack', 'tote'].includes(o.bag?.subtype)) out.push({ bonus: 3, t: `${cap(label(o.bag))} tiện đựng sách vở, laptop.` });
    const fancy = ps.filter(p => /tweed|\(set\)|bolero/.test(lname(p)) || ['heels', 'clutch', 'handbag'].includes(p.subtype));
    if (fancy.length) out.push({ bonus: -8 * fancy.length, t: `${fancy.map(p => label(p)).join(', ')} hơi cầu kỳ cho ngày đi học, để dành đi chơi.` });
    if (ps.length > 6) out.push({ bonus: -5, t: 'Nhiều món quá, đi học nên gọn hơn.' });
  }
  const main = [bot || o.dress, outer, tops[0]].filter(Boolean);
  if (main.length >= 2 && main.every(p => sameTone(p, main[0]))) out.push({ bonus: 5, t: 'Phối cùng tông (tone-on-tone): cách các tạp chí Hàn hay dùng để bộ đồ trông sang và liền mạch.' });
  return out;
}

// Áo khoác cần theo nhiệt độ [N10] (nhiệt độ ban ngày)
export function layerNeed(temp) {
  if (temp <= 4) return { w: 3, t: `Trời ${temp}°C rất lạnh: cần áo phao hoặc áo khoác dày, thêm khăn.` };
  if (temp <= 8) return { w: 3, t: `Trời ${temp}°C: cần măng tô dạ, áo lông hoặc áo phao, bên trong áo len.` };
  if (temp <= 11) return { w: 2, t: `Trời ${temp}°C: trench coat, áo khoác hoặc áo len dày là vừa.` };
  if (temp <= 16) return { w: 2, t: `Trời ${temp}°C: cardigan, áo khoác mỏng hoặc áo len xếp lớp.` };
  return { w: 0, t: '' };
}

// ===== Chấm điểm 1 bộ đồ và viết lời giải thích =====
export function evaluate(o, ctx) {
  const occ = occById(ctx.occasion);
  const cl = ctx.climate || { level: 'warm', rain: 0 };
  const prof = ctx.profile || {};
  const why = [];   // lý do bộ này hợp
  const tips = [];  // mẹo / lưu ý
  let score = 0;

  const ps = pieces(o);
  const main = ps.filter(p => MAIN.includes(p.category));

  // ---- 1. MÀU SẮC (35đ) ----
  const mainColors = main.map(p => p.color);
  const accents = [...new Set(mainColors.filter(c => { const k = colorById(c); return !k.neutral && !k.pattern; }))];
  const patterns = main.filter(p => colorById(p.color).pattern);
  let cs = 0, n = 0;
  for (let i = 0; i < main.length; i++) for (let j = i + 1; j < main.length; j++) { cs += colorPair(main[i].color, main[j].color).s; n++; }
  let colorScore = n ? cs / n : 0.8;
  if (accents.length > 2) colorScore -= 0.25;
  if (patterns.length > 1) colorScore -= 0.3;

  if (patterns.length > 1) {
    tips.push('Có 2 món hoạ tiết cùng lúc dễ bị rối mắt. Nếu được, đổi 1 món sang màu trơn.');
  } else if (patterns.length === 1) {
    why.push({ k: 'color', t: `${cap(label(patterns[0]))} có hoạ tiết nên các món còn lại để trơn, màu trung tính. Đây là quy tắc "1 món nổi, còn lại làm nền" để bộ đồ có điểm nhấn mà không rối.` });
  }
  if (!patterns.length) {
    if (accents.length === 0) {
      const ns = [...new Set(mainColors.map(cname))];
      why.push({ k: 'color', t: `Toàn bộ là màu trung tính (${ns.join(', ')}). Bảng màu trung tính luôn an toàn, trông gọn gàng và "sang" hơn vì không có màu nào tranh nhau.` });
    } else if (accents.length === 1) {
      why.push({ k: 'color', t: `Chỉ có 1 màu nhấn là ${cname(accents[0])}, các món còn lại là màu trung tính làm nền. Chuyên gia hay gọi đây là quy tắc 60-30-10: màu nền chiếm nhiều, màu nhấn chiếm ít để nổi bật.` });
    } else if (accents.length === 2) {
      const pr = colorPair(accents[0], accents[1]);
      if (pr.rel === 'analog') why.push({ k: 'color', t: `${cap(cname(accents[0]))} và ${cname(accents[1])} nằm cạnh nhau trên bánh xe màu (phối "tương đồng"), nên nhìn hài hoà, dịu mắt.` });
      else if (pr.rel === 'complement') why.push({ k: 'color', t: `${cap(cname(accents[0]))} và ${cname(accents[1])} đối nhau trên bánh xe màu (phối "tương phản"). Kiểu này nổi bật, cá tính, hợp đi chơi, chụp ảnh.` });
      else tips.push(`${cap(cname(accents[0]))} và ${cname(accents[1])} hơi khó đi cùng nhau. Có thể thêm 1 món màu trung tính (trắng, be, đen) để cân lại.`);
    } else {
      tips.push('Bộ này có hơn 2 màu nổi, hơi nhiều. Quy tắc an toàn là tối đa 3 màu trong 1 bộ.');
    }
    const top = o.top || o.dress, bot = o.bottom;
    if (top && bot && top.color === bot.color && !colorById(top.color).pattern) {
      why.push({ k: 'color', t: `Áo và quần/váy cùng màu ${cname(top.color)} tạo hiệu ứng "đồng màu" (monochrome): kéo dài dáng, trông cao và gọn hơn.` });
    }
  }
  // giày, túi
  if (o.shoes) {
    const ref = o.bottom || o.dress;
    const sc = colorById(o.shoes.color);
    if (ref && o.shoes.color === ref.color) why.push({ k: 'color', t: `Giày cùng màu với ${sname(ref)} giúp chân trông dài hơn.` });
    else if (o.bag && o.bag.color === o.shoes.color) why.push({ k: 'color', t: `Giày và túi cùng màu ${cname(o.shoes.color)}: chi tiết nhỏ nhưng làm bộ đồ trông chỉn chu, có chủ đích.` });
    else if (!sc.neutral && accents.length && !accents.includes(o.shoes.color)) { colorScore -= 0.1; tips.push(`Giày màu ${cname(o.shoes.color)} hơi lạc tông. Giày màu trung tính (trắng, đen, be) sẽ an toàn hơn.`); }
    else if (!sc.neutral && accents.includes(o.shoes.color)) why.push({ k: 'color', t: `Giày lặp lại màu ${cname(o.shoes.color)} của bộ đồ, tạo sự liên kết từ trên xuống dưới.` });
  }
  score += clamp(colorScore) * 35;

  // ---- 2. ĐỘ TRANG TRỌNG HỢP DỊP (25đ) ----
  const core = ps.filter(p => p.category !== 'acc');
  const fs = core.map(fOf);
  const avg = fs.reduce((a, b) => a + b, 0) / fs.length;
  const dist = avg < occ.fmin ? occ.fmin - avg : avg > occ.fmax ? avg - occ.fmax : 0;
  let fScore = Math.max(0, 1 - dist / 1.5);
  const coreClothes = ps.filter(p => ['top', 'bottom', 'dress', 'shoes'].includes(p.category)).map(fOf);
  const spread = Math.max(...coreClothes) - Math.min(...coreClothes);
  if (spread >= 3) { fScore -= 0.35; tips.push('Các món chênh nhau nhiều về độ trang trọng (ví dụ giày quá điệu với áo quá thể thao), dễ trông lệch.'); }
  if (dist === 0) why.push({ k: 'occ', t: `Độ "chỉn chu" của bộ đồ vừa đúng cho dịp ${occ.name.toLowerCase()}: không quá xuề xoà mà cũng không quá cầu kỳ.` });
  else if (avg < occ.fmin) tips.push(`Bộ này hơi thoải mái so với dịp ${occ.name.toLowerCase()}. Thêm blazer, giày búp bê hoặc túi xách sẽ lịch sự hơn.`);
  else tips.push(`Bộ này hơi trang trọng so với dịp ${occ.name.toLowerCase()}. Đổi sang sneaker hoặc túi tote cho thoải mái hơn.`);
  if (o.outer?.subtype === 'blazer' && o.bottom?.subtype === 'jeans') why.push({ k: 'occ', t: 'Blazer đi với jeans là công thức "smart casual" kinh điển: vừa lịch sự vừa trẻ trung.' });
  if (o.dress && o.shoes?.subtype === 'sneaker') why.push({ k: 'occ', t: 'Đầm + sneaker là kiểu "mix điệu và khoẻ": giữ nét nữ tính nhưng đi lại cả ngày vẫn thoải mái.' });
  if (o.top && ['crop', 'babytee'].includes(o.top.subtype) && o.bottom && ['wide', 'jeans', 'midiskirt', 'pleated', 'miniskirt', 'slacks'].includes(o.bottom.subtype)) why.push({ k: 'shape', t: 'Áo ngắn đi với quần/váy cạp cao giúp lộ eo, chia tỉ lệ cơ thể "chân dài hơn thân".' });
  if (o.top && ['shirt', 'blouse'].includes(o.top.subtype) && o.bottom) tips.push('Mẹo: sơvin (nhét vạt áo trước vào cạp) để eo gọn và chân trông dài hơn.');
  if (o.top && o.top.subtype === 'tank' && ctx.occasion === 'hoc') { fScore -= 0.3; tips.push('Áo hai dây đi học có thể chưa phù hợp, nên khoác thêm cardigan hoặc sơ mi mỏng.'); }
  score += clamp(fScore) * 25;

  // ---- 3. THỜI TIẾT (20đ) ----
  let wScore = 1;
  const warmMain = (o.top ? wOf(o.top) : o.dress ? wOf(o.dress) : 1);
  const lvl = cl.level;
  if (lvl === 'hot') {
    if (warmMain >= 3) wScore -= 0.6;
    if (o.outer) wScore -= wOf(o.outer) >= 3 ? 0.8 : 0.35;
    if (o.shoes?.subtype === 'boots') wScore -= 0.4;
    if (o.bottom && ['shorts', 'miniskirt', 'pleated'].includes(o.bottom.subtype) || o.dress) why.push({ k: 'weather', t: `Trời ${cl.temp}°C khá nóng, ${o.dress ? 'đầm' : sname(o.bottom)} thoáng mát, đỡ bí.` });
    else why.push({ k: 'weather', t: `Trời ${cl.temp}°C nóng: bộ này mỏng nhẹ, không khoác thêm để đỡ nóng.` });
  } else if (lvl === 'warm') {
    if (warmMain >= 3) wScore -= 0.4;
    if (o.outer && wOf(o.outer) >= 3) wScore -= 0.6;
    if (o.outer && wOf(o.outer) <= 2) why.push({ k: 'weather', t: `Trời ${cl.temp}°C dễ chịu, ${sname(o.outer)} mỏng vừa để vào lớp/phòng máy lạnh hoặc lúc chiều tối.` });
  } else if (lvl === 'cool') {
    if (!o.outer && warmMain < 2) { wScore -= 0.6; tips.push(`Trời ${cl.temp}°C se lạnh, nên khoác thêm 1 lớp.`); }
    else why.push({ k: 'weather', t: `Trời ${cl.temp}°C se lạnh: ${o.outer ? `có ${sname(o.outer)} làm lớp ngoài, nóng lên thì cởi ra được` : 'áo đủ ấm cho ngày mát'}.` });
    if (o.bottom?.subtype === 'shorts') wScore -= 0.3;
  } else if (lvl === 'cold') {
    const outerW = o.outer ? wOf(o.outer) : 0;
    if (outerW < 3 && warmMain < 3) { wScore -= outerW ? 0.4 : 0.8; tips.push(`Trời ${cl.temp}°C lạnh, cần áo khoác dày (măng tô, phao) hoặc áo len bên trong.`); }
    else why.push({ k: 'weather', t: `Trời ${cl.temp}°C lạnh: mặc nhiều lớp (layering) giúp ấm mà vẫn có dáng.` });
    if (o.bottom && ['shorts', 'miniskirt', 'pleated'].includes(o.bottom.subtype) && !pieces(o).some(p => p.subtype === 'tights')) { wScore -= 0.3; tips.push('Váy/quần ngắn ngày lạnh nên mặc thêm quần tất.'); }
    if (o.dress) { wScore -= 0.2; tips.push('Mặc đầm ngày lạnh nhớ thêm quần tất và boots.'); }
    if (o.shoes?.subtype === 'boots' && !pieces(o).some(isSweatBottom)) why.push({ k: 'weather', t: 'Boots giữ ấm chân và hợp với đồ mùa lạnh.' });
    if (o.shoes?.subtype === 'sandal') wScore -= 0.4;
  }
  if (cl.rain >= 50) {
    if (o.shoes && (o.shoes.color === 'white' || ['sandal', 'flats'].includes(o.shoes.subtype))) { wScore -= 0.2; tips.push(`Khả năng mưa ${cl.rain}%: giày trắng/vải dễ bẩn, ưu tiên giày tối màu. Nhớ mang ô.`); }
    else tips.push(`Khả năng mưa ${cl.rain}%, nhớ mang ô hoặc áo mưa.`);
    if (o.bottom?.subtype === 'wide' || o.dress?.subtype === 'maxi') tips.push('Trời mưa, quần ống rộng/đầm dài dễ ướt gấu.');
  }
  if (cl.uv >= 8 && lvl !== 'cold') tips.push(`UV cao (${Math.round(cl.uv)}): nhớ bôi kem chống nắng, mang mũ hoặc kính.`);
  score += clamp(wScore) * 20;

  // ---- 4. PHONG CÁCH (12đ) ----
  const goal = prof.styles || [];
  const itemStyles = main.flatMap(p => p.styles || []);
  const hitGoal = [...new Set(itemStyles.filter(s => goal.includes(s)))];
  const hitOcc = [...new Set(itemStyles.filter(s => occ.styles.includes(s)))];
  let sScore = 0.45 + Math.min(0.35, hitGoal.length * 0.18) + Math.min(0.2, hitOcc.length * 0.1);
  // Gu trẻ trung: thưởng món đang hợp xu hướng, bớt món "đứng tuổi" khi đi học, đi chơi, hẹn hò
  const YOUNG = { crop: 0.12, babytee: 0.12, pleated: 0.1, miniskirt: 0.1, sneaker: 0.12, hoodie: 0.1, zipup: 0.1, denimjk: 0.08, boots: 0.08, tote: 0.08, crossbody: 0.08, cap: 0.08, jogger: 0.06, shorts: 0.06, cardigan: 0.04, knit: 0.04 };
  const OLD = { slacks: -0.22, midiskirt: -0.18, loafer: -0.15, handbag: -0.15, clutch: -0.1, blazer: -0.08, coat: -0.12, wide: -0.08, flats: -0.06, officedress: -0.12, party: -0.08, belt: -0.05 };
  const casualDay = !['lam', 'tiec'].includes(ctx.occasion);
  const youngBoost = ps.reduce((a, p) => a + (YOUNG[p.subtype] || 0), 0);
  const oldPen = casualDay ? ps.reduce((a, p) => a + (OLD[p.subtype] || 0), 0) : 0;
  const vintagePen = casualDay && ps.some(p => (p.styles || []).includes('vintage')) ? -0.05 : 0;
  sScore += Math.min(0.3, youngBoost) + Math.max(-0.4, oldPen) + vintagePen;
  if (casualDay && youngBoost >= 0.2) why.push({ k: 'style', t: 'Bộ này trẻ trung, đúng xu hướng: áo croptop, sneaker hay túi tote tạo cảm giác năng động.' });
  if (hitGoal.length) why.push({ k: 'style', t: `Đúng gu "${hitGoal.map(styleName).join(', ')}" mà bạn muốn hướng tới.` });
  score += clamp(sScore) * 12;

  // ---- 5. DÁNG NGƯỜI, TÔNG DA (8đ) ----
  let bScore = 0.5;
  const b = o.bottom, t = o.top;
  const isDark = c => ['black', 'navy', 'brown', 'wine', 'denim', 'olive', 'grey'].includes(c);
  const isLight = c => !isDark(c);
  switch (prof.bodyShape) {
    case 'pear':
      if (t && b && isLight(t.color) && isDark(b.color)) { bScore += 0.4; why.push({ k: 'shape', t: 'Dáng quả lê: áo sáng màu ở trên, quần/váy tối màu ở dưới giúp kéo ánh nhìn lên phần vai, hông trông gọn hơn.' }); }
      if (b && ['midiskirt', 'pleated', 'wide'].includes(b.subtype)) { bScore += 0.3; why.push({ k: 'shape', t: `${cap(sname(b))} xoè nhẹ/ống rộng che hông và đùi rất khéo cho dáng quả lê.` }); }
      if (b?.subtype === 'shorts') bScore -= 0.2;
      break;
    case 'apple':
      if (o.outer && ['cardigan', 'blazer', 'coat'].includes(o.outer.subtype)) { bScore += 0.4; why.push({ k: 'shape', t: 'Dáng quả táo: áo khoác mở tạo đường dọc thẳng, giúp phần bụng trông thon hơn.' }); }
      if (o.dress) { bScore += 0.2; why.push({ k: 'shape', t: 'Đầm suông che vòng eo tự nhiên, rất hợp dáng quả táo.' }); }
      if (t && ['crop', 'tank'].includes(t.subtype)) { bScore -= 0.3; tips.push('Dáng quả táo nên hạn chế croptop, thay bằng áo dài qua cạp.'); }
      break;
    case 'hourglass':
      if (o.dress || (t && ['crop', 'babytee', 'shirt', 'blouse'].includes(t.subtype))) { bScore += 0.4; why.push({ k: 'shape', t: 'Dáng đồng hồ cát: bộ này tôn vòng eo, điểm mạnh nhất của dáng người bạn.' }); }
      break;
    case 'rectangle':
      if (o.acc?.subtype === 'belt' || (t && ['crop', 'babytee', 'blouse'].includes(t.subtype))) { bScore += 0.4; why.push({ k: 'shape', t: 'Dáng chữ nhật: áo ngắn/áo kiểu (hoặc thắt lưng) giúp tạo cảm giác có eo.' }); }
      if (b && ['pleated', 'miniskirt', 'midiskirt'].includes(b.subtype)) { bScore += 0.2; why.push({ k: 'shape', t: 'Chân váy xoè tạo đường cong ở hông, làm dáng mềm mại hơn.' }); }
      break;
    case 'invtriangle':
      if (b && ['wide', 'pleated', 'midiskirt'].includes(b.subtype)) { bScore += 0.4; why.push({ k: 'shape', t: 'Dáng tam giác ngược: phần dưới có độ phồng (ống rộng, váy xoè) cân lại bờ vai rộng.' }); }
      if (t && isDark(t.color) && b && isLight(b.color)) { bScore += 0.2; why.push({ k: 'shape', t: 'Áo tối màu làm vai trông gọn, quần/váy sáng màu làm phần dưới nổi hơn.' }); }
      break;
  }
  if (prof.height && prof.height < 158) {
    if (b && ['crop', 'babytee'].includes(t?.subtype)) bScore += 0.1;
    if (o.shoes && ['heels', 'boots'].includes(o.shoes.subtype)) why.push({ k: 'shape', t: 'Giày có đế/gót giúp tăng chiều cao cho dáng nhỏ nhắn.' });
    if (o.dress?.subtype === 'maxi' || o.bottom?.subtype === 'midiskirt') tips.push('Người nhỏ nhắn mặc đồ dài nên chọn giày có đế hoặc sơvin cao để không bị "nuốt" dáng.');
  }
  const face = o.top || o.dress;
  if (face && prof.undertone && prof.undertone !== 'neutral') {
    const ct = colorById(face.color);
    if (!ct.neutral && ct.temp === prof.undertone) { bScore += 0.2; why.push({ k: 'shape', t: `Màu ${cname(face.color)} ở gần mặt hợp với da tông ${prof.undertone === 'warm' ? 'ấm' : 'lạnh'}, giúp da trông sáng và tươi hơn.` }); }
    else if (!ct.neutral && !ct.pattern && ct.temp !== 'neutral' && ct.temp !== prof.undertone) { bScore -= 0.1; }
  }
  score += clamp(bScore) * 8;

  // ---- 6. ĂN KHỚP CHẤT LIỆU / PHONG CÁCH (trừ thẳng) ----
  const clashes = styleClashes(o);
  for (const c of clashes) { score -= c.pen; tips.unshift('❌ ' + c.t); }
  for (const f of koreanFormulas(o, cl.temp ?? 20, ctx.occasion)) {
    score += f.bonus;
    if (f.bonus > 0) why.unshift({ k: 'style', t: '🇰🇷 ' + f.t }); else tips.unshift('❌ ' + f.t);
  }
  // Lớp áo theo nhiệt độ [N10]
  const need = layerNeed(cl.temp ?? 20);
  if (need.w) {
    const ow = o.outer ? wOf(o.outer) : 0, tw = o.top ? wOf(o.top) : o.dress ? wOf(o.dress) : 1;
    if (ow < need.w && !(need.w === 2 && tw >= 3)) { score -= ow ? 8 : 15; tips.unshift('🧥 ' + need.t); }
  }
  if ((cl.temp ?? 20) >= 12 && o.outer && (o.outer.subtype === 'puffer' || /phao/.test(lname(o.outer)))) { score -= 8; tips.push(`Trời ${cl.temp}°C mặc áo phao sẽ nóng, áo khoác mỏng hơn là vừa.`); }
  // điểm tối đa thực tế: bộ không có lỗi gì mới vượt 90
  if (clashes.length) score = Math.min(score, 55);

  // ---- Đa dạng: hạn chế mặc lại đồ vừa mặc ----
  if (ctx.used) {
    let pen = 0;
    for (const p of ps) {
      const u = ctx.used[p.id] || 0;
      if (!u) continue;
      pen += (['top', 'dress'].includes(p.category) ? 30 : p.category === 'bottom' ? 7 : p.category === 'outer' ? 3 : 1.5) * u;
    }
    score -= pen;
  }
  if (ctx.recent && ctx.recent.has(outfitKey(o))) score -= 15;

  // Nén thang điểm: trên 60 tăng chậm lại, 90+ chỉ dành cho bộ thật sự chuẩn
  if (score > 60) score = 60 + (score - 60) * 0.7;
  tips.sort((x, y) => (y.includes('Bạn đã đặt') ? 1 : 0) - (x.includes('Bạn đã đặt') ? 1 : 0));
  return { score: Math.round(Math.max(0, Math.min(98, score))), why: dedupe(why), tips: [...new Set(tips)].slice(0, 4), clashes };
}

const clamp = x => Math.max(0, Math.min(1, x));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function dedupe(arr) {
  const seen = new Set();
  return arr.filter(x => (seen.has(x.t) ? false : seen.add(x.t)));
}

// ===== Tạo danh sách gợi ý bộ đồ =====
export function generate(items, ctx, limit = 6) {
  const by = c => items.filter(i => i.category === c && isAvailable(i));
  const tops = by('top'), bottoms = by('bottom'), dresses = by('dress');
  let outers = by('outer'), shoes = by('shoes'), bags = by('bag');
  const accs = by('acc').filter(a => ['tights', 'scarf'].includes(a.subtype));
  const anchor = ctx.anchorId ? items.find(i => i.id === ctx.anchorId) : null;

  const bases = [];
  if (anchor && anchor.category === 'top') bottoms.forEach(b => bases.push({ top: anchor, bottom: b }));
  else if (anchor && anchor.category === 'bottom') tops.forEach(t => bases.push({ top: t, bottom: anchor }));
  else if (anchor && anchor.category === 'dress') bases.push({ dress: anchor });
  else {
    for (const t of tops) for (const b of bottoms) bases.push({ top: t, bottom: b });
    for (const d of dresses) bases.push({ dress: d });
  }
  if (anchor?.category === 'outer') outers = [anchor];
  if (anchor?.category === 'shoes') shoes = [anchor];
  if (anchor?.category === 'bag') bags = [anchor];

  const lvl = ctx.climate?.level || 'warm';
  const results = [];
  for (const base of bases.slice(0, 1500)) {
    let o = { ...base };
    if (anchor?.category === 'acc') o.acc = anchor;
    o = bestAdd(o, 'shoes', shoes, ctx, false);
    const forceOuter = anchor?.category === 'outer' || lvl === 'cold';
    o = bestAdd(o, 'outer', outers, ctx, !forceOuter);
    o = bestAdd(o, 'bag', bags, ctx, true);
    if (!o.acc) o = bestAdd(o, 'acc', accs, ctx, true); // quần tất, khăn khi trời lạnh
    if (isBanned(o)) continue;
    const ev = evaluate(o, ctx);
    results.push({ ...o, ...ev, key: outfitKey(o) });
  }
  results.sort((a, b) => b.score - a.score);
  // đa dạng: không lặp áo/đầm trong danh sách đầu
  const out = [], seenMain = new Map(), seenBot = new Map();
  const anchorBot = anchor?.category === 'bottom';
  for (const r of results) {
    const k = (r.top || r.dress).id + (anchor && ['top', 'dress'].includes(anchor.category) ? (r.bottom?.id || '') : '');
    const c = seenMain.get(k) || 0;
    if (c >= 1 && out.length < limit) continue;
    const bk = r.bottom?.id || r.dress?.id; // không để 1 quần/váy chiếm hết danh sách
    if (!anchorBot && (seenBot.get(bk) || 0) >= 2) continue;
    if (!anchorBot && isSweatBottom(r.bottom) && out.filter(x => isSweatBottom(x.bottom)).length >= 3) continue; // tối đa 3 bộ quần nỉ
    seenMain.set(k, c + 1); seenBot.set(bk, (seenBot.get(bk) || 0) + 1);
    out.push(r);
    if (out.length >= limit) break;
  }
  if (out.length < limit) for (const r of results) { if (!out.includes(r)) out.push(r); if (out.length >= limit) break; }
  return out;
}

function bestAdd(o, slot, options, ctx, allowNone) {
  if (!options.length) return o;
  let best = allowNone ? o : null, bestS = allowNone ? evaluate(o, { ...ctx, used: null, recent: null }).score : -1;
  for (const opt of options) {
    const t = { ...o, [slot]: opt };
    const s = evaluate(t, { ...ctx, used: ctx.used, recent: null }).score + (slot === 'bag' ? 0.5 : 0);
    if (s > bestS) { bestS = s; best = t; }
  }
  return best || o;
}

// ===== Lịch tuần không trùng =====
export function planWeek(items, days, profile) {
  const used = {};
  const recent = new Set();
  return days.map(d => {
    const ctx = { occasion: d.occasion, climate: d.climate, profile, used, recent };
    const [best] = generate(items, ctx, 1);
    if (best) {
      pieces(best).forEach(p => { used[p.id] = (used[p.id] || 0) + 1; });
      recent.add(best.key);
    }
    return { ...d, outfit: best ? slim(best) : null };
  });
}

// lưu gọn: chỉ id
export const slim = o => ({ ids: Object.fromEntries(['top', 'bottom', 'dress', 'outer', 'shoes', 'bag', 'acc'].filter(k => o[k]).map(k => [k, o[k].id])), ...(o.extra?.length ? { extra: o.extra.map(x => x.id) } : {}) });
export function hydrate(s, items) {
  if (!s) return null;
  const o = {};
  for (const [k, id] of Object.entries(s.ids || {})) { const it = items.find(i => i.id === id); if (it) o[k] = it; }
  if (s.extra?.length) { const ex = s.extra.map(id => items.find(i => i.id === id)).filter(Boolean); if (ex.length) o.extra = ex; }
  if (!o.top && !o.dress) return null;
  return o;
}

// ===== Gợi ý đồ nên mua thêm =====
export function shoppingSuggestions(items, { profile = {}, anchor = null, forecastLevels = [] } = {}) {
  const out = [];
  const has = (cat, pred = () => true) => items.some(i => i.category === cat && pred(i));
  const add = (title, reason, priority = 2) => out.push({ title, reason, priority, link: shopLink(title) });

  // 1. Món đồ cơ bản ai cũng nên có (capsule wardrobe)
  if (!has('top', i => ['white', 'cream'].includes(i.color) && ['tshirt', 'shirt', 'babytee'].includes(i.subtype)))
    add('Áo thun hoặc sơ mi trắng trơn', 'Món "quốc dân" phối được với gần như mọi quần váy, là nền cho mọi phong cách.', 1);
  if (!has('bottom', i => i.subtype === 'jeans'))
    add('Quần jeans ống suông xanh hoặc đen', 'Quần jeans đi được với mọi áo, đi học đi chơi đều ổn.', 1);
  if (!has('shoes', i => i.subtype === 'sneaker' && ['white', 'cream', 'black', 'beige'].includes(i.color)))
    add('Giày sneaker trắng', 'Đôi giày đa năng nhất: đi với đầm, váy, quần đều hợp.', 1);
  if (!has('outer'))
    add('Cardigan hoặc áo khoác mỏng màu trung tính', 'Ngày mát, phòng máy lạnh hoặc buổi tối đều cần 1 lớp khoác.', 1);
  if (!has('bag'))
    add('Túi tote vải hoặc túi đeo chéo màu trung tính', 'Hoàn thiện bộ đồ và đựng đồ đi học.', 2);
  const tops = items.filter(i => i.category === 'top').length, bots = items.filter(i => i.category === 'bottom').length;
  if (tops >= 4 && bots <= 1) add('Thêm 1 chân váy hoặc quần màu trung tính (be, đen)', `Bạn có ${tops} áo nhưng chỉ ${bots} quần/váy, thêm 1 món dưới sẽ tạo ra thêm ${tops} bộ mới.`, 1);
  if (bots >= 3 && tops <= 2) add('Thêm 2 áo basic (trắng, đen hoặc kẻ sọc)', `Bạn có ${bots} quần/váy nhưng ít áo, mỗi áo mới tạo thêm ${bots} bộ.`, 1);

  // 2. Theo dịp hay đi
  const occs = profile.occasions?.length ? profile.occasions : ['hoc', 'choi'];
  if (occs.includes('lam')) {
    if (!has('top', i => ['shirt', 'blouse'].includes(i.subtype))) add('Áo sơ mi hoặc áo kiểu (blouse)', 'Đi làm cần ít nhất 2-3 áo lịch sự.', 1);
    if (!has('bottom', i => ['slacks', 'midiskirt', 'wide'].includes(i.subtype))) add('Quần tây hoặc chân váy midi', 'Món dưới lịch sự cho môi trường công sở.', 1);
    if (!has('outer', i => i.subtype === 'blazer')) add('Áo blazer màu be, đen hoặc xám', 'Khoác blazer lên bất kỳ bộ nào cũng thành đồ đi làm ngay.', 2);
  }
  if (occs.includes('hen') || occs.includes('tiec')) {
    if (!has('dress')) add('Đầm liền màu trơn (đen, be hoặc màu hợp tông da)', 'Một chiếc đầm là "cứu cánh" cho hẹn hò, tiệc tùng.', 2);
    if (!has('shoes', i => ['heels', 'flats'].includes(i.subtype))) add('Giày búp bê hoặc giày cao gót thấp', 'Giày điệu một chút cho các dịp cần chỉn chu.', 2);
  }

  // 3. Thời tiết sắp tới
  if (forecastLevels.includes('cold') && !has('outer', i => wOf(i) >= 3)) add('Áo khoác dày (măng tô, áo phao)', 'Dự báo mấy hôm tới có ngày lạnh mà tủ đồ chưa có áo khoác ấm.', 1);
  if ((forecastLevels.includes('cold') || forecastLevels.includes('cool')) && !has('top', i => wOf(i) >= 3)) add('Áo len mỏng màu trung tính', 'Ngày se lạnh mặc 1 áo len là đủ ấm và vẫn xinh.', 2);

  // 4. Món "phải mặc" đang khó phối
  if (anchor) {
    const need = anchor.category === 'top' ? 'bottom' : anchor.category === 'bottom' ? 'top' : null;
    if (need) {
      const pool = items.filter(i => i.category === need);
      const good = pool.filter(i => colorPair(anchor.color, i.color).s >= 0.8);
      if (good.length < 2) {
        const cands = COLORS.filter(c => !c.pattern)
          .map(c => ({ c, s: colorPair(anchor.color, c.id).s + (profile.undertone && c.temp === profile.undertone ? 0.05 : 0) }))
          .filter(x => !pool.some(p => p.color === x.c.id))
          .sort((a, b) => b.s - a.s).slice(0, 2).map(x => x.c.name.toLowerCase());
        const kind = need === 'bottom'
          ? (fOf(anchor) >= 3 ? 'quần tây hoặc chân váy midi' : 'quần jeans hoặc chân váy')
          : (fOf(anchor) >= 3 ? 'áo sơ mi hoặc áo kiểu' : 'áo thun hoặc áo baby tee');
        add(`${cap(kind)} màu ${cands.join(' hoặc ')}`, `Để phối với "${label(anchor)}": tủ đồ đang thiếu ${need === 'bottom' ? 'quần/váy' : 'áo'} hợp màu. Màu ${cands.join(', ')} đi với ${cname(anchor.color)} rất hài hoà.`, 0);
      }
    }
    if (!has('shoes')) add('Một đôi giày hợp với món bạn muốn mặc', 'Tủ đồ chưa có giày nào.', 0);
  }
  return out.sort((a, b) => a.priority - b.priority).slice(0, 8);
}

const shopLink = q => `https://shopee.vn/search?keyword=${encodeURIComponent(q.replace(/hoặc.*$/i, '').trim())}`;
export { label as itemLabel };

// ===== GỢI Ý NÊN MUA THÊM (tính thật: thêm món này vào tủ thì phối thêm được bao nhiêu bộ đẹp) =====
// Danh sách món cơ bản giới trẻ Hàn hay có (Musinsa, 29CM, Vogue Korea). ko = từ khoá tìm trên Musinsa.
export const BUY_CATALOG = [
  { name: 'Quần jeans ống suông xanh nhạt', category: 'bottom', subtype: 'jeans', color: 'skyblue', len: 'ankle', styles: ['basic', 'street'], ko: '와이드 데님 팬츠 연청', desc: 'Xanh nhạt (연청), ống suông dài chấm mắt cá, cạp cao.' },
  { name: 'Quần jeans ống rộng xanh đậm', category: 'bottom', subtype: 'jeans', color: 'denim', len: 'ankle', styles: ['basic', 'street'], ko: '와이드 데님 팬츠 진청', desc: 'Xanh đậm (진청), ống rộng, chất dày đứng form.' },
  { name: 'Quần ống rộng màu be', category: 'bottom', subtype: 'wide', color: 'beige', len: 'ankle', styles: ['basic', 'minimal'], ko: '와이드 슬랙스 베이지', desc: 'Vải tuyết mưa hoặc vải len mỏng, cạp chun sau cho thoải mái.' },
  { name: 'Chân váy dài xếp ly màu kem', category: 'bottom', subtype: 'midiskirt', color: 'cream', len: 'midi', styles: ['feminine', 'minimal'], ko: '롱 플리츠 스커트 아이보리', desc: 'Dài qua bắp chân, xếp ly nhỏ, đi với áo len và sneaker.' },
  { name: 'Chân váy jean dáng chữ A', category: 'bottom', subtype: 'miniskirt', color: 'denim', len: 'mini', styles: ['street', 'basic'], ko: '데님 미니 스커트', desc: 'Xanh vừa, dài trên gối, đi với quần tất và boots.' },
  { name: 'Đầm len dáng dài màu xám', category: 'dress', subtype: 'casualdress', color: 'grey', len: 'midi', warmth: 3, styles: ['minimal', 'feminine'], ko: '니트 롱 원피스 그레이', desc: 'Len gân dáng suông dài, mặc một mình hoặc khoác măng tô.' },
  { name: 'Áo khoác jean xanh', category: 'outer', subtype: 'denimjk', color: 'denim', len: 'waist', styles: ['street', 'basic'], ko: '데님 자켓', desc: 'Xanh vừa, dáng ngắn ngang hông, khoác ngoài áo len hoặc hoodie.' },
  { name: 'Áo phao ngắn màu kem', category: 'outer', subtype: 'puffer', color: 'cream', len: 'waist', styles: ['street', 'basic'], ko: '숏패딩 아이보리', desc: 'Dáng ngắn (숏패딩) ngang hông, đi được cả váy lẫn quần nỉ.' },
  { name: 'Áo hoodie xám', category: 'top', subtype: 'hoodie', color: 'grey', len: 'hip', styles: ['street', 'basic'], ko: '후드티 그레이', desc: 'Xám tro, form rộng vừa, mặc trong áo khoác jean hoặc áo phao.' },
  { name: 'Áo len cổ lọ đen', category: 'top', subtype: 'knit', color: 'black', len: 'waist', styles: ['minimal', 'basic'], ko: '터틀넥 니트 블랙', desc: 'Len mỏng ôm vừa, mặc trong măng tô, blazer, cardigan.' },
  { name: 'Áo sơ mi kẻ sọc xanh', category: 'top', subtype: 'shirt', color: 'skyblue', len: 'hip', styles: ['basic', 'minimal'], ko: '스트라이프 셔츠', desc: 'Sọc xanh trắng, form rộng, mặc trong áo len hoặc để ngoài quần.' },
  { name: 'Áo thun dài tay trắng', category: 'top', subtype: 'tshirt', color: 'white', len: 'waist', styles: ['basic'], ko: '긴팔 티셔츠 화이트', desc: 'Cotton dày, mặc lót trong áo len, cardigan, hoodie zip.' },
  { name: 'Boots cổ ngắn màu nâu', category: 'shoes', subtype: 'boots', color: 'brown', len: 'ankle', styles: ['minimal', 'feminine'], ko: '앵클부츠 브라운', desc: 'Cổ ngắn ngang mắt cá, đế thấp. Khác boots đen cao bắp chân: đi được với quần dài.' },
  { name: 'Giày Mary Jane đen', category: 'shoes', subtype: 'flats', color: 'black', len: 'low', styles: ['feminine'], ko: '메리제인 블랙', desc: 'Da đen mũi tròn có quai, đi với váy và tất trắng hoặc quần tất.' },
  { name: 'Túi đeo chéo nhỏ màu đen', category: 'bag', subtype: 'crossbody', color: 'black', styles: ['basic', 'street'], ko: '크로스백 블랙', desc: 'Túi nhỏ đeo chéo, đủ điện thoại và ví, để đi chơi.' },
  { name: 'Quần tất đen lót lông', category: 'acc', subtype: 'tights', color: 'black', styles: ['basic'], ko: '기모 스타킹 블랙', desc: 'Lót lông mỏng, để mặc váy ngắn những ngày dưới 10°C.' },
  { name: 'Khăn len màu kem', category: 'acc', subtype: 'scarf', color: 'cream', styles: ['basic', 'minimal'], ko: '머플러 아이보리', desc: 'Len mềm dài, quấn hở cổ, sáng mặt hơn khăn xám.' },
];
const sameKind = (a, b) => a.category === b.category && a.subtype === b.subtype && a.color === b.color;
export const GOOD_SCORE = 80;
const goodOf = list => list.filter(o => o.score >= GOOD_SCORE && !styleClashes(o).some(c => c.pen >= 25));

// ctxs: [{ occasion, climate, label }]. Trả về [{ ...món, gain, byCtx, examples, reason }] xếp theo số bộ mới.
export function buyAdvice(items, { profile = {}, ctxs = [], limit = 6 } = {}) {
  const pool = items.filter(i => !['stored', 'fix'].includes(i.condition)).map(i => ({ ...i, laundry: 'clean' }));
  const run = (list, ctx) => goodOf(generate(list, { ...ctx, profile }, 9999));
  const baseLists = ctxs.map(ctx => run(pool, ctx));
  const base = baseLists.map(l => new Set(l.map(o => o.key)));
  // món đang khó phối: áo/quần/váy/đầm gần như không có bộ đẹp nào
  const uses = {}; baseLists.flat().forEach(o => pieces(o).forEach(p => { uses[p.id] = (uses[p.id] || 0) + 1; }));
  const hard = pool.filter(i => ['top', 'bottom', 'dress'].includes(i.category) && (uses[i.id] || 0) <= 1);
  const hardIds = new Set(hard.map(i => i.id));
  const out = [];
  for (const c of BUY_CATALOG) {
    if (pool.some(i => sameKind(i, c))) continue;
    const cand = { ...c, id: '__buy_' + c.subtype + '_' + c.color, laundry: 'clean' };
    const all = [...pool, cand];
    let gain = 0; const byCtx = [], examples = [], saved = new Set();
    ctxs.forEach((ctx, k) => {
      const good = run(all, ctx).filter(o => pieces(o).some(p => p.id === cand.id) && !base[k].has(o.key));
      byCtx.push({ label: ctx.label, n: good.length });
      gain += good.length;
      good.forEach(o => pieces(o).forEach(p => { if (hardIds.has(p.id)) saved.add(p.id); }));
      for (const o of good.slice(0, 2)) examples.push(pieces(o).filter(p => p.id !== cand.id && MAIN.concat('shoes').includes(p.category)).map(label).join(' + '));
    });
    const savedNames = pool.filter(i => saved.has(i.id)).map(label);
    if (gain) out.push({ ...c, gain, byCtx, saved: savedNames, rank: gain + savedNames.length * 6, examples: [...new Set(examples)].slice(0, 3), link: `https://www.musinsa.com/search/goods?keyword=${encodeURIComponent(c.ko)}` });
  }
  out.sort((a, b) => b.rank - a.rank);
  const pick = [], perCat = {};   // tối đa 2 món mỗi loại để gợi ý đa dạng
  for (const x of out) { if ((perCat[x.category] || 0) >= 2) continue; perCat[x.category] = (perCat[x.category] || 0) + 1; pick.push(x); if (pick.length >= limit) break; }
  return { before: base.map(s => s.size), hard: hard.map(label), list: pick };
}
