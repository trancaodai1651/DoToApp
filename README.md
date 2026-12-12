# DotoApp

Ứng dụng tiếng Việt quản lý SKU, tồn kho và đơn TikTok Shop, Shopee qua tệp đã chuẩn hóa. Giao diện web và desktop dùng cùng API và PostgreSQL. Trang **Ghép khung sản phẩm** cho phép chỉnh, tách nền và xuất ảnh theo lô trên thiết bị.

## Chạy tại máy phát triển

Cần Node.js 26, pnpm từ `packageManager` và một PostgreSQL riêng cho DotoApp. Tạo `.env` từ [.env.example](.env.example) với URL PostgreSQL tương ứng.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm migrate
```

Tạo tài khoản bằng `pnpm account <tài-khoản> ADMIN`. Truyền mật khẩu dài tối thiểu 14 ký tự qua stdin hoặc biến `DOTO_ACCOUNT_PASSWORD`. Lệnh đặt lại mật khẩu cũng thu hồi mọi phiên của tài khoản đó.

Chạy `pnpm start` và `pnpm worker` trong hai tiến trình, rồi mở [http://127.0.0.1:4300](http://127.0.0.1:4300). Khi phát triển qua Vite ở cổng 5173, đặt `PUBLIC_ORIGIN=http://127.0.0.1:5173` và dùng `pnpm dev`.

Quy trình dữ liệu thử gồm tạo SKU, ánh xạ biến thể, ghi nhận phân bổ đã xác minh, xem trước [CSV mẫu](apps/web/public/mau-don-hang.csv), nhập và đọc kết quả trong Tác vụ. Tệp CSV do người vận hành chuẩn hóa và phải có đủ dòng hàng của từng đơn. Xem [quy trình nhập](docs/runbooks/import-orders.md).

- [Trạng thái triển khai](docs/status.md)
- [Kiến trúc](docs/architecture.md)
- [Vận hành hai Ubuntu](docs/runbooks/deploy.md)
- [Ghép khung sản phẩm](docs/runbooks/frame-studio.md)
- [Nhật ký phát hành](CHANGELOG.md)
- [Bộ cài và phát hành](docs/runbooks/desktop.md)
