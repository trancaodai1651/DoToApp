# Giao tiếp LAN

## Bambu Lab · Bộ đếm giờ in

Đọc `print.printer.print_time` từ báo cáo MQTT LAN của máy, chuyển từ giờ sang giây. Gateway giữ trường này khi báo cáo cục bộ chỉ cập nhật một phần hoặc khi đổi lô. Đọc thực tế trên Bambu Lab A1 qua Gateway 02 xác nhận thiết bị trả trường này trong báo cáo đầy đủ. Firmware không trả trường hợp lệ tiếp tục dùng số giờ DoToPrintFarm ghi nhận. [Tham chiếu đơn vị](https://drozmotix.github.io/adapter/bambulab/cloud)

## Creator 5 Pro firmware 2.0.0

- Chủ dự án xác nhận Part Skip cũng hoạt động trong Flash Studio Mobile. Đường truyền và kết quả đọc lại từng vật thể qua LAN chưa được xác minh.
- Chủ dự án xác nhận Part Skip hoạt động trên màn hình máy trong lô thử. Flash Studio Desktop không thực hiện được thao tác bỏ riêng trong lần thử này. Sau báo cáo đó, Gateway đọc lại đúng tên lô đang in. `/detail`, `/gcodeList`, `/product` và `/gcodeThumb` không trả ID hay trạng thái vật thể đã bỏ. Xác nhận quyền điều khiển qua LAN vẫn cần tài liệu hoặc dữ liệu từ firmware. [Hướng dẫn Flashforge](https://wiki.flashforge.com/en/Flash-Studio/Flash-Studio-Desktop/Parts_skip)
- Gateway dùng `/detail` với thông tin xác thực sẵn có. `printFileName` giúp đối chiếu tệp đang in. Tài liệu hiện có chưa xác nhận trường trạng thái dành cho bàn đang in, danh sách ID vật thể hoặc danh sách đã bỏ qua trên bản firmware gốc 2.0.0 của Flashforge. Phần so sánh 2.0.0 của cộng đồng mô tả một bản đóng gói khác. [Firmware Flashforge](https://www.flashforge.com/blogs/download-firmware-1/creator-5-pro-firmware) · [Tài liệu Creator 5 Series](https://gitlab.com/parallel-7/flashforge-api-docs/-/wikis/Creator-5-Series.md)
- `jobCtl_cmd` được ghi nhận cho tạm dừng, tiếp tục và hủy cả lô. Phản hồi `code:0` của `/control` có thể xuất hiện cả khi firmware bỏ qua tên lệnh không nhận diện được. Muốn xác nhận bỏ một vật thể cần đọc lại trạng thái từng vật thể trong đúng lô. [Tài liệu điều khiển lô](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series#job-control) · [Mã phản hồi HTTP](https://github.com/Parallel-7/flashforge-api-docs/wiki/HTTP-REST-API#response-codes)
- Flashforge hướng dẫn chọn **Exclude Objects** trước khi cắt, sau đó dùng **Part Skip** trên màn hình máy. Tài liệu của hãng nói ứng dụng di động không kết nối trong chế độ LAN. Tính năng trên máy hoặc ứng dụng của hãng chưa xác nhận một API LAN cho bên thứ ba. [Hướng dẫn Part Skip](https://wiki.flashforge.com/en/Flash-Studio/Flash-Studio-Desktop/Parts_skip) · [FAQ Creator 5 Pro](https://wiki.flashforge.com/en/creator-series/creator-5-series/faq_c5p)
- Để nghiệm thu điều khiển qua LAN, cần tài liệu endpoint đọc danh sách và trạng thái đã bỏ, định danh lô và bàn, ánh xạ một-một giữa ID firmware và vị trí trong bản đã cắt, endpoint gửi lệnh có xác thực và phản hồi đọc lại. Xác nhận trên đúng bản firmware với lô thử riêng trước khi cấp capability theo máy. Sơ đồ hiện tại chỉ dùng dữ liệu trong 3MF.
- Đã đối chiếu gói phát hành gốc `Creator5Pro-2.0.0-1.3.1-20261014` từ Flashforge. Tệp tải xuống có lớp bao mã hóa và không mở được như tar/gzip. Chưa có bằng chứng từ gói này xác nhận endpoint bỏ một vật thể. Kiểm tra bản đã cắt đúng lô để xác định metadata bỏ vật thể trước khi tiếp tục nghiệm thu giao thức. [Trang phát hành Flashforge](https://www.flashforge.com/blogs/download-firmware-1/creator-5-pro-firmware)
- LayerPal đã đối chiếu các endpoint đọc trạng thái, sản phẩm, danh sách tệp và ảnh trên Creator 5 Pro. Tài liệu của dự án xếp bỏ riêng vật thể vào các tính năng LAN chưa hỗ trợ. Đây là bằng chứng bổ sung về API đã biết, chưa xác nhận toàn bộ khả năng của firmware. [Đối chiếu LAN của LayerPal](https://github.com/pcamp96/layerpal/blob/main/docs/flashforge-local-api.md#known-capability-gaps)
- Một lần đọc `/detail` trực tiếp từ Gateway 02 trên máy firmware 2.0.0 đang in xác nhận có `printFileName`. Tên tệp có hậu tố bàn 5. Mẫu trạng thái không chứa trường riêng cho bàn hoặc danh sách vật thể. Không thực hiện phép thử điều khiển.
- Kiểm tra bổ sung cùng firmware cho thấy `/gcodeList` có 10 mục và 10 mục chi tiết. Các phản hồi `/detail` và `/gcodeList` ở lần đọc này không trả manifest, ID hoặc trạng thái bỏ riêng vật thể. Tên tệp đang in không khớp tên gói đã cắt được cung cấp. Chỉ dùng các kết quả đó để đánh giá dữ liệu đọc được, chưa dùng để kết luận khả năng của mọi endpoint.
- Bản xuất bàn 2 có 16 đối tượng đã xác nhận ghép tên G-code với ID số trong gói. Qua LAN, máy đang chạy lô khác. `/gcodeThumb` trả ảnh lô đang chạy và không có manifest vật thể. Các ID trong `slice_info.config` chỉ dùng đối chiếu với dữ liệu tệp cho đến khi có bằng chứng firmware dùng ánh xạ tương ứng.
- Kiểm tra bổ sung qua Gateway 02 trên firmware 2.0.0. `/product` cũng trả thành công nhưng không có trường danh sách vật thể hay số bàn. Danh sách tệp chưa có tên khớp bản xuất bàn 2 đã kiểm. Chỉ đọc dữ liệu từ thiết bị.

1. Module giao tiếp lan thuộc lớp Adapter, phạm vi 02.
2. Mã đặt tại connectors/. Kiểm thử chung nằm trong tests/.
3. base.js cung cấp trạng thái và từ chối chức năng chưa hỗ trợ. lan.js chỉ đăng ký MQTT và gọi /detail, tự thử lại khi ngắt. Không tự phát hiện mạng hoặc gửi lệnh in.
4. Nhận Thiết bị đăng ký và bí mật cục bộ, trả Trạng thái chuẩn hóa. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm MQTT report, POST /detail.
6. Nơi lưu dữ liệu gồm Qua callback outbox.
7. Callback update chuyển mẫu tới edge và SQLite.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc mqtt, fetch, model.
10. Dùng npm run edge trong máy lab đã cấu hình LAN và thư mục dữ liệu.
11. Kiểm tra base.js trước, chạy `node --test tests/rules.test.js` để kiểm tra phần liên quan. Xác minh tên chứng thư và schema. Không thử lệnh điều khiển để chẩn đoán.
12. Khi sửa, giữ hợp đồng MQTT report, POST /detail và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Xác minh tên chứng thư và schema. Không thử lệnh điều khiển để chẩn đoán.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
