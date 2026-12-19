# Luồng xử lý Print Farm

## Kiến trúc hệ thống

```mermaid
flowchart TD
  Web[Dashboard] --> Central[API và WS]
  Central --> DB[(PostgreSQL)]
  Edge[Gateway LAN] -->|Mẫu và ảnh| Central
  Edge --> Q[(SQLite)]
  A1[MQTT] --> Edge
  FF[HTTP] --> Edge
```

## Bố trí triển khai dự kiến

```mermaid
flowchart TD
  Access[Access và tunnel] --> Proxy[Proxy loopback 01]
  Proxy --> API[Central 01]
  API --> DB[(DB nội bộ)]
  Edge[Edge 02] -->|Tailscale| API
  Edge --> LAN[LAN máy in]
```

## MVC

```mermaid
flowchart TD
  View --> Controller
  Controller --> Auth{Có phiên và quyền}
  Auth -->|Có| Service
  Auth -->|Không| Deny[Từ chối]
  Service --> Repository
  Repository --> DB[(Dữ liệu)]
```

## Quan hệ dữ liệu

```mermaid
erDiagram
  PRINTERS ||--o{ EVENTS : records
  PRINTERS ||--o{ MAINTENANCE : schedules
  SPOOLS ||--o{ BATCHES : supplies
```

## Giao tiếp máy in

```mermaid
sequenceDiagram
  participant P as Máy in
  participant E as Edge
  participant Q as SQLite
  participant C as Central
  P->>E: Report hoặc phản hồi detail
  E->>Q: Lưu UUID và mẫu
  E->>C: POST ingest
  C-->>E: UUID đã ghi
  E->>Q: Loại mẫu đã nhận ACK
```

## Thực thi lệnh trong phòng thử

```mermaid
flowchart TD
  Input[Yêu cầu] --> Real{Máy thật}
  Real -->|Có| Stop[Từ chối và ghi audit]
  Real -->|Không| Check{Quyền, job, epoch, TTL, khóa, ID}
  Check -->|Sai| StopLab[Từ chối trong lab]
  Check -->|Đúng| Ack{Có ACK}
  Ack -->|Không| Unknown[Giữ trạng thái]
  Ack -->|Có| Log[Ghi kết quả]
```

## Phân phối hình ảnh

```mermaid
sequenceDiagram
  participant V as Viewer
  participant C as Central
  participant E as Edge
  participant F as Camera
  V->>C: GET camera theo quyền
  C-->>E: Danh sách cần ảnh qua ACK
  E->>F: Dùng chung một luồng
  F-->>E: MJPEG
  E->>C: JPEG mới
  V->>C: Yêu cầu tiếp
  C-->>V: JPEG hoặc chờ
```

## Quy tắc phát hiện

```mermaid
flowchart TD
  T[Telemetry] --> M[Monitor tại edge]
  M --> Flags[Cờ trên dashboard]
  Fixture[Tín hiệu thử] --> Check{Đủ ngưỡng liên tiếp}
  Check -->|Có| P{Có quyền thử Pause}
  P -->|Có| Ask[Đề xuất trong lab]
  P -->|Không| Warn[Cảnh báo]
  Check -->|Không| Wait[Đợi dữ liệu]
```

## Chọn worker trước khi xếp việc

```mermaid
flowchart TD
  Upload[Metadata] --> Test{Tệp và profile hợp lệ}
  Test -->|Không| Reject[Từ chối]
  Test -->|Có| Capacity{Đủ RAM và worker đã xác minh}
  Capacity -->|Không| Hold[Chờ]
  Capacity -->|Có| Pick[Chọn ứng viên]
  Pick -.-> Queue[Queue chưa triển khai]
```

## Sự cố và khôi phục

```mermaid
flowchart TD
  Down{Mất nút nào}
  Down -->|01| Local[Ghi outbox 02]
  Down -->|02| Offline[Đánh dấu mất liên lạc]
  Local --> Restored{01 phục hồi}
  Restored -->|Có| Replay[Đồng bộ UUID]
  Restored -->|Không| Manual[Cô lập và phục hồi thủ công]
  Offline --> LAN[Kiểm tra LAN tại xưởng]
```
