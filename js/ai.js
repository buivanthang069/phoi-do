// TUỲ CHỌN: nhận diện đồ bằng Google Gemini (key miễn phí ở aistudio.google.com). App vẫn chạy đầy đủ khi không có key.
import { SUBTYPES, COLORS, STYLES } from './data.js';

export async function aiTag(dataUrl, key, model = 'gemini-2.5-flash') {
  const [meta, b64] = dataUrl.split(',');
  const mime = meta.match(/data:(.*?);/)?.[1] || 'image/png';
  const opts = Object.entries(SUBTYPES).map(([c, l]) => `${c}: ${l.map(s => s.id).join(', ')}`).join('\n');
  const prompt = `Bạn là stylist. Nhìn ảnh món đồ và trả về JSON (chỉ JSON):
{"category": một trong [top,bottom,dress,outer,shoes,bag,acc],
 "subtype": id phù hợp theo danh sách:\n${opts}
 "color": một trong [${COLORS.map(c => c.id).join(',')}],
 "styles": tối đa 3 id trong [${STYLES.map(s => s.id).join(',')}],
 "name": tên ngắn tiếng Việt, ví dụ "Áo sơ mi trắng cổ bèo"}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });
  if (!r.ok) throw new Error('Gemini lỗi ' + r.status + ': ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  const text = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '{}';
  return JSON.parse(text.replace(/```json|```/g, ''));
}
