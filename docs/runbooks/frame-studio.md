# Ghép khung sản phẩm

Mở [Ghép khung sản phẩm](https://doto.cloud09.id.vn/ghep-khung-san-pham) hoặc chọn cùng mục trong DotoApp Desktop. Ảnh, ảnh thu nhỏ, mặt nạ và bản nháp được lưu trong IndexedDB riêng theo tài khoản trên hồ sơ hiện tại. Giữ bản gốc và xuất ảnh quan trọng trước khi xóa dữ liệu trình duyệt hoặc gỡ ứng dụng. Việc đổi thiết bị, trình duyệt hoặc giữa Web và Desktop tạo phiên làm việc riêng.

## Ghép và chỉnh ảnh

1. Chọn, kéo thả hoặc dán ảnh PNG, JPG, WebP. Mỗi ảnh có bố cục riêng. Bấm thumbnail phía dưới để chuyển ảnh, dùng ô chọn cho tác vụ hàng loạt.
2. Chọn khung cho ảnh hiện tại hoặc bấm **Áp dụng khung cho tất cả**. Có thể đánh dấu yêu thích, tìm theo tên hoặc lọc theo phân loại. Khi thêm khung nền kín, dùng **Chỉnh thông tin khung** để xác định vùng đặt ảnh và vùng logo trên cùng. Vùng trang trí nằm ngoài ô đặt sản phẩm được vẽ lại phía trên ảnh.
3. Kéo sản phẩm, kéo tay nắm để đổi cỡ, hoặc chỉnh số ở bên phải. Trên canvas, phím mũi tên dịch 1 px theo kích thước khung và Shift dịch 10 px. Giữ Alt khi kéo để bỏ hít tâm. Dùng **Hoàn tác**, **Làm lại** hoặc **Đặt lại bố cục** cho các thay đổi bố cục trong phiên.
4. Trong Desktop, **Tách nền tự động** mặc định tắt. Có thể bật trước khi nhập hoặc áp dụng cho ảnh hiện tại, ảnh chọn hay cả lô trong mục **Sản phẩm**. Dùng **Cọ xóa** và **Cọ phục hồi** để sửa cạnh và lỗ rỗng. **Dùng ảnh gốc** khôi phục mặt nạ và nét cọ về ban đầu. Dừng sẽ kết thúc ở ảnh hiện tại và giữ ảnh đã xử lý xong.

## Xuất

PNG và kích thước gốc của khung là mặc định. Chọn phạm vi và kích thước theo mục đích, bao gồm 4096 × 4096 và kích thước tùy chỉnh. Khi tỷ lệ đầu ra khác khung, ảnh ghép được căn giữa và giữ tỷ lệ. JPEG có nền trắng hoặc màu đã chọn, PNG/WebP giữ alpha. Độ nét phụ thuộc độ phân giải ảnh và khung gốc. Canvas xuất render theo kích thước đích từ tệp gốc, bỏ toàn bộ đường căn và tay nắm.

Web tải một tệp hoặc ZIP, và có thể ghi lần lượt vào thư mục trên trình duyệt hỗ trợ File System Access. Desktop dùng hộp thoại hệ điều hành, nhớ thư mục đã chọn và có nút mở thư mục. Chính sách trùng tên mặc định là tự tăng số. ZIP được tạo trong bộ nhớ, nên chọn thư mục cho lô ảnh dung lượng lớn.

## Model

U²-Net-P ONNX nặng 4.574.861 byte, SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`. Mô hình tải khi chạy tách nền và được lưu lại nếu môi trường hỗ trợ CacheStorage. ONNX Runtime thử WebGPU trước rồi dùng WebAssembly khi không khả dụng. Desktop dùng cùng engine trong WebView nội bộ. Bộ cài Desktop chứa mô hình và chạy xử lý trên máy người dùng.

U²-Net của Xuebin Qin và cộng sự được phát hành theo Apache-2.0. Bản ONNX được phân phối qua rembg, giấy phép MIT. Tệp giấy phép nằm tại `apps/web/public/frame-studio/licenses` và được đóng gói cùng Desktop. Bản Web không đóng gói mô hình hoặc ONNX Runtime. [Giấy phép mô hình](https://github.com/xuebinqin/U-2-Net/issues/208) · [Bản ONNX](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)

U²-Net-P ước lượng mặt nạ ở 320 × 320. Các cạnh mỏng, lỗ nhỏ và nền ít tương phản có thể cần cọ. Khung kèm app là PNG 1254 × 1254 được sao chép nguyên byte từ bộ nguồn do chủ dự án cung cấp. Ảnh thu nhỏ là WebP riêng chỉ dùng trong thư viện.
