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

