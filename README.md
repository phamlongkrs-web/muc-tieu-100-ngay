# Mục Tiêu 100 Ngày — PWA MVP

## Chạy thử trên Windows
1. Giải nén thư mục.
2. Mở thư mục bằng Visual Studio Code.
3. Cài extension **Live Server** (Ritwick Dey).
4. Nhấn chuột phải `index.html` → **Open with Live Server**.

Có thể dùng `python -m http.server 8000` để chạy thử giao diện, nhưng service worker/PWA cần localhost hoặc HTTPS.

## Cài lên iPhone
Để cài PWA trên iPhone, trang web cần được triển khai trên một địa chỉ HTTPS công khai:
1. Đưa các file trong thư mục lên GitHub repository.
2. Bật GitHub Pages trong Settings → Pages.
3. Mở URL HTTPS trên Safari của iPhone.
4. Chọn Share → Add to Home Screen.

## Quy tắc tính toán trong MVP
- Lợi nhuận = tổng doanh thu − tổng chi phí.
- Số dư hiện tại = vốn ban đầu + lợi nhuận + tổng nạp − tổng rút.
- Còn thiếu = max(0, mục tiêu − số dư hiện tại).
- Nạp/rút không làm thay đổi lợi nhuận.

## Lưu ý
- Dữ liệu lưu trong localStorage của trình duyệt trên thiết bị.
- Hãy dùng Xuất bản sao lưu định kỳ. Xóa dữ liệu trình duyệt có thể làm mất dữ liệu.
- Đây là MVP thử nghiệm, chưa có đồng bộ cloud, mã hóa dữ liệu, đăng nhập hoặc nhiều mục tiêu.
- PWA không phải ứng dụng native và không tự động được đưa lên App Store.
