# Nghiệm thu production

Chưa có bằng chứng SSH, checkout hoặc container trên máy thật. [Quan sát từ bên ngoài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 giờ Việt Nam không phân giải được DNS. Cả ba đường dẫn trả curl 6, HTTP 000.

1. Windows chạy `.\scripts\windows\DEPLOY-DOTO.ps1 -Action Status`. Lưu UTC, mã Git và image từng máy, danh sách container, tình trạng health. Không sao chép env, token, IP hoặc log thô.
2. Từ thư mục bộ cài Ubuntu, chạy `sudo bash scripts/bootstrap/verify-production.sh 02` trên 02. Kiểm tra SQLite quick_check, quyền ghi, beat dưới 30 giây và pending bằng 0.
3. Trên 01, chạy `sudo bash scripts/bootstrap/verify-production.sh 01`. Kiểm tra Nginx, bảng farm.events, bind cổng, quyền API và camera, /ingest và /frame bị chặn. Nhập mật khẩu dashboard qua prompt. Kiểm tra hai heartbeat liên tiếp, SHA bằng nhau, pending bằng 0. Với devices rỗng, reporting bằng 0 là bình thường. Không xác nhận máy in thật dựa vào heartbeat.
4. Sau cấu hình tunnel, thêm `--public` tại 01. Kiểm tra `sudo systemctl is-enabled doto-print-farm.service`, `sudo journalctl -u doto-print-farm.service -n 20 --no-pager`. Từ Windows chạy Verify và kiểm tra riêng bên dưới.
5. Dùng trình duyệt riêng tư trên mạng khác. Xác nhận tài khoản ngoài danh sách bị từ chối, tài khoản hợp lệ vượt Access, đăng nhập dashboard, /api/printers trả JSON và /ws/ trả 101. Đăng xuất rồi kiểm tra lại camera bị chặn. Không chấp nhận lỗi TLS, vòng chuyển hướng, 502, 1033 hoặc Mixed Content. Chưa chạy bước này.
6. Chỉ khi đã đăng ký bằng cấu hình riêng mới đối chiếu tiến độ trên máy vật lý, độ mới dữ liệu và ảnh đúng quyền. A1 chưa hỗ trợ ảnh. Không phát lệnh máy in.

```powershell
nslookup 3d.cloud09.id.vn
curl.exe -I https://3d.cloud09.id.vn/
curl.exe -I https://3d.cloud09.id.vn/health/
```

Lưu bằng chứng đã che thông tin riêng. Chuyển hướng đến Access không chứng minh dashboard hoạt động.
