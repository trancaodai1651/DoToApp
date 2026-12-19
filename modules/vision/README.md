# Phát hiện lỗi

1. Module phát hiện lỗi thuộc lớp Policy, phạm vi 02.
2. Mã đặt tại modules/vision/. Kiểm thử chung nằm trong tests/.
3. policy.js có Monitor chạy tại xưởng và Detection nhận tín hiệu từ bộ phân loại chưa tích hợp. Detector chỉ đề xuất khi đủ ngưỡng và thiết bị được xác minh. Không tự gọi lệnh.
4. Nhận Telemetry hoặc tín hiệu phân loại, trả Cờ lỗi và đề xuất. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm Qua /ingest chỉ với cờ Monitor.
6. Nơi lưu dữ liệu gồm events.payload.
7. Monitor gắn flags vào mẫu trước khi ghi outbox.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc Không cần GPU.
10. Dùng npm run edge trong máy lab đã cấu hình LAN và thư mục dữ liệu.
11. Kiểm tra policy.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Mất hình không chứng minh lỗi bản in. Kiểm tra ngưỡng và phiên job.
12. Khi sửa, giữ hợp đồng Qua /ingest chỉ với cờ Monitor và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Mất hình không chứng minh lỗi bản in. Kiểm tra ngưỡng và phiên job.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
