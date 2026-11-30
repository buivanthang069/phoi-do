// Worker trung gian cho app Phối Đồ: nhận ảnh người mẫu + ảnh đồ từ app, gọi model tạo ảnh của Workers AI, trả ảnh về.
// Cần: binding Workers AI tên "AI". Tuỳ chọn: biến bí mật APP_KEY (mật khẩu để người lạ không dùng ké).
export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Key',
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return json({ ok: true, msg: 'Worker Phối Đồ đang chạy. Dùng POST từ app.' });
    if (env.APP_KEY && request.headers.get('X-App-Key') !== env.APP_KEY) return json({ error: 'Sai mật khẩu (X-App-Key)' }, 401);
    if (!env.AI) return json({ error: 'Worker chưa gắn Workers AI. Vào Settings → Bindings → thêm Workers AI, tên biến là AI.' }, 500);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'Dữ liệu gửi lên không hợp lệ' }, 400); }
    const model = body.model || '@cf/black-forest-labs/flux-2-dev';
    const form = new FormData();
    form.append('prompt', String(body.prompt || '').slice(0, 4000));
    form.append('width', String(body.width || 768));
    form.append('height', String(body.height || 1024));
    if (body.steps) form.append('steps', String(body.steps));
    (body.images || []).slice(0, 4).forEach((dataUrl, i) => {
      const [meta, b64] = String(dataUrl).split(',');
      const type = (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      form.append(`input_image_${i}`, new Blob([bin], { type }), `ref${i}.jpg`);
    });
    try {
      const req = new Request('http://local/form', { method: 'POST', body: form });
      const out = await env.AI.run(model, {
        multipart: { body: req.body, contentType: req.headers.get('content-type') },
      });
      const image = out?.image || out?.result?.image;
      if (!image) return json({ error: 'Model không trả ảnh', raw: out }, 502);
      return json({ image: image.startsWith('data:') ? image : `data:image/png;base64,${image}` });
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },
};
