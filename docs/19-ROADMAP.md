# Lộ trình theo phụ thuộc

1. Khôi phục quyền thực thi, xác nhận kho và cấu hình đang chạy, lưu backup rồi chạy Node 24, DB, Compose và smoke test. Chốt phiên bản thư viện và lockfile sau khi kiểm tra.
2. Đối chiếu MQTT và /detail trên từng máy, firmware, mã lỗi, vật liệu và camera. Đo tải, ghi replay và mất mạng. Mở Access, kiểm thử HTTPS và WS.
3. Bổ sung phiên quản trị, phân quyền chi tiết, mapping 3MF theo slicer, history, kiểm soát lệnh có lease, fencing và kiểm tra phản hồi. Chỉ nghiệm thu lệnh thật với phê duyệt cụ thể.
4. Bổ sung camera A1, sơ đồ nhiều nguồn, timelapse, phân loại lỗi, ROI, snapshot, mô hình đã đo tỷ lệ nhận nhầm. Hiệu chỉnh trước khi cho phép tự dừng.
5. Xác minh slicer CLI trong sandbox, hàng đợi chia việc, version mô hình, PETG theo từng máy, quản lý tệp. Tích hợp đơn hàng, SKU và báo cáo xuất kho khi có API sàn đã cấu hình.
6. Tích hợp AI Manager, xử lý backlog lỗi, cảnh báo tài nguyên và diễn tập phục hồi. Chưa có witness thì chỉ chuyển thủ công.
