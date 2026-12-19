# SESSION LOG

20/12/2026 · Tạo baseline 231be54, SDK 33bf01e, edge bad0821, web 6d44171, deploy ed9f795, nghiệp vụ f4aef7d, bàn 2D da240f4 và tài liệu 7991258. Đã đối chiếu 8 tệp GitHub với bản kiểm tra. Không thay đổi hạ tầng.

20/12/2026 · Từ ed478711. Tái hiện lệch mount cấu hình, sửa hai vai trò. Kiểm tra logic đạt 20 nhóm. Chưa mở SSH, không thay đổi máy in hoặc cấu hình dịch vụ.

CI 11 · Node 24/24, đã sửa lỗi Bash. CI 12 không khởi tạo job. Sửa cách khai báo biểu thức chứa dấu hai chấm trong YAML trước khi chạy lại.

CI 13 đạt 24/24 và phát hành v0.1.1-rc.1. Lỗi curl 6 khi đo hostname công khai. [CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.

Không có deployment hay rollback trên hai máy Ubuntu.
