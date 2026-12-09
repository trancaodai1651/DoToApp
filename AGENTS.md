# DotoApp

- Đọc [trạng thái](docs/status.md) và phần liên quan trong [yêu cầu](docs/project-brief.md) trước khi sửa. [Kiến trúc](docs/architecture.md) mô tả ranh giới các module. Giữ tài liệu thao tác trong [runbooks](docs/runbooks/).
- Kiểm bằng `pnpm check`, `pnpm build` và `pnpm test`. Đặt `TEST_DATABASE_URL` trỏ tới PostgreSQL kiểm thử riêng, có quyền tạo DB mới, để chạy integration.
- Giữ mọi cập nhật tồn, đơn và trạng thái tác vụ liên quan trong transaction. Tăng quyền bán phải có bằng chứng mới. Hành động bên ngoài chỉ ở mode được xác minh và trong quyền chủ hệ thống.
- Commit công khai chỉ chứa dữ liệu tổng hợp. Giữ dữ liệu khách, mật khẩu, token, chìa khóa và địa chỉ quản trị ngoài repo. Ghi mốc và bằng chứng kiểm tra trong `docs/status.md`.
