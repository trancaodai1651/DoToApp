# Lease ghi PostgreSQL và tự tiếp quản

Quyết định và thông số nằm ở [0002](../decisions/0002-write-lease.md). Mã nguồn ở `infra/postgres-ha/ha_lease.py`, kiểm thử mô phỏng ở `test_ha_lease.py` (`python3 -m unittest test_ha_lease` trong thư mục đó).

## Thành phần

- `doto-ha-agent.service` (root) chạy trên A và B. Agent vừa là voter (cổng TCP 55480 trên địa chỉ Tailscale), vừa giữ hoặc xin lease, khởi động PostgreSQL theo lease, promote standby khi được phép và bật n8n sau khi máy này thành writer.
- `doto-ha-guard.timer` chạy mỗi 2 giây và kill container `doto-pg-ha` dạng primary khi `/run/doto-ha/lease.json` đã hết hạn. Guard ghi `cgroup.kill` nên không phụ thuộc Docker daemon.
- Trọng tài trên duketran-pc chạy `ha_lease.py witness` qua tác vụ Windows **DotoHA Witness** (SYSTEM, khởi động cùng máy). Cần Python 3.11 trở lên.
- Trạng thái bền: `/var/lib/doto-ha/voter.json` (epoch và máy giữ), `%ProgramData%\DotoHA\state\voter.json` trên trọng tài. Lease đang hiệu lực chỉ nằm trong `/run`, nên mất khi khởi động lại máy.

## Cài đặt

1. Tạo một khóa chung 32 byte (`python3 -c "import secrets;print(secrets.token_hex(32))"`) và ba tệp cấu hình theo `infra/postgres-ha/lease.example.json`, mỗi máy một tệp với `node`, `listen` và hai `peers` của máy đó. Giữ khóa và địa chỉ ngoài repo. Để `takeover` là `false`.
2. Trên duketran-pc, mở PowerShell quyền quản trị trong thư mục `infra/postgres-ha` và chạy `.\install-witness.ps1 -Config <tệp>`. Script tạo tác vụ và mở cổng 55480 cho dải Tailscale.
3. Trên **B** trước, rồi tới **A**: `sudo bash install-lease.sh <tệp>`. Script cài agent, đặt container PostgreSQL sang `restart=no`, chờ epoch đầu tiên rồi mới bật guard. Primary hiện có được giữ nguyên trong lúc chưa có epoch nào.
4. Chạy `sudo /usr/local/libexec/doto-ha-lease status` trên hai máy và `infra/postgres-ha/drill-observe.sh` từ máy quản trị. Kết quả cần là A giữ epoch 1 và một writer.
5. Diễn tập theo [runbook](n8n-failover-drill.md) với `takeover: true` trên B. Đổi `takeover` bằng cách chạy lại `install-lease.sh` với cấu hình mới.

## Vận hành

- Chuyển quyền ghi có kế hoạch trong Hạ tầng: thao tác `fence` ghi dấu `fenced`, agent máy cũ trả lease. Thao tác `promote` tạo `/run/doto-ha/want-lease`, chờ tối đa 28 giây để agent máy đích giữ lease rồi mới `pg_promote`. Trước bước tạm dừng ghi vẫn phải dừng n8n trên máy ghi.
- Agent không khởi động hay promote PostgreSQL khi `pg-operation` đang giữ khóa `/run/doto-pg-ha.lock` hoặc khi còn dấu `fenced`.
- Khi `journalctl -u doto-ha-agent` báo `superseded`, máy này đã bị máy khác thay và dữ liệu có thể lệch timeline. Không xóa dấu `fenced` bằng tay. So LSN trong nhật ký để ghi nhận RPO, rồi chạy `rejoin` để dựng standby mới. Container và volume cũ được giữ lại để đối chiếu.
- Gỡ: `systemctl disable --now doto-ha-guard.timer doto-ha-agent.service`, rồi `docker update --restart=unless-stopped doto-pg-ha` trên máy đang ghi. Không gỡ guard khi agent còn chạy.
