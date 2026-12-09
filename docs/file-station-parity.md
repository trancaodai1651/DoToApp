# Phạm vi File Station của DotoApp

Theo dõi chức năng tương đương theo nghiệp vụ. Giao diện web dùng nhận diện DotoApp. Quyền tệp được thực thi ở API và host-agent của vùng lưu trữ.

| Chức năng | Backend và giao diện hiện tại | Provider và bằng chứng | Việc còn thiếu |
| --- | --- | --- | --- |
| Máy, ổ, thư mục, tìm kiếm | Duyệt ổ đã gắn, phân vùng, breadcrumb, tìm tên và phân trang | Ubuntu A/B qua Tailscale. Đã kiểm trên web. | Cây lazy-load riêng, lịch sử điều hướng, lưới/thumbnail, favorites, sort, quota |
| Thao tác tệp | Tạo, đổi tên, di chuyển, sao chép, lệnh Unix trong vùng ghi | Ubuntu A/B. Copy giữa máy qua API. | Đa chọn, phím tắt, menu, kéo thả, bulk rename, chính sách tên trùng |
| Truyền và archive | Upload một tệp tối đa 64 MiB. Tải tệp, nén/giải nén tar.gz có giới hạn | Host-agent Ubuntu. Các kiểm thử hiện hành trong CI. | Session chunk/resume, queue bền vững, tải cây, ZIP, kết quả theo mục và kiểm qua Cloudflare với tệp nhiều GB |
| Preview | Text và ảnh raster được hỗ trợ | Web mở bằng quyền đọc tệp | PDF, media, HTTP Range và thumbnail nền |
| Quyền và chia sẻ | Quyền đọc/ghi/chặn theo thư mục, liên kết tải có hạn và thu hồi | API kiểm quyền trước khi host-agent trả dữ liệu | Mật khẩu liên kết, file request chỉ upload, quota file request |
| Trash, version, đồng bộ | Trash, khôi phục, cặp hai chiều, bản xung đột và phiên bản theo lượt đồng bộ. Khôi phục về hai máy kèm dự phòng bản hiện hành | Ubuntu A/B, phiên bản theo đường dẫn trong cặp. [Runbook và giới hạn](runbooks/host-operations.md) | Retention, xóa vĩnh viễn, file ID bền qua rename/move, liên kết sản phẩm/media/campaign |
| SMB/WebDAV và Windows storage | Agent hỗ trợ vùng gắn SMB/WebDAV đã cấu hình | Đã thử mount và đọc fixture loopback. Production dùng hai ổ trực tiếp. | Provider Windows offline, quota, owner routing và checkpoint truyền tệp |
| Desktop | Tauri có credential store và IPC JSON theo allowlist cho nghiệp vụ hiện có | Bộ cài Windows và DMG Universal đã từng được đóng gói. [Trạng thái](status.md) | Tệp đang dùng web. Cần IPC truyền byte đúng quyền, hộp thoại lưu/chọn tệp, và nghiệm thu Tệp trên Windows/macOS thực tế |

Vùng lưu trữ offline phải giữ metadata. Khi mở rộng transfer, lưu checkpoint tại node giữ byte, kiểm digest từng chunk và chỉ công bố file sau khi finalize. Với move xuyên máy, xác minh đích trước khi xóa nguồn. [Dialog Tauri](https://v2.tauri.app/plugin/dialog/)
