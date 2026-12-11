# 0002 · Lease ghi PostgreSQL với trọng tài và tự fence

Bổ sung [0001](0001-core-and-ha.md). Chủ hệ thống chọn tự fence theo lease ngày 11/12/2026, trọng tài là **duketran-pc**, chạy bù n8n trong 6 giờ.

A, B và trọng tài mỗi máy giữ một phiếu. Mỗi voter chỉ cấp lease cho một máy tại một thời điểm. Lease có hiệu lực 15 giây kể từ lúc voter nhận yêu cầu. Máy giữ lease gia hạn mỗi 2 giây và tính hạn từ lúc gửi yêu cầu trừ 1 giây. Nó tự kill PostgreSQL khi còn 4 giây. Một timer systemd độc lập kill PostgreSQL primary nếu bản ghi lease đã hết, kể cả khi agent treo hoặc đã dừng.

Standby chỉ promote khi đã nhận WAL trong 60 giây gần nhất và có đa số phiếu cho epoch mới. Mỗi voter chỉ cấp khi lease cũ của nó đã hết ít nhất 3 giây và máy giữ cũ không gia hạn trong 20 giây. Voter khởi động lại không đổi máy giữ trong 18 giây đầu. Máy bị thay sẽ thấy đa số voter báo epoch mới hơn, rồi ghi dấu `fenced` và chờ rejoin thủ công. Container PostgreSQL chuyển sang `restart=no`, nên chỉ agent khởi động nó.

Trọng tài tắt thì A vẫn ghi với phiếu của A và B, còn B không tự tiếp quản. Đứt riêng đường A–B thì A vẫn ghi nhờ phiếu trọng tài. Replication vẫn là async: tiếp quản có thể mất phần WAL chưa sang B. Agent ghi LSN flush cuối mà A báo và LSN replay của B để đo RPO. Lượt n8n dùng sổ lượt theo mốc và khóa idempotency, xem [runbook lịch n8n](../runbooks/n8n-schedule.md).

Tự tiếp quản tắt (`takeover: false`) cho đến khi diễn tập đạt. Chuyển quyền ghi có kế hoạch trong Hạ tầng vẫn dùng quy trình cũ, chỉ thêm bước chờ lease trước `pg_promote`.
