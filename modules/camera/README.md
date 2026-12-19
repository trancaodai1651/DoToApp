# Camera

1. Module camera thuộc lớp Service, Adapter, phạm vi 02.
2. Mã đặt tại modules/camera/. Kiểm thử chung nằm trong tests/.
3. hub.js giữ một vòng đọc theo ID và thu hồi khi hết hạn. mjpeg.js tách JPEG, giới hạn khung và timeout. Không sử dụng URL tùy ý từ máy khách.
4. Nhận Yêu cầu xem và nguồn đã đăng ký, trả JPEG gần nhất. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm /camera và /frame qua trung tâm.
6. Nơi lưu dữ liệu gồm RAM.
7. Central phát nhu cầu trong ACK, edge gửi frame trên tuyến riêng.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc fetch, AbortController.
10. Dùng npm run edge trong máy lab đã cấu hình LAN và thư mục dữ liệu.
11. Kiểm tra hub.js trước, chạy `node --test tests/camera.test.js` để kiểm tra phần liên quan. Kiểm tra nguồn và kích cỡ khung. Ghép sai luồng có thể lộ ảnh máy khác.
12. Khi sửa, giữ hợp đồng /camera và /frame qua trung tâm và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Kiểm tra nguồn và kích cỡ khung. Ghép sai luồng có thể lộ ảnh máy khác.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.

## 0.1.1-rc.1 · Thời điểm khung hình

frames.js chỉ chấp nhận JPEG không quá 2 MiB khi còn yêu cầu xem. Edge chuyển X-Captured-At tính bằng mili giây UTC. Central từ chối ảnh chậm từ 6 giây trở lên, đi trước quá 1 giây, lặp hoặc đến sai thứ tự. Ảnh trả về cũng có X-Captured-At. Sau khi gửi lỗi, edge có thể thử lại nếu ảnh còn mới. Dữ liệu hình ảnh không được ghi vào log.

Dùng tests/gateway.test.js cho quy tắc tuổi ảnh và tests/http.test.js cho luồng có phiên. JPEG trong test chỉ kiểm tra dấu đầu cuối, chưa xác nhận giải mã hay chất lượng hình. Dùng dashboard đã đăng nhập để xác minh camera thật sau khi được phép.

## Bằng chứng kiểm thử bản phát hành

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.
