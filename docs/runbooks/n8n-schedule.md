# Lịch n8n chạy bù sau khi đổi máy ghi

Schedule Trigger của n8n chỉ đăng ký các mốc tương lai, nên lượt rơi vào lúc không có n8n sẽ mất. Lịch cần chạy bù được ghi trong sổ `doto_schedule` của database `doto_n8n`. Bộ điều phối `infra/n8n/schedule-dispatch.mjs` gọi workflow qua Webhook.

- Bộ điều phối chạy trên cả A và B (`doto-n8n-schedule.service` của người dùng tích hợp). Nó chỉ nhận lượt khi PostgreSQL cục bộ là writer và n8n cục bộ trả `/healthz`. Mỗi 20 giây, nó nhận các mốc đến hạn trong transaction, gọi `POST 127.0.0.1/webhook/<đường bí mật>` và ghi kết quả.
- Mốc trễ không quá 6 giờ được chạy bù và có `late: true`. Mốc cũ hơn ghi `skipped`. Mốc bị lỡ khi lịch tắt hoặc chưa tạo không được chạy bù.
- Mỗi lượt nhận `idempotency_key = key:slot_at`. Thao tác ghi ra ngoài phải dùng khóa này để lặp lại không tạo bản thứ hai. Một lượt máy cũ đã nhận nhưng WAL chưa sang máy mới sẽ chạy lại trên máy mới.
- Lượt đã gửi mà không có phản hồi, hoặc còn mở khi đổi timeline, ghi `uncertain`. Lịch có `idempotent` thì tự chạy lại trong cửa sổ, tối đa 10 lần. Lịch khác chờ đối soát trong n8n trước khi xử lý tay.

## Cài và đăng ký lịch

1. Trên từng máy, chạy `bash infra/n8n/install-schedule.sh` bằng người dùng tích hợp, chạy trên máy ghi trước. Trên máy ghi, script tạo bảng `doto_schedule` và `doto_schedule_slot`.
2. Đăng ký trên máy ghi: `node ~/.local/share/doto-integrations/bin/schedule-dispatch.mjs add drill-tick --every 5 --idempotent`, hoặc `--daily 08:00,20:30` theo giờ Việt Nam. Lệnh in đường Webhook bí mật. Lịch bắt đầu từ lúc đăng ký.
3. Trong n8n, thay Schedule Trigger bằng Webhook `POST` với đường đó, chọn trả phản hồi khi node cuối xong và kích hoạt workflow. Đường bí mật cần vì console n8n chuyển tiếp `/webhook` trong tailnet.
4. `schedule-dispatch.mjs list` cho số lượt thành công, cần đối soát và bỏ qua theo từng lịch.
