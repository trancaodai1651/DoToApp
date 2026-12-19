# Quay về release trước

Chỉ áp dụng khi đã có lần nâng cấp thành công, hai máy có cùng phiên bản đích cũ, cùng schema tương thích và còn image cũ. Cài lần đầu không có phiên bản để quay lại.

Trên từng máy kiểm tra `/opt/doto-print-farm/deployment-history/previous-01` hoặc `previous-02`. Tệp chứa đường dẫn bản sao trạng thái. Đọc tệp `backup` bên trong để tìm thư mục có revision, image, role và SHA256SUMS. Không in config.env hoặc config.json. Đối chiếu revision hai bản sao. Dừng nếu lệch. Thử khôi phục DB vào nơi riêng theo [quy trình](../14-BACKUP-RESTORE.md) trước khi xác nhận tương thích.

```powershell
$previous = Read-Host 'Verified previous 40-character SHA'
.\scripts\windows\DEPLOY-DOTO.ps1 -Action Rollback -Sha $previous -SchemaCompatible
```

Bộ cài sao lưu lại, đối chiếu checksum, vai trò, JSON, nhãn image và chọn env đúng bản cũ qua FARM_ENV rồi gọi ops.sh rollback. Không thay dữ liệu DB. Nếu ứng dụng đổi trước khi healthcheck lỗi, symlink có thể vẫn chỉ phiên bản cũ. Kiểm tra container trước khi tiếp tục. Nếu chỉ 01 đã đổi, chạy riêng trên 01 từ bộ cài sau khi xác minh SHA cũ.

```bash
read -r -p 'Verified prior SHA: ' prior
sudo bash scripts/bootstrap/install-doto01.sh rollback --sha "$prior" --schema-compatible
```

Muốn ngắt công khai khi có sự cố, dừng riêng `sudo systemctl stop doto-print-farm.service`. Đối chiếu receipt Cloudflare và bản sao trước thay đổi. Không xóa bản ghi hay dịch vụ khác.
