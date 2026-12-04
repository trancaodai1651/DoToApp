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
│   └── agents/
│       └── orchestrator.ts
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
- `server/agents/orchestrator.ts`: Bộ điều phối **Antigravity**, **Claude**, **Codex** thực thi yêu cầu người dùng theo quy trình 3 bước khép kín (Đọc bàn giao đầu phiên → Thực thi nghiệp vụ Marketing → Ghi bàn giao cuối phiên).

### Nhánh `src-tauri/` — Vỏ ứng dụng Desktop Windows & macOS Universal (Tauri v2)
- `src-tauri/Cargo.toml`: Tệp khai báo phụ thuộc Rust cho Tauri v2.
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
