# Bộ cài desktop

Workflow `Goi cai desktop` tạo CI artifact thử nghiệm, Windows NSIS/MSI x64 và macOS DMG Universal. `lipo` kiểm executable chính trong app bundle. Cài mới, nâng cấp, gỡ và kiểm chạy thật cả Intel lẫn Apple Silicon trước khi phát hành. Chữ ký macOS cần Developer ID, Hardened Runtime, timestamp, notarization và stapling. Windows dùng chữ ký nhà phát hành có timestamp và xác minh bằng SignTool. Lưu chứng chỉ và khóa tại môi trường phát hành có bảo vệ.

Kiểm mọi native helper và OS tối thiểu thực tế, sau đó tạo manifest phiên bản, commit, kiến trúc, platform, SHA-256, trạng thái chữ ký và release notes. Chỉ tải bộ cài đạt điều kiện lên GitHub Releases. Trang web `/tai-xuong.html` liên kết đến Releases. Cập nhật giai đoạn đầu dùng bộ cài đã kiểm chữ ký; tích hợp tự cập nhật cần khóa updater riêng và kiểm thử client/backend trước. Không phân phối CI artifact unsigned qua trang tải chính thức.

Bản build dùng hostname production cho API. Cần nghiệm thu login, cookie từ backend DotoApp và Credential Manager/Keychain trong môi trường thử trước cutover. Rust command chỉ chuyển tiếp tập route nội bộ qua HTTPS.
