// TUỲ CHỌN: nhận diện đồ bằng Google Gemini (key miễn phí ở aistudio.google.com). App vẫn chạy đầy đủ khi không có key.
import { callGemini, textOf } from './gemini.js';
import { SUBTYPES, COLORS, STYLES, CATEGORIES as CATS, subtypeOf as stOf, colorById as colOf, styleName as stName, lengthOf } from './data.js';

export async function aiTag(dataUrl, key, model = 'auto') {
  const [meta, b64] = dataUrl.split(',');
  const mime = meta.match(/data:(.*?);/)?.[1] || 'image/png';
  const opts = Object.entries(SUBTYPES).map(([c, l]) => `${c}: ${l.map(s => s.id).join(', ')}`).join('\n');
  const prompt = `Bạn là stylist. Nhìn ảnh món đồ và trả về JSON (chỉ JSON):
{"category": một trong [top,bottom,dress,outer,shoes,bag,acc],
 "subtype": id phù hợp theo danh sách:\n${opts}
 "color": một trong [${COLORS.map(c => c.id).join(',')}],
 "styles": tối đa 3 id trong [${STYLES.map(s => s.id).join(',')}],
 "name": tên ngắn tiếng Việt, ví dụ "Áo sơ mi trắng cổ bèo"}`;
  const { json: j } = await callGemini(key, 'text', model, {
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
  });
  const text = textOf(j) || '{}';
  return JSON.parse(text.replace(/```json|```/g, ''));
}

// Lời khuyên mỗi ngày: nhận xét bộ đồ đã chọn theo thời tiết (văn bản thường, tiếng Việt)
export async function dailyAdvice(key, model, info) {
  const prompt = [
    'Bạn là stylist trẻ trung, nói tiếng Việt tự nhiên, thân thiện. Xưng "mình", gọi "bạn".',
    `Thời tiết hôm nay: ${info.weather}. Dịp đi: ${info.occasion}.`,
    `Bộ đồ đã chọn: ${info.outfit}.`,
    'Viết tối đa 3 câu ngắn: (1) bộ này có hợp thời tiết không, (2) 1 mẹo phối cho trẻ trung hơn (phụ kiện, cách xắn tay, màu giày…), (3) nếu cần thì nên khoác thêm hoặc bỏ món gì. Chỉ viết văn bản thường, không markdown, không gạch đầu dòng.',
  ].join('\n');
  const { json: j } = await callGemini(key, 'text', model, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 1000 } });
  const text = textOf(j).trim();
  if (!text) throw new Error('Gemini không trả lời');
  return text;
}

// ===== GEMINI CHỌN ĐỒ =====
// Chỉ gửi CHỮ (id, tên, loại, màu, kiểu) của từng món, KHÔNG gửi ảnh -> rất rẻ (vài đồng mỗi lần).
// Trả về [{ ids: [...], name, why: [...], tip }]. App tự kiểm tra id và ghép ảnh như cũ.

const STYLIST_EXAMPLES = `VÍ DỤ BỘ ĐẸP (chỉ để học cách phối, KHÔNG phải tủ đồ thật):
- Ngày lạnh nhẹ 10–15°C, tông kem/nâu ấm: trench coat be + cardigan len nâu mặc trong + áo cổ lọ trắng + quần suông kem + sneaker be + balo kem. Vì sao đẹp: cả bộ 1 tông ấm từ đậm tới nhạt, nhiều lớp mỏng chồng nhau vừa ấm vừa có chiều sâu, giày và túi lặp lại màu quần áo nên nhìn liền mạch.
- Ngày lạnh 3–9°C, tông xanh than/xám: măng tô dạ xanh than + áo len xanh tím buộc eo + chân váy xếp ly xám + quần tất lót lông + boots đen + balo xám. Vì sao đẹp: tông lạnh đồng bộ, áo dài phủ chân váy ngắn tạo dáng chữ A cân đối, quần tất và boots giữ ấm chân khi mặc váy.
- Ngày mát 16–21°C đi chơi: áo len cộc tay pastel + chân váy midi + giày búp bê + túi tote nhỏ, khoác cardigan mỏng. Vì sao đẹp: 1 màu nhấn nhẹ trên nền trung tính, phần dưới dài và thanh giúp dáng cao hơn.
CÁCH PHỐI CỦA GIỚI TRẺ HÀN (theo Vogue Korea, W Korea, Allure Korea, Musinsa):
- Quần nỉ / jogger / track pants: đi SNEAKER (hoặc boots lót lông kiểu UGG). Khoác áo phao, áo lông, áo da; thêm mũ len. Nếu khoác măng tô/blazer thì phải cùng tông màu với quần và vẫn đi sneaker.
- Chân váy (ngắn, xếp ly, midi) + áo len dày + boots cao: bộ ba mùa đông kinh điển. Váy ngắn ngày dưới 15°C phải có boots cao hoặc quần tất lót lông.
- Chân váy xếp ly ngắn + áo thun/áo len mỏng + sneaker: ngày mát.
- Jeans ống rộng + áo khoác ngắn (da, khoác jean, lông) + sneaker.
- Quần dài ống rộng KHÔNG đi boots cao bắp chân (gấu quần lửng lơ ở cổ boots); boots cao để dành cho váy.
- Phối cùng tông (tone-on-tone: kem-be-nâu, xám-đen, xanh than-xám) để trông sang.
- Lớp áo theo nhiệt độ ban ngày: ≤4°C áo phao/áo dày + khăn; 5–8°C măng tô dạ, áo lông hoặc phao + áo len; 9–11°C trench, áo khoác, áo len dày; 12–16°C cardigan, áo khoác mỏng, áo len.
THEO DỊP:
- ĐI HỌC: đơn giản, thoải mái, đi lại cả ngày. Ưu tiên quần dài (jeans, quần nỉ, quần ống rộng) + áo len/áo thun/hoodie + áo khoác ấm + sneaker + balo hoặc tote. Hạn chế đồ tweed, đồ set, váy + boots cao, cao gót, túi xách da.
- ĐI CHƠI, HẸN HÒ: mới dùng các kiểu phối điệu như chân váy + áo len dày + boots cao, đồ tweed, phối nhiều lớp.
GU RIÊNG CỦA NGƯỜI MẶC (quan trọng nhất, phải tuân theo): cột "KHÔNG phối với" và "gu" trong tủ đồ là do chính người mặc đặt. Tuyệt đối không ghép các cặp đó. Ưu tiên các cặp "thích phối với".
CẤM KỴ:
- Quần nỉ + boots da, giày búp bê, Mary Jane, loafer, cao gót. Quần nỉ + túi da lịch sự.
- Legging mặc thay quần ra đường.
- Áo nỉ/hoodie + quần tây, chân váy dài lịch sự, cao gót.
NGUYÊN TẮC: tối đa 3 nhóm màu trong 1 bộ; 1 món nổi bật, còn lại làm nền; giày/túi lặp lại 1 màu trong bộ; không mặc 2 món hoạ tiết cùng lúc; lạnh dưới 10°C phải có áo khoác dày (măng tô/phao/lông cừu) và giày kín (boots, giày lót lông, sneaker); mặc váy ngắn khi trời dưới 15°C thì thêm quần tất nếu tủ có; trời mưa tránh giày vải sáng màu và đồ da lộn nếu có lựa chọn khác; đi học ưu tiên balo hoặc tote; hẹn hò/dự tiệc nữ tính, thanh lịch hơn.`;

function itemLine(it) {
  const st = stOf(it), L = lengthOf(it);
  const extra = [
    L ? `dài: ${L.vi}` : '', it.sizeNote ? `kích thước: ${it.sizeNote}` : '', it.material ? `chất liệu: ${it.material}` : '',
    it.avoidWith?.length ? `KHÔNG phối với: ${it.avoidWith.join(', ')}` : '', it.loveWith?.length ? `thích phối với: ${it.loveWith.join(', ')}` : '',
    it.styleNote ? `gu: ${it.styleNote}` : '',
  ].filter(Boolean).join('; ');
  return [it.id, CATS[it.category]?.name || it.category, st.name, colOf(it.color).name,
    it.name || '', (it.styles || []).map(stName).join('/'),
    `ấm ${it.warmth ?? st.w}/3`, `trang trọng ${it.formality ?? st.f}/5`, extra].filter(Boolean).join(' | ');
}

export function buildPickPrompt({ items, weather, occasion, profile = {}, anchor, avoidIds = [], avoidOutfits = [], count = 3 }) {
  const p = profile;
  const me = [
    p.height ? `cao ${p.height}cm` : '',
    p.bodyShape ? `dáng người: ${p.bodyShape}` : '',
    p.undertone ? `tông da: ${p.undertone}` : '',
    p.styles?.length ? `thích phong cách: ${p.styles.map(stName).join(', ')}` : '',
  ].filter(Boolean).join('; ');
  return [
    'Bạn là stylist thời trang nữ phong cách Hàn Quốc, gu tinh tế, nói tiếng Việt tự nhiên, xưng "mình" gọi "bạn".',
    'Nhiệm vụ: chọn đồ CÓ TRONG TỦ bên dưới để phối thành những bộ thật đẹp, hợp thời tiết và dịp đi.',
    `Thời tiết: ${weather}.`,
    `Dịp đi: ${occasion}.`,
    me ? `Người mặc: ${me}.` : '',
    anchor ? `BẮT BUỘC mọi bộ phải có món id ${anchor.id} (${anchor.name || ''}).` : '',
    avoidIds.length ? `Hạn chế dùng lại các món vừa mặc 1–2 ngày trước: ${avoidIds.join(', ')}.` : '',
    avoidOutfits.length ? `Đừng lặp lại các bộ đã gợi ý: ${avoidOutfits.map(a => '[' + a.join(', ') + ']').join('; ')}.` : '',
    '',
    STYLIST_EXAMPLES,
    '',
    'TỦ ĐỒ (id | loại | kiểu | màu | tên | phong cách | độ ấm | độ trang trọng):',
    ...items.map(itemLine),
    '',
    `Hãy chọn ${count} bộ KHÁC NHAU (khác áo chính hoặc khác quần/váy). Mỗi bộ gồm: (áo + quần/chân váy) hoặc 1 đầm; thêm giày; thêm túi và áo khoác nếu hợp; có thể mặc nhiều lớp (ví dụ 2 áo khoác trench + cardigan) và thêm phụ kiện (khăn, quần tất, mũ). Chỉ dùng đúng id có trong tủ.`,
    'Trả về JSON đúng dạng: {"outfits":[{"ids":["id1","id2",...],"name":"tên bộ ngắn, dễ thương","why":["2–3 câu ngắn vì sao bộ này đẹp và hợp thời tiết"],"tip":"1 mẹo mặc (xắn tay, sơvin, buộc eo, đội mũ...)"}]}. Sắp xếp bộ đẹp nhất lên đầu.',
  ].filter(s => s !== null && s !== undefined).join('\n');
}

const PICK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    outfits: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          ids: { type: 'ARRAY', items: { type: 'STRING' } },
          name: { type: 'STRING' },
          why: { type: 'ARRAY', items: { type: 'STRING' } },
          tip: { type: 'STRING' },
        },
        required: ['ids', 'why'],
      },
    },
  },
  required: ['outfits'],
};

export function parsePick(text) {
  const clean = String(text || '').replace(/```json|```/g, '').trim();
  let j;
  try { j = JSON.parse(clean); } catch {
    const m = clean.match(/\{[\s\S]*\}/); if (!m) throw new Error('Gemini trả lời không đúng dạng');
    j = JSON.parse(m[0]);
  }
  const list = Array.isArray(j) ? j : j.outfits;
  if (!Array.isArray(list)) throw new Error('Gemini trả lời không đúng dạng');
  return list;
}

export async function geminiPick(key, model, info, fetchFn = fetch) {
  const prompt = buildPickPrompt(info);
  const { json: j } = await callGemini(key, 'text', model, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.8, maxOutputTokens: 4096,
      responseMimeType: 'application/json', responseSchema: PICK_SCHEMA,
      thinkingConfig: { thinkingBudget: 1024 },
    },
  }, { fetchFn });
  const text = textOf(j);
  if (!text) throw new Error('Gemini không trả lời');
  return parsePick(text);
}

// Gợi ý nên mua thêm: app đã tính sẵn món nào phối thêm được nhiều bộ, Gemini viết lời khuyên dễ hiểu
export async function shopAdvice(key, model, info) {
  const prompt = [
    'Bạn là stylist trẻ, rành thời trang giới trẻ Hàn Quốc và các app bán đồ giá phải chăng (Musinsa, 29CM, Zigzag, Ably). Nói tiếng Việt tự nhiên, xưng "mình", gọi "bạn".',
    `Người dùng là nữ sinh viên, đang sống ở ${info.city}. Thời tiết tuần tới: ${info.weather}. Hay đi: ${info.occasions}.`,
    `Tủ đồ hiện có (${info.count} món): ${info.summary}.`,
    `App đã tính thử: nếu mua thêm các món sau thì phối thêm được số bộ đẹp mới như sau: ${info.computed}.`,
    'Hãy viết 3 đến 5 gợi ý nên mua, ưu tiên món giúp phối thêm nhiều bộ, hợp thời tiết và hợp đi học. Mỗi gợi ý 1 dòng, dạng: "Tên món (màu, kiểu cụ thể): vì sao nên mua, phối với món nào đang có". Có thể gợi ý món ngoài danh sách app tính nếu thật sự thiếu. Cuối cùng 1 dòng: món nào KHÔNG cần mua thêm vì đã có đủ. Chỉ viết văn bản thường, không markdown, không dấu *.',
  ].join('\n');
  const { json: j } = await callGemini(key, 'text', model, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 1500 } });
  const text = textOf(j).trim();
  if (!text) throw new Error('Gemini không trả lời');
  return text;
}
