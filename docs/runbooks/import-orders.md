# Nhập đơn và kiểm tra tồn

1. Tạo SKU chuẩn. Combo có thành phần cùng kho; nhập tồn thực tại SKU vật lý.
2. Map cặp mã sản phẩm/biến thể chính xác theo sàn, shop, kho, đơn vị tính. Sửa ánh xạ đang sử dụng cần đối soát trước.
3. Quản trị viên ghi lại phần phân bổ hiện tại trên sàn, với bằng chứng trong 24 giờ. Phân bổ chỉ lấy từ lượng chưa cấp. Thao tác chỉ ghi sổ nội bộ.
4. Xuất đủ trang dữ liệu, lưu giờ quan sát, lọc thông tin khách và chuẩn hóa thành [CSV mẫu](../../apps/web/public/mau-don-hang.csv). Các trạng thái hỗ trợ là OPEN, SHIPPED, CANCELLED. Mỗi tệp tối đa 2.000 dòng. Mỗi đơn có đủ dòng hàng trong một tệp.
5. Chọn thời điểm tệp, xem trước rồi xác nhận. Theo dõi Tác vụ và độ mới ở Kho & Đơn. Giữ cửa sổ xuất chồng lấn theo thời gian cập nhật và quan sát các thay đổi trạng thái riêng. Một đơn biến mất khỏi lần xuất không tự hủy. Đơn mở trùng hoặc đến đảo thứ tự không giữ tồn thêm.
6. Nếu tệp cần đối soát, đọc nguyên nhân, kiểm tra sàn và tồn trước khi thử lại hoặc loại tệp. Đơn đã xuất trong lần nhập đầu tiên cần đối soát mốc mở sổ. Nhận hàng hoàn chỉ dành cho đơn đã xuất, xác nhận đã nhận đủ và hàng đạt kiểm tra.
7. Phiếu chuyển phân bổ giữ nguyên lượng ở nguồn đến khi đã xác minh nguồn thực sự giảm. Tại báo cáo chưa rõ, dừng thao tác ở cả hai đầu và ghi bằng chứng. Chỉ xác nhận đích sau khi đích thực sự tăng và bắt đầu với hạn mức thấp cho SKU bán nhanh. Thao tác ghi số tuyệt đối trên sàn có thể đụng đơn mới trong lúc thao tác.
