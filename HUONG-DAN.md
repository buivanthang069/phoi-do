# App Phối Đồ (PWA) - hướng dẫn

## Đưa app lên mạng miễn phí (chọn 1 cách)

**Cách 1 - Netlify Drop (dễ nhất, 2 phút, không cần code)**
1. Giải nén `phoi-do-app.zip` trên máy tính.
2. Mở https://app.netlify.com/drop, đăng nhập miễn phí.
3. Kéo cả thư mục `phoi-do-app` thả vào trang. Xong sẽ có link dạng `https://ten-gi-do.netlify.app`.

**Cách 2 - GitHub Pages (tài khoản buivanthang069)**
1. Vào github.com → New repository, đặt tên `phoi-do`, chọn Public → Create.
2. Bấm "uploading an existing file", kéo hết file trong thư mục `phoi-do-app` vào → Commit.
3. Settings → Pages → Branch: `main`, thư mục `/ (root)` → Save.
4. Đợi 1-2 phút, link là `https://buivanthang069.github.io/phoi-do/`.

## Cài lên điện thoại
- iPhone: mở link bằng Safari → nút Chia sẻ → "Thêm vào MH chính".
- Android: mở bằng Chrome → ⋮ → "Cài đặt ứng dụng".

## Lưu ý
- Ảnh và dữ liệu chỉ nằm trong điện thoại đang dùng, không gửi lên đâu. Đổi máy thì dùng Tôi → Sao lưu / Khôi phục.
- "Tách nền bằng AI" tải mô hình khoảng 40MB ở lần đầu (nên dùng Wi-Fi), sau đó chạy ngay trên máy.
- Gemini API key là tuỳ chọn. Không có key app vẫn chạy đủ.

## Cấu trúc
- `js/engine.js`: bộ máy phối đồ + lời giải thích + gợi ý mua thêm
- `js/avatar.js`: người mẫu ảo 2D, thử đồ
- `js/weather.js`: thời tiết Open-Meteo
- `js/imaging.js`: tách nền, nhận màu
- `js/app.js`: giao diện

## Up nhiều ảnh trên máy tính rồi dùng trên điện thoại
1. Trên máy tính, mở link app bằng Chrome hoặc Edge. Vào **Tủ đồ → ＋ Thêm → Thêm hàng loạt**, chọn hết ảnh (Ctrl+A).
2. Để nguyên tab cho app tự tách nền và đoán màu. 50 ảnh mất khoảng 5 đến 15 phút tuỳ máy. Bấm "Dừng" lúc nào cũng được, các món đã xong vẫn được lưu.
3. Làm xong sẽ hiện bảng **Phân loại nhanh**: chọn loại (áo/quần/giày…) và kiểu cho từng món, rồi bấm Lưu tất cả.
4. Vào **Tôi → Sao lưu**. Máy sẽ tải về 1 file `phoido-saoluu-....json`.
5. Gửi file đó sang điện thoại qua Zalo, Messenger, Google Drive hoặc email.
6. Trên điện thoại, mở app → **Tôi → Khôi phục**, rồi chọn file vừa nhận. Xong là cả tủ đồ có trên điện thoại.

Mẹo: nếu dán Gemini key (miễn phí) trước khi thêm hàng loạt, app sẽ tự nhận ra luôn loại đồ, đỡ phải phân loại tay.

## Ảnh mặc thật bằng AI (Lookbook)
- Ở mỗi bộ gợi ý (và tab Thử đồ, Lịch tuần) có nút **✨ Ảnh thật**.
- Cách miễn phí: bấm **Gửi sang Gemini/ChatGPT** → chọn app Gemini hoặc ChatGPT → dán câu lệnh (app đã sao chép sẵn) → gửi. Ảnh đẹp thì lưu về máy, quay lại bấm **Lưu ảnh AI vào bộ này**.
- Từ đó, mỗi khi app gợi ý lại bộ này (theo thời tiết, dịp) sẽ hiện luôn ảnh thật. Bộ chỉ khác giày/áo khoác vẫn hiện ảnh "gần giống".
- Mỗi ảnh được nén còn khoảng 100–200KB, 50 ảnh chỉ khoảng 5–10MB, không làm nặng máy. Ảnh cũng nằm trong file Sao lưu.
- Có Gemini API key thì có nút tạo ảnh ngay trong app. Tạo ảnh qua API có thể phải trả phí tuỳ chính sách Google, nên khuyên dùng cách miễn phí ở trên.
