# Giao thức và giấy phép

Đối chiếu tài liệu công khai, không nhập mã nguồn bên thứ ba vào các adapter.

- [ha-bambulab](https://github.com/greghesp/ha-bambulab) ghi MIT. A1 đăng ký topic report qua MQTT TLS 8883 (`bblp` + Access Code). Trên Dashboard chỉ cần nhập **IP LAN** và **Access Code** (tự nhận Serial từ chứng chỉ cục bộ `CN` hoặc wildcard `device/+/report`, có tùy chọn nâng cao nhập CA/Serial để xác thực TLS chặt). Chưa chủ động yêu cầu toàn bộ trạng thái. Chưa triển khai FTPS, video A1, in hoặc điều khiển.
- [Thông số Creator 5](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) và [schema 1.9.2](https://github.com/Parallel-7/flashforge-api-docs/blob/main/endpoints/endpoints_creator5_1.9.2.yaml) là tài liệu cộng đồng. Dùng POST /detail trên LAN 8898, gửi SN và checkCode theo giao thức hãng. Chỉ sử dụng mạng xưởng tin cậy vì HTTP không mã hóa. printProgress từ 0 đến 1, estimatedTime tính giây. Không suy ra đầu đang dùng từ slot. Cổng MJPEG 8080 và đường dẫn thử cần xác minh từng firmware.
- [FlashForgeWebUI](https://github.com/Parallel-7/FlashForgeWebUI) và [Creator5WebUI](https://github.com/varavut/FlashforgeCreator5WebUI) dùng để đối chiếu chức năng. Chưa xác nhận quyền tái sử dụng mã của hai giao diện và kho tài liệu. Không sao chép.
- [Bambu Studio](https://github.com/bambulab/BambuStudio) và [Obico](https://github.com/TheSpaghettiDetective/obico-server) ghi AGPL-3.0. Chưa tích hợp hay phân phối. Chưa xác minh CLI của Bambu Studio, Flash Studio Ubuntu và OrcaSlicer.

Các ánh xạ phải khớp firmware thật trước nghiệm thu. Nếu chưa có xác nhận skip từ xa, thao tác tại màn hình máy theo lựa chọn của người vận hành.
