# Gắn Cloudflare Workers AI vào app Phối Đồ (miễn phí, khoảng 5 phút)

App chạy trên trình duyệt nên không gọi thẳng được API của Cloudflare (bị chặn vì lý do bảo mật).
Vì vậy ta tạo 1 "Worker" nhỏ trên Cloudflare làm trung gian. Worker dùng luôn Workers AI trong tài khoản của bạn, **không cần dán API token vào app**.

## Bước 1: Tạo Worker
1. Vào https://dash.cloudflare.com → menu trái **Workers & Pages** (hoặc Compute → Workers) → **Create** → chọn **Start with Hello World** → đặt tên `phoido-ai` → **Deploy**.
2. Bấm **Edit code**, xoá hết code mẫu, dán toàn bộ nội dung file `worker.js` (trong thư mục này) vào → **Deploy**.

## Bước 2: Gắn Workers AI
1. Vào Worker `phoido-ai` → **Settings** → **Bindings** → **Add binding** → chọn **Workers AI**.
2. Ô tên biến (Variable name) gõ đúng: `AI` → Save / Deploy.

## Bước 3: Đặt mật khẩu (nên làm, để người lạ không dùng ké hết lượt miễn phí)
1. **Settings** → **Variables and Secrets** → **Add** → kiểu **Secret**, tên `APP_KEY`, giá trị là mật khẩu bạn tự nghĩ → Deploy.

## Bước 4: Dán vào app
1. Copy địa chỉ Worker (dạng `https://phoido-ai.<tên-tài-khoản>.workers.dev`).
2. Mở app → **Tôi** → mục **Cloudflare Workers AI** → dán địa chỉ, gõ mật khẩu APP_KEY → bấm **Kiểm tra kết nối** (phải ra ✅).
3. Ở bộ đồ bất kỳ bấm **✨ Ảnh thật** → **🌩️ Tạo ngay bằng Cloudflare AI**. Ảnh đẹp thì bấm **Lưu ảnh này vào bộ**.

## Lưu ý
- Model mặc định: `@cf/black-forest-labs/flux-2-dev` (nhận tối đa 4 ảnh mẫu). Có thể thử `@cf/black-forest-labs/flux-2-klein-9b` (nhanh và rẻ hơn) bằng cách đổi ô Model trong app.
- Gói miễn phí của Workers AI có giới hạn lượt dùng mỗi ngày. Mỗi ảnh FLUX.2 tốn khá nhiều lượt, nên mỗi ngày tạo được bao nhiêu ảnh thì phải thử mới biết.
- Nếu báo lỗi, xem log ở Worker → **Logs** để biết nguyên nhân.
