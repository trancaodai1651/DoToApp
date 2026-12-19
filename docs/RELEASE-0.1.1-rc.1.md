# DoToApp 0.1.1-rc.1

Bản thử nghiệm cho lab, chưa nghiệm thu phần cứng. Không chạy lại lệnh điều khiển máy in. Không thay đổi schema PostgreSQL.

- Khớp tên tệp cấu hình khi mount secret ở cả hai vai trò.
- Ghi revision của mã nguồn vào image và kiểm tra hai máy qua SSH.
- Tách tình trạng kết nối Gateway, số máy có dữ liệu mới và phiên bản phần mềm.
- Từ chối ảnh quá hạn, sai thứ tự, thiếu thời điểm hoặc không có người xem.
- Đối chiếu vai trò, hash, cấu hình và image trước khi rollback.

Nâng cấp 01 trước, 02 sau. Ảnh tạm ngừng giữa hai lần cập nhật do 02 cũ không gửi thời điểm chụp. Đồng bộ giờ hai máy trước khi thử. Giữ mã và image cũ, xác nhận backup ở từng nút. Camera Bambu A1 chưa được hỗ trợ. Bản này không tự triển khai hoặc thay đổi Cloudflare.

Tài sản gồm gói mã nguồn từ commit đã kiểm thử và tệp SHA256SUMS. Kiểm tra bằng sha256sum -c SHA256SUMS trong thư mục tải về. Xem HANDOVER.md trước khi chạy.
