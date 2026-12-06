# SƠ ĐỒ CẤU TRÚC TỪNG NHÁNH THƯ MỤC & CHỨC NĂNG TỪNG FILE (`DIRECTORY_MAP.md`)

> Tài liệu này liệt kê **đầy đủ từng nhánh thư mục nhỏ và chức năng cụ thể của từng file** trong dự án `DoToApp` để bất kỳ AI Agent nào (**Antigravity**, **Claude**, **Codex**) khi tiếp quản đều nắm rõ ngay mà không cần dò tìm mù quáng.
> **Quy tắc:** Khi thêm/xóa/đổi tên bất kỳ file nào, bắt buộc cập nhật file này và chạy `npm run agent:verify`.

---

## 1. Cây Thư Mục Tổng Thể

```text
DoToApp/
├── AGENTS.md
├── CLAUDE.md
├── README.md
├── index.html
├── package.json
├── package-lock.json
├── vite.config.ts
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── .gitignore
├── .oxlintrc.json
├── .antigravity/
│   └── instructions.md
├── .agent-memory/
│   ├── HANDOFF.md
│   ├── PROJECT_MEMORY.md
│   ├── DIRECTORY_MAP.md
│   ├── state.json
│   └── handoff-logs/
│       └── *.md
├── .github/
│   └── workflows/
│       └── build-universal.yml
├── scripts/
│   └── agent-session.mjs
├── public/
│   └── products/
│       ├── coffee-giftset.jpg
│       ├── skincare-serum.jpg
│       └── wireless-headphones.jpg
├── shared/
│   ├── types.ts
│   └── pricingEngine.ts
├── server/
│   ├── index.ts
│   ├── store.ts
│   ├── adapters/
│   │   ├── channelTypes.ts
│   │   ├── browserSessionAdapter.ts
│   │   └── officialApiSlots.ts
│   └── agents/        (v2.0: catalog, registry, handlers)
├── src-tauri/
│   ├── Cargo.toml
│   ├── build.rs
│   ├── tauri.conf.json
│   ├── capabilities/
│   │   └── default.json
│   └── src/
│       ├── lib.rs
│       └── main.rs
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── api/
    │   └── client.ts
    ├── data/
    │   └── seedData.ts
    ├── styles/
    │   ├── tokens.css
    │   ├── layout.css
    │   └── components.css
    └── components/
        ├── Sidebar.tsx
        ├── OverviewDashboard.tsx
        ├── AdsCampaignStudio.tsx
        ├── PricingOptimizerPanel.tsx
        ├── SocialOmnichannelHub.tsx
        ├── AiAgentWorkspace.tsx
        └── HandoffMemoryExplorer.tsx
```

---

## 2. Giải Thích Chi Tiết Chức Năng Từng Nhánh & Từng File

### Nhánh Gốc (`/`) — Cấu hình dự án & Cổng vào cho 3 AI Agent
- `AGENTS.md`: Quy tắc làm việc bắt buộc dành cho **OpenAI Codex** và các trình đa agent (yêu cầu đọc bàn giao đầu phiên & ghi bàn giao cuối phiên).
- `CLAUDE.md`: Tệp chỉ dẫn tự động nạp khi mở dự án bằng **Claude Code / Claude**, kết nối thẳng vào `.agent-memory/`.
- `README.md`: Hướng dẫn cài đặt, chạy bản Web, đóng gói Windows `.exe`/`.msi`, đóng gói macOS Universal `.dmg` và sử dụng hệ thống AI Agent.
- `index.html`: Trang HTML gốc nạp font tiếng Việt `Be Vietnam Pro` + `JetBrains Mono` và thẻ SEO chuẩn.
- `package.json`: Quản lý thư viện và các lệnh script (`dev:all`, `build`, `tauri:build:win`, `tauri:build:mac-universal`, `agent:start`, `agent:verify`, `agent:finish`).
- `package-lock.json`: Khóa phiên bản phụ thuộc npm đảm bảo đồng nhất trên mọi máy.
- `vite.config.ts`: Cấu hình Vite cho cả Web và Tauri v2, kèm proxy `/api` sang cổng `3001` của Automation Worker.
- `tsconfig.json`: Tệp tham chiếu cấu hình biên dịch TypeScript tổng.
- `tsconfig.app.json`: Cấu hình kiểm tra kiểu TypeScript cho giao diện `src/` và thư mục `shared/`.
- `tsconfig.node.json`: Cấu hình kiểm tra kiểu TypeScript cho môi trường Node (`vite.config.ts`, `server/`).
- `.gitignore`: Loại trừ `node_modules/`, `dist/`, `src-tauri/target/` khỏi Git.
- `.oxlintrc.json`: Cấu hình trình kiểm tra mã nguồn nhanh Oxlint.

### Nhánh `.antigravity/` — Cấu hình chuyên biệt cho Antigravity
- `.antigravity/instructions.md`: Bộ quy tắc bắt buộc khi mở dự án bằng **Antigravity** để đồng bộ hoàn toàn với Claude và Codex.

### Nhánh `.agent-memory/` — Bộ nhớ chung & Hệ thống bàn giao liên phiên
- `.agent-memory/HANDOFF.md`: **Tệp quan trọng số 1 khi chuyển đổi Agent** — lưu trạng thái phiên vừa chạy xong, danh sách việc đã hoàn tất, việc đang dở và chỉ dẫn cụ thể cho Agent kế tiếp.
- `.agent-memory/PROJECT_MEMORY.md`: Bộ nhớ kiến trúc cốt lõi giải thích mô hình Dual-Adapter, thuật toán tính giá bán có lời và lộ trình các tính năng sắp ra mắt.
- `.agent-memory/DIRECTORY_MAP.md`: Chính là tệp này — bản đồ tra cứu chức năng của từng thư mục con và từng file trong toàn bộ dự án.
- `.agent-memory/state.json`: Dữ liệu bền vững lưu chiến dịch Ads, sản phẩm, bài đăng MXH, tin nhắn/bình luận khách hàng và lịch sử chạy Agent.
- `.agent-memory/handoff-logs/`: Thư mục lưu trữ toàn bộ lịch sử bàn giao theo thời gian thực (`YYYY-MM-DDTHH-mm-ss_<agent>.md`).

### Nhánh `.github/workflows/` — Đóng gói tự động Đa nền tảng
- `.github/workflows/build-universal.yml`: Pipeline GitHub Actions tự động đóng gói 3 bản phát hành: Web (`dist`), Windows x64 (`.exe`/`.msi`) và **macOS Universal** (`--target universal-apple-darwin` chạy mượt trên cả Mac chip M và Mac chip Intel).

### Nhánh `scripts/` — Công cụ CLI cưỡng chế quy trình bàn giao AI
- `scripts/agent-session.mjs`: Công cụ dòng lệnh Node.js hỗ trợ 3 chế độ:
  - `start`: Đọc và tóm tắt `HANDOFF.md` + kiểm tra tính khớp của `DIRECTORY_MAP.md` trước khi Agent bắt đầu làm việc.
  - `verify`: Quét toàn bộ file mã nguồn trong repo để đảm bảo không có file nào bị bỏ sót chưa giải thích chức năng trong `DIRECTORY_MAP.md`.
  - `finish`: Xuất biên bản bàn giao mới vào `HANDOFF.md` và ghi bản lưu vào `.agent-memory/handoff-logs/` trước khi kết thúc phiên.

### Nhánh `public/products/` — Tài sản hình ảnh sản phẩm mẫu thực tế
- `public/products/coffee-giftset.jpg`: Ảnh chụp studio Bộ quà Cà phê Đà Lạt Arabica & Phin gốm.
- `public/products/skincare-serum.jpg`: Ảnh chụp studio Tinh chất rau má Centella Botanica 30ml.
- `public/products/wireless-headphones.jpg`: Ảnh chụp studio Tai nghe không dây chống ồn Aura Studio.

### Nhánh `shared/` — Mô hình dữ liệu & Toán học dùng chung
- `shared/types.ts`: Toàn bộ interface TypeScript dùng chung xuyên suốt Frontend, Backend, Adapter và AI Agent.
- `shared/pricingEngine.ts`: Bộ máy tính toán tối ưu chi phí quảng cáo (CPC, CTR, CVR, CPA, ROAS hòa vốn) và đề xuất 3 mức giá bán đảm bảo luôn có lãi ròng sau khi trừ chi phí Ads mà vẫn thu hút lượt truy cập & đơn hàng.
- `shared/productAssets.ts`: Các ảnh chụp sản phẩm studio độ phân giải Retina nhúng sẵn giúp hiển thị tức thời không độ trễ trên cả Web, Windows và macOS Universal.

### Nhánh `server/` — Tiến trình Tự động hóa & Điều phối AI Agent
- `server/index.ts`: Máy chủ Express cung cấp REST API cho giao diện Web và đóng vai trò Worker cục bộ cho bản Tauri Desktop.
- `server/store.ts`: Quản lý đọc/ghi `state.json` và đồng bộ hai chiều với các tệp Markdown trong `.agent-memory/`.
- `server/adapters/channelTypes.ts`: Khai báo chuẩn giao tiếp `IAdsChannelAdapter` và `ISocialChannelAdapter` cho kiến trúc Dual-Adapter.
- `server/adapters/browserSessionAdapter.ts`: Bộ thực thi **không cần API chính thống** — điều khiển phiên trình duyệt đã đăng nhập của người dùng (hoặc chế độ Sandbox) để chạy Ads trên `Facebook`, `Shopee`, `TikTok` và quản trị bài đăng/comment/tin nhắn trên `Facebook`, `YouTube`, `Threads`, `Instagram`, `TikTok`.
- `server/adapters/officialApiSlots.ts`: Khung chờ tích hợp **Official API** sau này, đã viết sẵn hàm ánh xạ dữ liệu sang định dạng JSON chuẩn của Meta Graph API, Shopee Open Platform, TikTok Business API, YouTube Data API, Threads API và Instagram Graph API.

### Nhánh `src-tauri/` — Vỏ ứng dụng Desktop Windows & macOS Universal (Tauri v2)
- `src-tauri/Cargo.toml`: Tệp khai báo phụ thuộc Rust cho Tauri v2.
- `src-tauri/Cargo.lock`: Khóa phiên bản crate Rust (sinh bởi cargo) để bản build Windows và macOS Universal tái lập được.
- `src-tauri/build.rs`: Kịch bản tiền biên dịch của Tauri.
- `src-tauri/tauri.conf.json`: Cấu hình cửa sổ ứng dụng, định danh gói `com.dotoapp.omnigrowth` và thiết lập xuất bộ cài Windows (`nsis`, `msi`) + macOS Universal (`dmg`, `app`).
- `src-tauri/icons/`: Bộ biểu tượng ứng dụng chuẩn hóa (`icon.ico` cho Windows, `icon.icns` cho macOS Universal và các độ phân giải PNG).
- `src-tauri/capabilities/default.json`: Khai báo quyền truy cập an toàn cho cửa sổ chính trên Tauri v2.
- `src-tauri/src/lib.rs`: Cung cấp Tauri command `get_desktop_runtime_info` trả về hệ điều hành & kiến trúc chip thực tế cho giao diện.
- `src-tauri/src/main.rs`: Điểm khởi chạy nhị phân của ứng dụng Desktop trên Windows và macOS.

### Nhánh `src/` — Giao diện người dùng đa nền tảng (React + TypeScript + Vanilla CSS)
- `src/main.tsx`: Khởi tạo cây React và nạp hệ thống CSS nền tảng.
- `src/App.tsx`: Khung điều hướng chính kết nối toàn bộ 6 phân hệ, phát hiện môi trường chạy (Web hay Tauri Desktop) và đồng bộ dữ liệu thời gian thực.
- `src/api/client.ts`: Các hàm gọi REST API tới `server/` kèm cơ chế tự động dự phòng (fallback) để giao diện vẫn hoạt động mượt ngay cả khi mở bản Web tĩnh độc lập.
- `src/data/seedData.ts`: Kho dữ liệu khởi tạo mẫu gồm danh mục tính năng Đang có & Sắp ra mắt, 3 sản phẩm thực tế, chiến dịch mẫu, bài đăng 5 MXH, hội thoại khách hàng và hồ sơ 3 AI Agent.
- `src/styles/tokens.css`: Khai báo biến màu sắc hài hòa (Warm Alabaster, Graphite Slate, Terracotta, Forest Jade), cỡ chữ và đổ bóng tinh tế bằng Vanilla CSS thuần.
- `src/styles/layout.css`: Định dạng khung App Shell, thanh Sidebar bên trái, thanh trạng thái Topbar và hệ thống lưới đáp ứng đa kích thước màn hình.
- `src/styles/components.css`: Định kiểu cho thẻ KPI, bản đồ ghim bán kính tương tác, bảng dữ liệu, thẻ đề xuất giá, hộp thư hợp nhất và khung đọc Markdown.
- `src/components/Sidebar.tsx`: Thanh menu dọc phân tách rõ các tính năng đang hoạt động, danh sách tính năng sắp ra mắt và Agent bàn giao gần nhất.
- `src/components/OverviewDashboard.tsx`: Trang tổng quan hệ sinh thái hiển thị KPI doanh thu/lợi nhuận ròng, các phân hệ hiện có, lộ trình 5 tính năng sắp ra mắt và bảng trạng thái Dual-Adapter.
- `src/components/AdsCampaignStudio.tsx`: Trình thiết lập & chạy quảng cáo trên **Facebook, Shopee, TikTok** với bộ lọc lứa tuổi, giới tính, khu vực, thiết bị và **bản đồ ghim tọa độ chọn khoảng cách bán kính (km)** liên kết trực tiếp với giá bán tối ưu.
- `src/components/PricingOptimizerPanel.tsx`: Bảng tính toán tối ưu chi phí chạy quảng cáo và đề xuất 3 mức giá thành bán đảm bảo sau khi trừ quảng cáo vẫn có lời ròng nhưng vẫn thu hút lượng truy cập và lượng mua hàng.
- `src/components/SocialOmnichannelHub.tsx`: Trung tâm đăng bài, quản lý bài đăng, trả lời Comment và trả lời Tin nhắn (DM) tập trung cho 5 nền tảng **Facebook, YouTube, Threads, Instagram, TikTok**.
- `src/components/AiAgentWorkspace.tsx`: Màn hình điều khiển trực tiếp 3 AI Agent (**Antigravity**, **Claude**, **Codex**) thực hiện tự động các yêu cầu Marketing kèm nhật ký kiểm chứng bàn giao đầu/cuối phiên.
- `src/components/HandoffMemoryExplorer.tsx`: Trình duyệt trực quan cho phép tra cứu từng file trong `DIRECTORY_MAP.md`, đọc `HANDOFF.md`, `PROJECT_MEMORY.md` và bấm nút xuất biên bản bàn giao mới ngay trên giao diện.

---

## 3. Cập nhật v1.1.0 — Tự động hóa trình duyệt, hàng đợi job & kho đa sàn

### Nhánh `server/paths.ts` — Đường dẫn dữ liệu worker
- `server/paths.ts`: Xác định `ROOT_DIR`, `DATA_DIR` (lấy từ `DOTO_DATA_DIR`, Desktop đặt bằng thư mục app-data), `RUNTIME_DIR` (`.doto-data/`), `PROFILES_DIR` (`browser-profiles/`) và `MEMORY_DIR` (`.agent-memory/`).

### Nhánh `server/browser/` — Phiên trình duyệt thật (Chrome/Edge, không lưu mật khẩu)
- `server/browser/accounts.ts`: Danh sách 7 tài khoản (`facebook`, `instagram`, `threads`, `youtube`, `tiktok`, `shopee`, `tiktok_shop`), URL đăng nhập, URL đọc cookie và tên cookie phiên (heuristic).
- `server/browser/session.ts`: Chọn trình duyệt (`DOTO_CHROME_PATH` → Chrome/Edge đã cài → Chromium Playwright), mở cửa sổ đăng nhập (`openLoginWindow`), kiểm tra phiên bằng cookie (`checkSession`), cấp profile cho job (`withAccountPage`), và `friendlyError` để làm sạch thông báo lỗi.
- `server/browser/steps.ts`: DSL kịch bản theo bước (`goto`, `fill`, `click`, `select`, `upload`, `expectText`, `press`, `wait`), thay biến `{{...}}`, bỏ qua bước có `when`, và `guardPage` ném `NeedsHumanError` khi gặp URL checkpoint/xác minh hoặc trang đăng nhập.
- `server/browser/steps.test.ts`: Kiểm thử bộ thực thi trên trang HTML cục bộ bằng Chromium thật (tự bỏ qua nếu máy không có trình duyệt).
- `server/browser/recipes.ts`: Công thức cho `publish_post`, `run_ads` (chỉ điền nháp trừ khi `autoPublish`), `add_product`, `update_product`, `sync_stock` trên Shopee và TikTok Shop. Selector CHƯA được kiểm thử trên tài khoản thật.

### Nhánh `server/jobs/` — Hàng đợi tác vụ trình duyệt
- `server/jobs/queue.ts`: Hàng đợi chạy tuần tự (`enqueueAutomationJob`, `retryAutomationJob`, `kickQueue`). Trạng thái: `queued` → `running` → `succeeded` / `failed` / `needs_human`. Lỗi thường được thử lại sau 30 giây tối đa 3 lần. Job của tài khoản có cửa sổ đăng nhập đang mở sẽ chờ. Số lượng sync luôn đọc lại tồn kho lúc chạy.

### Nhánh `server/sync/` — Đồng bộ sản phẩm & tồn kho đa sàn
- `server/sync/inventory.ts`: Hàm thuần không I/O: `computeAvailableQuantity` (floor(onHand × tỉ lệ %)), `ensureListingsForProduct`, `planProductSync` (add/update), `applyStockDelta` (nhập/xuất/bán và gộp job `sync_stock`), `markJobSucceeded`, `markJobFailed`.
- `server/sync/inventory.test.ts`: 13 ca kiểm thử cho engine (gộp job, không xếp trùng, job đang chạy, bán trên một sàn, tỉ lệ phân bổ).

### Nhánh `server/routes/` — REST cho tự động hóa
- `server/routes/automation.ts`: `GET /api/browser/accounts`, `POST|DELETE /api/browser/accounts/:id/login-window`, `POST /api/browser/accounts/:id/check`, `POST /api/browser/install-chromium`, `GET /api/jobs`, `POST /api/jobs/:id/retry`, `GET /api/inventory`, `POST /api/products`, `PATCH /api/products/:id`, `POST /api/inventory/:productId/adjust`, `POST /api/inventory/:productId/sale`, `POST /api/inventory/listings/:listingId/allocation`.

### Nhánh `src/components/` — giao diện tự động hóa (mới)
- `src/components/BrowserAccountsPanel.tsx`: Tab "Tài khoản & Trình duyệt": thẻ 7 tài khoản (mở đăng nhập, kiểm tra phiên, đóng cửa sổ), cảnh báo thiếu Chrome/Edge kèm nút cài Chromium, và hàng đợi job có nhật ký và nút thử lại.
- `src/components/InventorySyncPanel.tsx`: Tab "Kho & Đồng bộ sàn": bảng sản phẩm × Shopee × TikTok Shop, nhập/xuất kho, ghi nhận bán theo sàn, tỉ lệ hiển thị, form thêm sản phẩm và nhật ký đồng bộ tồn kho.

### Thay đổi trong các file cũ
- `server/store.ts`: Thêm `jobs`, `listings`, `stockEvents` vào state; `migrateState` cho state v1.0.0; `mutateState` và `persistState` để mọi ghi trạng thái đi qua một chỗ.
- `server/adapters/browserSessionAdapter.ts`: Chế độ `browser_session` xếp job thật; `sandbox_sim` vẫn mô phỏng; trả lời comment/DM trả `ok: false` (chưa tự động hóa) thay vì báo thành công giả.
- `server/index.ts`: Gắn router tự động hóa, ghi state qua `mutateState` sau các `await`, đánh thức hàng đợi mỗi 15 giây.
- `shared/types.ts`: Thêm `BrowserAccountId`, `BrowserAccountStatus`, `AutomationJob`, `ChannelListing`, `StockSyncEvent`, `CommerceChannel`; `ProductItem.stockOnHand`; `AdsCampaign.autoPublish`.
- `src/api/client.ts`: `apiUrl()` trỏ về `http://127.0.0.1:3001` khi chạy trong Tauri; thêm các hàm gọi tài khoản, hàng đợi, sản phẩm và tồn kho.
- `src/App.tsx`, `src/components/Sidebar.tsx`: Hai tab mới, poll tài khoản/hàng đợi/tồn kho mỗi 3 giây khi có worker.
- `src/components/AdsCampaignStudio.tsx`: Công tắc "Tự bấm Publish" (mặc định tắt).
- `src/styles/components.css`: Class cho lưới tài khoản, bảng listing, form và nhật ký.
- `src-tauri/src/lib.rs`: Bản release khởi động worker (Node đóng gói sẵn) với `DOTO_DATA_DIR` là thư mục app-data, ghi log vào `worker.log`, tắt worker khi thoát.
- `src-tauri/tauri.conf.json`: `bundle.resources` đưa `resources/worker/` vào installer; version `1.1.0`.
- `scripts/agent-session.mjs`: Bỏ qua `.doto-data/` và các tệp sinh ra trong `src-tauri/resources/worker/` (trừ README).
- `.github/workflows/build-universal.yml`: Bước đóng gói worker trước `tauri-action`; macOS gộp Node x64 + arm64 bằng `lipo` và ký ad-hoc lại; chạy `npm test` ở job web.

### Nhánh `scripts/` — bổ sung
- `scripts/build-worker.mjs`: Bundle `server/index.ts` bằng esbuild thành `src-tauri/resources/worker/server.mjs`, copy `playwright-core`, `public/products` và binary Node (`--node-binary=` để chỉ định binary khác).

### Nhánh `src-tauri/resources/worker/` — Worker đóng gói cho Desktop (sinh ra, không commit)
- `src-tauri/resources/worker/README.md`: Ghi chú thư mục; các tệp `server.mjs`, `bin/`, `node_modules/`, `public/` do `scripts/build-worker.mjs` sinh ra và đã nằm trong `.gitignore`.

## 4. Cập nhật v2.0.0-alpha.1 — Runtime đa agent

Bộ điều phối mô phỏng `server/agents/orchestrator.ts` đã bị xóa; `/api/agents/execute` nay giao việc cho AI Manager thật.

### 10. Runtime Đa Agent (shared/contracts)
- `shared/contracts/tasks.ts`: Hợp đồng task dùng chung: 16 trạng thái, bảng chuyển trạng thái hợp lệ, TaskContract, quyền hạn, hành động cần phê duyệt.
- `shared/contracts/agents.ts`: Kiểu AgentManifest/AgentRecord/AgentRuntimeStatus và mức độ sẵn sàng active/experimental/planned.

### 11. Lõi Runtime (server/core)
- `server/core/db.ts`: SQLite tích hợp Node (node:sqlite, WAL), migrations đánh số, transaction lồng bằng savepoint.
- `server/core/taskStore.ts`: Repository task: tạo (idempotency key), chuyển trạng thái có kiểm tra + optimistic concurrency, dependency, checkpoint.
- `server/core/scheduler.ts`: Task Scheduler: queue riêng mỗi agent, giới hạn toàn cục/agent/provider, DAG, phê duyệt, quota, RAM, khóa, retry backoff, circuit breaker, cancel/pause/resume, khôi phục sau crash.
- `server/core/supervisor.ts`: Chạy tiến trình con bằng argv (không shell), process group riêng; hủy chỉ cây tiến trình của task; timeout, heartbeat, đo RAM/CPU.
- `server/core/workspace.ts`: Workspace riêng theo project/agent/task và kiểm tra realpath chặn path traversal, symlink và truy cập chéo agent.
- `server/core/locks.ts`: Resource Lock Manager: khóa có lease/heartbeat trong SQLite, lấy tất cả-hoặc-không, tự hết hạn sau crash.
- `server/core/events.ts`: Event bus ghi sự kiện có id tăng dần (replay cho SSE) và audit log.
- `server/core/approvals.ts`: Approval Center: yêu cầu/duyệt/từ chối hành động nhạy cảm (push, đăng bài, ads, chi tiền, in...).
- `server/core/resources.ts`: Nhận diện phần cứng (CPU, RAM, ổ đĩa, GPU/VRAM từ công cụ OS) và 3 chế độ hiệu năng Light/Balanced/Max.
- `server/core/settings.ts`: Cài đặt key/value của runtime trong SQLite (không chứa secret).
- `server/core/worktrees.ts`: Git worktree + branch agent/<role>/<task> riêng cho agent lập trình; kiểm tra xung đột bằng git merge-tree.
- `server/core/core.test.ts`: Kiểm thử lõi: state machine, song song, retry, hủy đúng tiến trình, crash, khóa, DAG, phê duyệt, quota, khôi phục, path guard.

### 12. Agent Chuyên Biệt (server/agents)
- `server/agents/catalog.ts`: Danh mục ~80 agent chuyên biệt theo nhóm nghiệp vụ, mỗi agent ghi rõ maturity và lý do.
- `server/agents/registry.ts`: Agent Registry: seed catalog, override provider/model/effort/giới hạn, bật/tắt, clone, agent tùy chỉnh, export/import, trạng thái runtime.
- `server/agents/handlers.ts`: Handler deterministic: định giá, lợi nhuận, giá thành, ngân sách ads, dự báo ads, chạy ads/đăng bài qua trình duyệt, đồng bộ sàn, tồn kho, backup, git, build, báo cáo hệ thống.

### 13. AI Provider Runtime (server/providers)
- `server/providers/types.ts`: Interface chung ProviderAdapter (detect, auth, models, efforts, usage, capabilities, execute, health).
- `server/providers/executables.ts`: Tìm CLI không qua shell, đường dẫn tùy chỉnh, đọc --help/--version có cache, phân loại lỗi auth/quota.
- `server/providers/claudeCode.ts`: Adapter Claude Code: --print stream-json qua stdin, cờ theo --help thật, auth status, token từ log phiên cục bộ, rate limit qua statusline.
- `server/providers/codex.ts`: Adapter Codex: app-server JSON-RPC (model/list, account/rateLimits/read), exec --json, rate limit từ log phiên.
- `server/providers/antigravity.ts`: Adapter Antigravity: phát hiện CLI và lệnh con; chạy headless chỉ khi người dùng cấu hình, còn lại Unsupported.
- `server/providers/index.ts`: Provider Gateway và handler chạy task bằng AI provider (phiên riêng mỗi task, worktree, prompt/kết quả trong workspace).
- `server/providers/state.ts`: Cache trạng thái/model/effort của provider cho router (TTL 10 phút).

### 14. AI Usage Monitor (server/usage)
- `server/usage/service.ts`: Theo dõi usage: quota chính thức vs token cục bộ, ngưỡng 70/85/95, đánh dấu hết quota, thống kê theo agent/project, snapshot.

### 15. AI Manager (server/orchestrator)
- `server/orchestrator/router.ts`: Router deterministic: chọn agent theo từ khóa, chia DAG, chọn provider/model/effort có lý do, kiểm tra kế hoạch.
- `server/orchestrator/manager.ts`: AI Manager Bot: lập kế hoạch (router hoặc AI provider), giao task con, tổng hợp, giao sửa có giới hạn, ghi bộ nhớ.

### 16. Bộ Nhớ Chung (server/memory)
- `server/memory/service.ts`: Memory service namespaced có version, lịch sử, che secret, tìm kiếm theo quyền, handoff riêng từng agent có khóa.

### 17. Hệ Thống (server/system)
- `server/system/backup.ts`: Backup repo bằng git (clone/update/snapshot, không xóa đích), kiểm tra ổ đĩa Windows, xác minh SHA.

### 09. Route Tự Động Hóa (server/routes)
- `server/routes/runtime.ts`: REST runtime: agent, task, AI Manager, phê duyệt, provider, usage, hệ thống, bộ nhớ, khóa, audit, SSE có replay.

### 05. Backend Worker & Sidecar (server)
- `server/runtime.ts`: Khởi động runtime: seed agent, đăng ký handler, scheduler, làm mới provider, polling usage, tắt êm.

### 18. Kiểm Thử (server/testing)
- `server/runtime.test.ts`: Kiểm thử tích hợp: adapter, router, Manager, bộ nhớ, backup và 10 bài kiểm thử đồng thời bắt buộc.
- `server/testing/harness.ts`: Môi trường test: DB/workspace tạm, CLI giả lập, scheduler thật.
- `server/testing/fakeClaude.mjs`: CLI Claude Code giả lập định dạng stream-json để test không tốn quota.
- `server/testing/fakeCodex.mjs`: CLI Codex giả lập exec --json và app-server JSON-RPC.

### 03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)
- `scripts/run-tests.mjs`: Chạy test server với DOTO_DATA_DIR tạm để không ghi vào dữ liệu thật.
- `scripts/backup-project.sh`: Backup mã nguồn kèm lịch sử Git (macOS/Linux), không xóa đích, snapshot khi đích có thay đổi.
- `scripts/backup-project.ps1`: Backup mã nguồn trên Windows (vd. E:\...), kiểm tra ổ đĩa, không xóa đích.
- `scripts/verify-backup.mjs`: Xác minh bản backup: trùng commit SHA, đủ file, không chứa thư mục nặng/secret.

## 5. Cập nhật v2.0.0-alpha.1 — Bảo mật, truy cập từ xa và 3D Printing Studio

### Bảo mật & truy cập từ xa
- `server/security/auth.ts`: Xác thực & phân quyền: scrypt, phiên cookie HttpOnly/SameSite, CSRF, mã ghép thiết bị, thu hồi thiết bị, token desktop cục bộ, RBAC Owner/Operator/Viewer, rate limit, security headers, allowlist origin.
- `server/security/secrets.ts`: Kho secret của hệ điều hành (Keychain / Credential Manager / Secret Service); không lưu plaintext.
- `server/security/security.test.ts`: Kiểm thử bảo mật HTTP: 401, setup chỉ từ máy host, CSRF, origin lạ, token desktop, viewer chỉ xem, thu hồi thiết bị, rate limit, path traversal.
- `server/net.ts`: Quản lý cổng lắng nghe: mặc định 127.0.0.1, bật LAN thì bind 0.0.0.0, bind lại khi đổi cấu hình.
- `server/integrations/remote.ts`: Tailscale (status, serve riêng tư, không Funnel) và Cloudflare Tunnel (profile, token trong kho secret, start/stop/logs).
- `server/routes/access.ts`: REST xác thực, ghép thiết bị, truy cập từ xa, QR, cài đặt host, backup, GitHub (status/actions/releases) và handler agent Mạng.

### 3D Printing Studio — server
- `server/printing/agentHandlers.ts`: Handler cho agent in 3D: chuyển đổi 3MF, map đầu in, so sánh thông số, chi phí in, slicing qua sidecar (báo lỗi rõ khi chưa có sidecar).
- `server/printing/agents.test.ts`: Kiểm thử agent in 3D chạy qua scheduler; file gốc giữ nguyên; slicing không giả lập.
- `server/printing/zip.ts`: Đọc ZIP an toàn (ZIP64, chặn Zip Slip, bomb, mã hóa, kiểm CRC) và ghi ZIP bằng fflate.
- `server/printing/xml.ts`: Bộ quét XML tối giản, không mở rộng entity.
- `server/printing/threemf/layout.ts`: Đường dẫn file trong 3MF BambuStudio và mẫu entry đã biết.
- `server/printing/threemf/mesh.ts`: Phân tích mesh: số đỉnh/tam giác, hash hình học, bounding box, cờ paint.
- `server/printing/threemf/transform.ts`: Toán transform 3MF (ghép, mô tả xoay/tỉ lệ, bounding box).
- `server/printing/threemf/reader.ts`: Phân loại 3MF (chuẩn/Bambu/Orca/G-code) và trích object, volume, plate, filament, settings, layer range, entry lạ.
- `server/printing/threemf/writer.ts`: Tạo 3MF mới cho máy Flashforge (bỏ G-code máy nguồn, kiểm biên, so sánh trước/sau).
- `server/printing/report.ts`: Xuất báo cáo tương thích dạng Markdown.
- `server/printing/settings/bambuConfigKeys.ts`: 721 khóa cấu hình thật của BambuStudio (sinh từ mã nguồn upstream).
- `server/printing/settings/classify.ts`: Phân nhóm khóa A Portable / B Calibrated / C Machine-specific / D Unsupported.
- `server/printing/settings/converter.ts`: So sánh thông số, hành động keep/target_default/auto/override, kẹp giới hạn máy, preset dùng chung.
- `server/printing/toolmap.ts`: Map filament sang đầu in T0–T3, quy tắc remap khi >4 màu, cảnh báo vật liệu.
- `server/printing/profiles/sources.ts`: Pin commit upstream của profile.
- `server/printing/profiles/resolver.ts`: Giải chuỗi inherits và ghi nguồn từng khóa.
- `server/printing/profiles/bambuCompat.ts`: Điều chỉnh profile OrcaSlicer để BambuStudio (DoTo Slicer) chạy được: khoá đầu in cho máy nhiều đầu, ooze prevention/prime tower, dịch G-code mẫu Snapmaker U1 (ghim hash bản gốc).
- `server/printing/profiles/targets.ts`: Định nghĩa máy đích Creator 5 / 5 Pro / Snapmaker U1 (đầu phun, process, filament theo từng máy; thông số có nguồn).
- `server/printing/profiles/export.ts`: Làm phẳng profile cho CLI BambuStudio.
- `server/printing/profiles/generate-vendor-module.ts`: Sinh module nhúng profile vendor.
- `server/printing/profiles/vendorFiles.generated.ts`: Profile vendor nhúng nguyên văn để bản worker esbuild đọc được.
- `server/printing/gcode/validator.ts`: Kiểm G-code tĩnh: biên máy, nhiệt độ, chuỗi T0–T3, lệnh nguy hiểm/lạ.
- `server/printing/cost.ts`: Tính giá thành bản in deterministic.
- `server/printing/presets.ts`: 7 preset dựng sẵn (chưa hiệu chuẩn) và kho preset JSON.
- `server/printing/slicer.ts`: Tìm sidecar BambuStudio, dựng argv CLI, job slice có timeout/hủy, mã thoát.
- `server/printing/devices/lock.ts`: Khóa máy in in-memory dạng lease.
- `server/printing/devices/types.ts`: Cổng phê duyệt cho thao tác vật lý trên máy in.
- `server/printing/devices/bambu.ts`: Adapter máy Bambu (mọi thao tác ở trạng thái planned).
- `server/printing/devices/flashforge.ts`: Adapter máy Flashforge (mọi thao tác ở trạng thái planned).
- `server/printing/devices/snapmaker.ts`: Adapter máy Snapmaker U1 (mọi thao tác ở trạng thái planned; ghi chú host_type/gcode_flavor từ profile).
- `server/printing/mesh/import.ts`: Nhập STL/OBJ và bọc thành 3MF chuẩn.
- `server/printing/preview.ts`: Dữ liệu mesh toạ độ thế giới cho xem trước 3D.
- `server/printing/projectStore.ts`: Lưu project in theo id; file gốc ghi một lần, chỉ đọc; kiểm tra id/tên file.
- `server/printing/routes.ts`: createPrintingRouter(): upload, phân tích, chuyển đổi, báo cáo, tool map, so sánh, G-code, chi phí, preset, máy in, slicer.
- `server/printing/testing/fixtures.ts`: Sinh fixture 3MF hợp lệ và ZIP độc hại cho test.
- `shared/printing/types.ts`: Kiểu dữ liệu in 3D dùng chung server/UI.

### 3D Printing Studio — giao diện
- `src/api/printing.ts`: Client typed cho /api/printing.
- `src/components/printing/PrintingStudio.tsx`: 3D Printing Studio: 12 tab.
- `src/components/printing/PrepareTab.tsx`: Tab Prepare: tải lên và phân tích.
- `src/components/printing/ProcessTab.tsx`: Tab Process: bảng so sánh thông số với 4 hành động mỗi dòng.
- `src/components/printing/ToolTabs.tsx`: Tab Tool Mapping, Filament, Printer.
- `src/components/printing/OperationsTabs.tsx`: Tab Calibration (planned), Device, Queue (kiểm G-code, slice thật), History.
- `src/components/printing/LibraryTabs.tsx`: Tab Cost và Preset.
- `src/components/printing/MeshPreview.tsx`: Xem trước 3D bằng three.js.
- `src/components/printing/format.ts`: Nhãn và định dạng hiển thị.
- `src/components/printing/printing.css`: CSS của module in 3D.

### Slicer sidecar, CI & tài liệu
- `engines/slicing/README.md`: Hướng dẫn build BambuStudio sidecar, thời gian, rủi ro, nghĩa vụ AGPL.
- `engines/slicing/upstream.json`: Pin tag/commit BambuStudio và OrcaSlicer.
- `engines/slicing/patches/series`: Danh sách bản vá áp lên BambuStudio theo thứ tự.
- `engines/slicing/patches/0002-doto-slicer-branding.patch`: Patch BambuStudio thành DoTo Slicer: tên hiển thị, thư mục dữ liệu riêng DoToSlicer, bundle id com.dotoapp.doto-slicer, URL scheme riêng, dòng ghi công AGPL trong About.
- `engines/slicing/patches/0003-more-than-two-extruders.patch`: Sửa GCodeWriter, Extruder và GCodeProcessor của BambuStudio (bảng theo đầu in cố định 2 phần tử: m_curr_filament_extruder, m_share_E, m_filament_id/m_last_filament_id/m_remaining_volume) để máy 4 đầu (Creator 5 / 5 Pro, Snapmaker U1) đổi đầu T2–T3 không ghi ngoài vùng nhớ.
- `engines/slicing/scripts/apply-patches.sh`: Áp bản vá sau khi kiểm commit.
- `engines/slicing/scripts/install-vendor-profiles.ts`: Cài vendor bundle Flashforge (Creator 5/5 Pro) và Snapmaker (U1, kèm bed STL/texture/cover) đã làm phẳng vào checkout BambuStudio.
- `engines/slicing/scripts/slicer-smoke.ts`: Kiểm chứng thật bản build DoTo Slicer trong CI: slice khối lập phương 1 đầu và 4 đầu cho Creator 5 / 5 Pro / Snapmaker U1, kiểm G-code, ghi báo cáo.
- `engines/slicing/scripts/write-source-notice.sh`: In SOURCE.txt (nguồn tương ứng AGPL-3.0) cho bản build DoTo Slicer.
- `engines/slicing/installer/doto-slicer.nsi`: Script NSIS tạo bộ cài Windows x64 DoTo Slicer (Program Files, Start Menu, gỡ cài đặt).
- `engines/slicing/scripts/apply-branding.sh`: Thay icon/logo Bambu Lab trong checkout BambuStudio bằng icon DoTo Slicer.
- `engines/slicing/branding/doto-slicer-1024.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-128.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-154.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-192-grayscale.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-192.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-256.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-32.png`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer-about.svg`: Banner hộp thoại About của DoTo Slicer (ghi "based on Bambu Studio · AGPL-3.0").
- `engines/slicing/branding/doto-slicer.icns`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer.ico`: Icon DoTo Slicer (sinh bởi make-icons.py).
- `engines/slicing/branding/doto-slicer.svg`: Logo vector DoTo Slicer (thay BambuStudio.svg/splash_logo.svg).
- `engines/slicing/branding/make-icons.py`: Script Pillow sinh icon DoTo Slicer (PNG/ICO/ICNS) cùng màu với icon DoToApp.
- `engines/slicing/scripts/make-universal-app.sh`: lipo mọi Mach-O thành universal, kiểm lipo -info, ký ad-hoc.
- `engines/slicing/scripts/extract-bambu-config-keys.mjs`: Sinh lại danh sách khóa cấu hình BambuStudio.
- `.github/workflows/build-slicer.yml`: CI build BambuStudio sidecar cho Windows x64 và macOS universal (dispatch/call).
- `docs/PRINTING_COMPATIBILITY.md`: Tài liệu tương thích in 3D: hành vi, nguồn dữ liệu, trạng thái.
- `THIRD_PARTY_NOTICES.md`: Thông báo bên thứ ba: OrcaSlicer, BambuStudio (AGPL-3.0, commit, file) và gói npm.

### Kiểm thử module in 3D
- `server/printing/cost.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/devices/devices.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/gcode/validator.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/mesh/import.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/presets.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/profiles/profiles.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/routes.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/settings/converter.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/slicer.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/threemf/reader.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/threemf/writer.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/toolmap.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/zip.test.ts`: kiểm thử tự động của module tương ứng.
- `server/printing/slicerSmoke.test.ts`: kiểm thử phần thuần của script kiểm chứng DoTo Slicer (STL khối lập phương, báo cáo).
- `server/printing/profiles/bambuCompat.test.ts`: kiểm thử profile xuất cho BambuStudio: chỉ dùng biến G-code BambuStudio có, đủ khoá đầu in, không bật đồng thời ooze prevention + prime tower.
- `server/printing/profiles/vendorBundle.test.ts`: kiểm thử kế hoạch cài vendor bundle Flashforge/Snapmaker cho DoTo Slicer.

### Profile vendor nhúng nguyên văn (OrcaSlicer main @ e20db29 — Snapmaker U1, AGPL-3.0, không sửa)
- `server/printing/profiles/vendor/orca-e20db29/LICENSE.txt`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PETG @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PETG HF @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PETG HF @base.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PETG-CF @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PETG-CF @base.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PLA @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PLA High Speed @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic PLA-CF @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/Generic TPU @System.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/base/fdm_filament_common.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/base/fdm_filament_pet.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/base/fdm_filament_pla.json`
- `server/printing/profiles/vendor/orca-e20db29/OrcaFilamentLibrary/filament/base/fdm_filament_tpu.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/Snapmaker U1_bed.stl`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/Snapmaker U1_cover.png`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/Snapmaker U1_texture.svg`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG @U1 0.2 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG HF @U1 0.2 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG HF @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG HF @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG HF @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG-CF @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG-CF @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PETG-CF @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA @U1 0.2 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA High Speed @U1 0.2 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA High Speed @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA High Speed @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA High Speed @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA-CF @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA-CF @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic PLA-CF @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic TPU @U1 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic TPU @U1 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Generic TPU @U1 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Snapmaker ABS @U1 base.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Snapmaker ABS @U1.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Snapmaker ASA @U1 base.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/Snapmaker ASA @U1.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/fdm_filament_abs.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/fdm_filament_asa.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/filament/fdm_filament_common.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1 (0.2 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1 (0.4 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1 (0.4+0.6 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1 (0.6 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1 (0.8 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/Snapmaker U1.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/fdm_U1.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/fdm_klipper.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/machine/fdm_toolchanger.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/0.10 Standard @Snapmaker U1 (0.2 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/0.20 Standard @Snapmaker U1 (0.4 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/0.20 Standard @Snapmaker U1 (0.4+0.6 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/0.30 Standard @Snapmaker U1 (0.6 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/0.40 Standard @Snapmaker U1 (0.8 nozzle).json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1_0.10_nozzle_0.2.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1_0.20.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1_0.30_nozzle_0.6.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1_0.40_nozzle_0.8.json`
- `server/printing/profiles/vendor/orca-e20db29/Snapmaker/process/fdm_process_U1_common.json`

### Profile vendor nhúng nguyên văn (OrcaSlicer PR 13259, AGPL-3.0, không sửa)
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge ABS Basic @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge ABS Basic @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge HS PETG @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge HS PETG @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge HS PLA @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge HS PLA @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PETG Pro @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PETG Pro @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PETG Transparent @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PETG Transparent @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PLA Basic @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge PLA Basic @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge TPU-95A @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Flashforge TPU-95A @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Generic PLA @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/filament/Generic PLA @FF C5P.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Adventurer 5M Pro 0.4 Nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 Pro 0.4 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 Pro 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 Pro 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5 Pro.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/Flashforge Creator 5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/fdm_adventurer5m_common.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/fdm_flashforge_common.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/machine/fdm_machine_common.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.12mm Standard @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.18mm Standard @FF C5 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.20mm Standard @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.20mm Standard @Flashforge AD5M Pro 0.4 Nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.24mm Standard @FF C5.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.30mm Standard @FF C5 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.32mm Standard @FF C5 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.42mm Standard @FF C5 0.6 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.48mm Standard @FF C5 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/0.4mm Standard @FF C5 0.8 nozzle.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/fdm_process_common.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/fdm_process_flashforge_0.20.json`
- `server/printing/profiles/vendor/orca-pr13259/Flashforge/process/fdm_process_flashforge_common.json`
- `server/printing/profiles/vendor/orca-pr13259/LICENSE.txt`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/Generic ABS @System.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/Generic PETG @System.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/Generic PETG HF @System.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/Generic PLA @System.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/Generic TPU @System.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/base/fdm_filament_abs.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/base/fdm_filament_common.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/base/fdm_filament_pet.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/base/fdm_filament_pla.json`
- `server/printing/profiles/vendor/orca-pr13259/OrcaFilamentLibrary/filament/base/fdm_filament_tpu.json`


## 6. Cập nhật v2.0.0-alpha.1 — CI/CD & phát hành

- `.github/workflows/build-universal.yml`: Pipeline phát hành: validate (lint, build, verify, test, cargo fmt/clippy) → security → slicer sidecar → desktop Windows/macOS Universal (kiểm lipo, chạy thử cài đặt) → web → GitHub Release prerelease kèm SHA256SUMS và xác minh tải về.
- `scripts/security-scan.mjs`: Quét secret trong file Git theo dõi và báo cáo giấy phép dependency production.
- `scripts/check-release-version.mjs`: Kiểm tag SemVer khớp package.json/tauri.conf/Cargo, chặn phát hành đè v1.0.0.
- `scripts/release-notes.mjs`: Sinh release notes từ SHA256SUMS, commit, link CI, trạng thái slicer và `docs/RELEASE_NOTES_BODY.md`.
- `docs/RELEASE_NOTES_BODY.md`: Nội dung cố định của release notes: tính năng, nền tảng, ma trận provider/agent/máy in, giới hạn, bảo mật, giấy phép.
- `src-tauri/resources/bambu-slicer/README.md`: Thư mục slicer sidecar trong bản cài (sinh khi build, không commit).

## 7. Cập nhật v2.0.0-alpha.1 — Dashboard v2 (React)

### Khung, API & tiện ích
- `src/App.tsx` (viết lại): Khung ứng dụng: cổng đăng nhập, định tuyến hash, menu nhóm, kết nối realtime, drawer task, mọi màn hình mới + giữ nguyên các phân hệ cũ.
- `src/api/client.ts` (mở rộng): `apiFetch`/`requestJson` dùng chung: Bearer token desktop hoặc cookie + X-CSRF-Token; `ApiError` phân biệt offline/401/403/unsupported.
- `src/api/types.ts`: Bản sao kiểu dữ liệu phản hồi của server cho giao diện.
- `src/api/runtime.ts`: Hàm gọi API runtime, AI Manager, phê duyệt, provider, usage, bộ nhớ, remote, backup, GitHub.
- `src/api/auth.ts`: Token cục bộ desktop, trạng thái đăng nhập, setup/login/ghép thiết bị, người dùng, thiết bị.
- `src/api/events.ts`: Kết nối SSE duy nhất (EventSource hoặc fetch kèm Authorization), tự kết nối lại có backoff, phát hiện host offline.
- `src/app/nav.ts`: 6 nhóm menu / 24 tab.
- `src/app/route.ts`: Định tuyến hash (`#/<tab>`, `#/pair?code=`).
- `src/i18n/dict.ts`: Từ điển vi/en (TypeScript bắt đủ khóa).
- `src/i18n/context.ts`: `useT()`, `useLang()`, `useTr(vi, en)`.
- `src/i18n/I18nProvider.tsx`: Lưu ngôn ngữ đã chọn.
- `src/lib/hooks.ts`: `useResource` (tải + làm mới theo sự kiện/chu kỳ), `useAction`, `useNow`, `useLiveTick`.
- `src/lib/storage.ts`: Đọc/ghi localStorage an toàn.
- `src/lib/theme.ts`: Chủ đề Sáng/Tối/Theo hệ thống.
- `src/lib/pwa.ts`: Đăng ký service worker (không dùng trong desktop).
- `src/ui/primitives.tsx`: Thành phần dùng chung (PageHeader, Panel, Badge, Modal, Drawer, Meter, KV, ảnh có xác thực…).
- `src/ui/status.ts`: Màu theo trạng thái task, mô tả lỗi.
- `src/styles/app-v2.css`: Chủ đề tối, menu thu gọn/drawer di động, style các màn hình mới, responsive.
- `public/manifest.webmanifest`: Manifest PWA.
- `public/sw.js`: Service worker chỉ cache khung giao diện, không cache /api.
- `e2e/run.mjs`: E2E Playwright: setup Owner, mọi màn hình, kế hoạch AI Manager, task chạy thật, theme/ngôn ngữ, viewport iPhone/Android/iPad.

### Màn hình
- `src/features/auth/authContext.ts`, `src/features/auth/AuthProvider.tsx`, `src/features/auth/AuthScreens.tsx`: Trạng thái đăng nhập, vai trò; màn Setup/Login/Ghép thiết bị.
- `src/features/manager/AiManagerScreen.tsx`: AI Manager: yêu cầu, 5 chế độ, xem kế hoạch kèm lý do, giao việc, cây tiến độ trực tiếp.
- `src/features/agents/AgentCenter.tsx`: Thẻ từng agent (maturity, provider/model/effort, số task, bước hiện tại, lỗi cuối), giao việc, cấu hình, bật/tắt, clone, export/import.
- `src/features/agents/AssignTaskModal.tsx`: Form giao task cho một agent.
- `src/features/tasks/TaskManager.tsx`, `src/features/tasks/TaskDetailDrawer.tsx`, `src/features/tasks/TaskBits.tsx`, `src/features/tasks/taskDrawerContext.ts`, `src/features/tasks/taskUtils.ts`: Bảng task 16 trạng thái, chi tiết + log trực tiếp, thao tác cancel/pause/resume/retry/reassign, tải artifact.
- `src/features/approvals/ApprovalsScreen.tsx`: Approval Center.
- `src/features/usage/AiUsageScreen.tsx`: Quota chính thức vs token cục bộ, đếm ngược reset, ngưỡng.
- `src/features/home/HomeOverview.tsx`: Tổng quan với widget ẩn/hiện/sắp xếp (lưu bố cục).
- `src/features/system/SystemMonitor.tsx`: CPU/RAM/ổ đĩa/GPU (Không khả dụng khi OS không cung cấp), runtime, khóa tài nguyên.
- `src/features/system/BackupScreen.tsx`: Cấu hình và chạy Backup Agent.
- `src/features/system/GithubScreen.tsx`: Repo, GitHub Actions, Releases.
- `src/features/remote/RemoteAccessScreen.tsx`: LAN, Tailscale Serve, Cloudflare Tunnel, mã ghép + QR, thiết bị.
- `src/features/memory/MemoryScreen.tsx`: Bộ nhớ chung theo namespace.
- `src/features/files/FileManager.tsx`: File kết quả theo task.
- `src/features/dev/DeveloperStudio.tsx`: Task lập trình và worktree/branch.
- `src/features/skills/SkillsLibrary.tsx`: Skill/tool theo agent (import skill: chưa triển khai).
- `src/features/settings/SettingsScreen.tsx`: Giao diện, ngôn ngữ, hiệu năng, host desktop, AI provider, người dùng.

## 8. Tài liệu v2
- `CHANGELOG.md`: Nhật ký thay đổi theo phiên bản.
- `docs/AGENT_ARCHITECTURE.md`: Kiến trúc runtime đa agent và bảng cô lập.
- `docs/AGENT_CAPABILITIES.md`: Ma trận 76 agent (sinh tự động từ catalog).
- `docs/CONCURRENCY_TEST_REPORT.md`: Kết quả 10 bài kiểm thử đồng thời và số liệu stress.
- `docs/SECURITY_REPORT.md`: Mô hình đe dọa, biện pháp, rủi ro còn lại.
- `docs/REMOTE_ACCESS_GUIDE.md`: Tailscale, Cloudflare, LAN, ghép thiết bị.
- `docs/INSTALLATION_GUIDE.md`: Cài đặt Windows/macOS, thiết lập provider.
- `docs/BACKUP_RESTORE_GUIDE.md`: Sao lưu/khôi phục mã nguồn.
- `docs/AUDIT_REPORT.md`: Audit baseline trước/sau nâng cấp.

- `docs/RELEASE_REPORT.md`: Báo cáo phát hành: link release, kết quả từng job CI, kiểm chứng slicing thật, file + SHA256.
- `docs/FINAL_DELIVERY_REPORT.md`: Báo cáo bàn giao cuối: trạng thái từng phase (DONE/PARTIAL/NOT VERIFIED/BLOCKED), kiểm thử, build & phát hành.
- `engines/slicing/patches/0001-boost-locale-source-group.patch`: Patch BambuStudio: thêm script `deps/Boost/DoToApp-locale-source-group.cmake` (chạy bằng `cmake -P` trong PATCH_COMMAND của Boost) bỏ các lệnh source_group của Boost.Locale gây lỗi cấu hình với CMake mới trên runner Windows.
