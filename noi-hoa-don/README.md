# Cổng nối hóa đơn điện tử

App Sổ Nợ + Bán Hàng gửi đơn cần xuất hóa đơn tới cổng này, cổng chuyển tiếp sang công ty hóa đơn SePay. SePay chỉ nhận từ máy chủ, không nhận thẳng từ điện thoại, nên cần cổng này đứng giữa. Cả hệ thống chỉ cần một cổng, làm một lần, mọi tiệm dùng chung.

[![Đưa cổng này lên Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cuahangminhtri1-sono/SO---NO/tree/main/noi-hoa-don)

1. Bấm nút đen chữ cam ở trên (chữ tiếng Anh "Deploy to Cloudflare").
2. Đăng nhập Cloudflare, chưa có tài khoản thì bấm "Sign up" để tạo, dùng gói miễn phí.
3. Chỗ "Git account" bấm "New GitHub connection", đăng nhập đúng tài khoản GitHub đang giữ app này, chọn "Only select repositories" rồi chọn một kho ít dùng. Nối xong thì mở lại trang này, bấm nút đen chữ cam lần nữa, chọn tên GitHub của mình ở ô "Git account".
4. Để nguyên các ô còn lại, bấm nút xanh "Deploy".
5. Chạy xong, bấm "Copy build log", trong đó có địa chỉ đuôi `workers.dev`.

Cổng đang chạy: https://noi-hoa-don.cuahangminhtri1.workers.dev (mở lên thấy dòng "Cổng nối hóa đơn đang chạy" là được). Mã đang chạy nằm ở kho riêng `noi-hoa-don`, sửa ở đây thì phải chép qua kho đó.

## Về an toàn

- Không lưu gì: mã nối của từng tiệm nằm trong điện thoại chủ tiệm, đi qua đây rồi thôi, không ghi ra nhật ký.
- Chỉ nhận người đang đăng nhập app, chỉ gọi được mấy đường xuất và coi hóa đơn của SePay.
- Trong thư mục này không có mật khẩu hay mã bí mật nào.
