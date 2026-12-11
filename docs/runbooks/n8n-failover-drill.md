# Diễn tập mất điện máy A đúng lúc đến lịch n8n

Mục tiêu: rút điện A đúng mốc lịch n8n, B tiếp quản và chạy bù lượt bị lỡ đúng một lần. Khi A có điện lại, đồng bộ rồi chuyển về A mà không lúc nào có hai máy cùng ghi.

## Hiện trạng đã kiểm ngày 11/12/2026 15:52

- PostgreSQL cụm `doto-pg-ha` (cổng 55432): A primary, B standby streaming, lệch 0.
- n8n 2.50.9 chạy qua unit người dùng `doto-integration@n8n.service`, gói ở `~/.local/share/doto-integrations` ngoài repo này. Trình bọc chỉ chạy n8n khi PostgreSQL cục bộ là writer và kiểm lại mỗi 2,5 giây. Trên standby, trình bọc thoát mã 78 và systemd không khởi động lại. A: unit `enabled`. B: unit `disabled`.
- Trước khi có lease: container PostgreSQL dùng `restart unless-stopped`, không có thành phần nào promote B, và Schedule Trigger của n8n không chạy bù. Phép thử khi đó không đạt, và nếu promote B bằng tay thì A sẽ mở lại writer khi có điện.

## Điều kiện trước khi rút điện

1. Đã cài [lease ghi](postgres-lease.md) trên duketran-pc, B và A. `doto-ha-lease status` cho A giữ epoch hiện tại, guard timer đang chạy trên cả hai máy, và B có `takeover: true`.
2. Đã cài [lịch n8n](n8n-schedule.md) trên hai máy. Lịch `drill-tick` mỗi 5 phút có `--idempotent`, trỏ tới một workflow thử: Webhook rồi trả `slot_at` và `node`, không gọi dịch vụ ngoài. Không dùng workflow nghiệp vụ thật. Đã có ít nhất hai lượt `succeeded` trên A.
3. B streaming, lệch 0, fingerprint khớp. Có bản sao nền mới.
4. Đang chạy quan sát liên tục từ máy quản trị. Script chỉ đọc và báo khi có hai writer hoặc n8n chạy trên cả hai máy:

```bash
DRILL_SSH_A='-i KEY_A dotoaicloud01' DRILL_SSH_B='-i KEY_B dotoaicloud02' \
  bash infra/postgres-ha/drill-observe.sh 2000 2 | tee drill-observe.log
```

## Kịch bản

1. **Rút điện A** trong khoảng 10 giây trước mốc `T` của `drill-tick`. Ghi giờ rút.
2. **Tiếp quản.** Sau khoảng 20–25 giây, nhật ký `doto-ha-agent` trên B ghi `took epoch …` kèm LSN flush cuối của A và LSN replay của B, rồi `promote`. n8n chạy trên B. Ghi RTO, tính từ lúc rút điện đến khi B nhận ghi, và RPO theo hai LSN.
3. **Chạy bù.** Trong vòng 20 giây sau khi n8n trên B sẵn sàng, `schedule-dispatch.mjs list` có mốc `T` ở `succeeded`, node B, `late` đúng. Đếm số execution của workflow thử trong n8n cho từng `slot_at`: mỗi mốc đúng một lần. Lượt có `attempt` lớn hơn 1 chỉ xuất hiện khi lượt đầu đang chạy dở lúc mất điện.
4. **Bật lại A.** PostgreSQL trên A không khởi động. Agent ghi `superseded` và tạo dấu `fenced`, n8n trên A không chạy. Quan sát luôn báo một writer.
5. **Đồng bộ.** Chạy `rejoin` trên A để dựng standby mới từ B. Container cũ được đổi tên và giữ lại để so phần WAL chưa kịp sang B. Chờ streaming, lệch 0, fingerprint khớp.
6. **Chuyển về A.** Dừng n8n trên B, rồi dùng **Hạ tầng → Chuyển quyền ghi PostgreSQL** chọn A ([runbook](postgres-production-switch.md)). Bước promote chờ agent A giữ lease. Sau đó agent A bật n8n, và quan sát báo n8n chỉ trên A.
7. **Nghiệm thu.** Trong toàn bộ nhật ký quan sát không có dòng `ALERT`. Mỗi mốc `drill-tick` có đúng một lượt thành công. Ghi RTO, RPO, epoch, timeline và giờ từng bước vào `docs/status.md`.

Dừng diễn tập và đưa về trạng thái trước nếu quan sát báo `ALERT`, B không promote trong 60 giây, hoặc A mở writer sau khi có điện. Khi có hai writer, fence máy có epoch thấp hơn trước rồi mới điều tra.
