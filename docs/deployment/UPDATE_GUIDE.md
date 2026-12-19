# Cập nhật hai máy

Từ thư mục bộ cài, xác minh release mới có cùng giao diện ops.sh, schema hỗ trợ nâng cấp và rollback, sau đó ghi lại SHA đang chạy ở cả hai. Giữ bản sao ngoài máy. Không lấy HEAD tự động. Mọi tham số nhập dưới đây phải lấy từ bản phát hành đã duyệt.

```powershell
$deploy = '.\scripts\windows\DEPLOY-DOTO.ps1'
& $deploy -Action Status
& $deploy -Action Backup
$tag = Read-Host 'Published release tag'
$sha = Read-Host 'Approved full commit SHA'
& $deploy -Action Update -Server All -Tag $tag -Sha $sha
```

Prepare đối chiếu release công khai, GitHub Actions verify.yml của push main và tag tại GitHub lẫn trong clone. Cấu hình cũ được giữ riêng cho đến khi kiểm tra phiên bản mới. Cả hai máy chạy dry run trước khi áp dụng. Mỗi máy sao lưu khi chuẩn bị và trước khi đổi. 01 lên trước, 02 sau. Kiểm tra gateway và DNS ngoài máy. Ghi nhận UTC ở deployment-history trên từng máy.

Đây là cập nhật tuần tự. Nếu 02 lỗi sau khi 01 thành công, giữ nguyên các bản sao và dừng, xem revision container thật trước khi quyết định sửa hay quay lại. Có thể gián đoạn phiên và hình ảnh. Cần duyệt lại bộ cài nếu phiên bản mới thay đổi schema, cổng, tên dịch vụ hoặc hợp đồng xác thực.
