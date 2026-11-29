// Đoán loại đồ OFFLINE (miễn phí, không cần key) từ hình dáng ảnh đã tách nền.
// Chỉ là đoán nhanh: kết quả trả về kèm conf 'high' | 'low'. Món 'low' sẽ được đánh dấu để bạn kiểm tra ở màn hình phân loại.
// Có key Gemini thì app dùng Gemini (chính xác hơn nhiều), file này chỉ là phương án dự phòng.

export function guessType(canvas) {
  const W = canvas.width, H = canvas.height;
  const d = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  // lưới 40x40: ô có đồ nếu >30% điểm ảnh đục
  const N = 40, g = Array.from({ length: N }, () => new Array(N).fill(0));
  let anyAlpha = false;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const a = d[(y * W + x) * 4 + 3];
    if (a < 250) anyAlpha = true;
    if (a > 128) g[Math.min(N - 1, y * N / H | 0)][Math.min(N - 1, x * N / W | 0)]++;
  }
  if (!anyAlpha) return { category: 'top', subtype: 'tshirt', conf: 'low' }; // chưa tách nền => không đoán được
  const cellMax = (W / N / 2) * (H / N / 2), on = g.map(r => r.map(v => v > cellMax * 0.3));
  let x0 = N, x1 = -1, y0 = N, y1 = -1, cnt = 0;
  on.forEach((r, y) => r.forEach((v, x) => { if (v) { cnt++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }));
  if (cnt < 20) return { category: 'top', subtype: 'tshirt', conf: 'low' };
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, asp = (bw * W / N) / (bh * H / N), fill = cnt / (bw * bh);
  // bề rộng trung bình theo hàng trong 1 đoạn của bbox (0..1), và có khe hở giữa không
  const rows = (a, b) => { let s = 0, n = 0; for (let y = y0 + Math.floor(bh * a); y < y0 + Math.ceil(bh * b); y++) { s += on[y].filter(Boolean).length / bw; n++; } return n ? s / n : 0; };
  const gapRows = (a, b) => { let gap = 0, n = 0; for (let y = y0 + Math.floor(bh * a); y < y0 + Math.ceil(bh * b); y++) { let m = 0, t = 0; for (let x = x0 + Math.floor(bw * .4); x <= x0 + Math.ceil(bw * .6) - 1; x++) { t++; if (!on[y][x]) m++; } n++; if (t && m / t > 0.6) gap++; } return n ? gap / n : 0; };
  const top = rows(0, .25), mid = rows(.35, .65), bot = rows(.75, 1), legs = gapRows(.7, 1);
  const H_ = (category, subtype) => ({ category, subtype, conf: 'high' }), L_ = (category, subtype) => ({ category, subtype, conf: 'low' });

  if (asp > 1.3 && fill > 0.4) return L_('shoes', 'sneaker');                 // dẹt và rộng => giày
  if (legs > 0.6 && top > 0.6) return asp > 0.85 ? H_('bottom', 'shorts') : H_('bottom', asp < 0.5 ? 'jeans' : 'wide'); // hai ống => quần
  if (bot > top * 1.35 && asp < 0.75) return L_('dress', 'casualdress');       // loe dần xuống, dài => đầm
  if (bot > top * 1.3 && asp >= 0.75 && asp <= 1.4) return L_('bottom', 'miniskirt'); // loe, ngắn => chân váy
  if (asp < 0.5) return L_('bottom', 'jeans');                                 // rất dài, hẹp => quần treo
  if (top < 0.35 && mid > 0.5 && asp > 0.6 && asp < 1.4) return L_('bag', 'crossbody'); // phần trên có quai hẹp => túi
  if (asp >= 0.7 && asp <= 1.35 && fill > 0.5 && top > 0.6) return H_('top', 'tshirt');   // thân + tay rộng ở trên => áo
  return L_('top', 'tshirt');
}
