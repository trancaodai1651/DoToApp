# Thành phần phụ thuộc

Node.js 24 chạy ESM và node:sqlite tại edge. pg 8.16.3 truy cập PostgreSQL, mqtt 5.14.1 nhận MQTT TLS, ws 8.18.3 phục vụ WebSocket. Chưa phát sinh lockfile tại máy thực thi. Cần xác minh npm install, rà soát cảnh báo và khóa dependency bắc cầu trước phát hành.

Hạ tầng dự kiến dùng PostgreSQL 17 Alpine, nginx-unprivileged, Docker Compose, Bash, systemd, Tailscale và cloudflared có token-file. Các thẻ container chưa cố định digest. Phục hồi edge cần Python 3 và SQLite. Không cần GPU để thu telemetry.
