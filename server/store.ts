import fs from 'node:fs';
import path from 'node:path';
import type {
  AdsCampaign,
  AgentProviderId,
  AgentTaskRun,
  AutomationJob,
  ChannelListing,
  DirectoryEntryDoc,
  HandoffSnapshot,
  ProductItem,
  SocialInteractionItem,
  SocialPostItem,
  StockSyncEvent,
} from '../shared/types';
import {
  ADAPTER_SLOTS,
  AGENT_PROFILES,
  FEATURE_MODULES,
  INITIAL_AGENT_RUNS,
  INITIAL_CAMPAIGNS,
  INITIAL_INTERACTIONS,
  INITIAL_PRODUCTS,
  INITIAL_SOCIAL_POSTS,
} from '../src/data/seedData';
import { MEMORY_DIR } from './paths';
import { ensureListingsForProduct, type SyncState } from './sync/inventory';

const HANDOFF_LOGS_DIR = path.join(MEMORY_DIR, 'handoff-logs');
const STATE_FILE = path.join(MEMORY_DIR, 'state.json');
const HANDOFF_MD_FILE = path.join(MEMORY_DIR, 'HANDOFF.md');
const PROJECT_MEMORY_MD_FILE = path.join(MEMORY_DIR, 'PROJECT_MEMORY.md');
const DIRECTORY_MAP_MD_FILE = path.join(MEMORY_DIR, 'DIRECTORY_MAP.md');

export interface AppPersistentState {
  products: ProductItem[];
  campaigns: AdsCampaign[];
  socialPosts: SocialPostItem[];
  interactions: SocialInteractionItem[];
  agentRuns: AgentTaskRun[];
  /** Hàng đợi tác vụ trình duyệt (đăng bài, chạy ads, thêm/đồng bộ sản phẩm). */
  jobs: AutomationJob[];
  /** Trạng thái sản phẩm trên từng sàn thương mại điện tử. */
  listings: ChannelListing[];
  /** Nhật ký thay đổi tồn kho và số lượng đã đẩy lên sàn. */
  stockEvents: StockSyncEvent[];
  lastAgent: AgentProviderId;
  sessionTitle: string;
  completedItems: string[];
  inProgressItems: string[];
  nextStepsForNextAgent: string[];
  criticalWarnings: string[];
  lastUpdatedAt: string;
}

export const DIRECTORY_ENTRIES: DirectoryEntryDoc[] = [
  {
    path: 'AGENTS.md',
    kind: 'file',
    branchGroup: '01. Giao thức Khởi động AI Agent (Root)',
    responsibility: 'Quy tắc bắt buộc cho OpenAI Codex & Multi-Agent: đọc HANDOFF.md đầu phiên, cập nhật HANDOFF.md & DIRECTORY_MAP.md cuối phiên.',
    usedByAgents: true,
  },
  {
    path: 'CLAUDE.md',
    kind: 'file',
    branchGroup: '01. Giao thức Khởi động AI Agent (Root)',
    responsibility: 'Tệp cấu hình tự động nạp khi mở Claude Code: trỏ vào bộ nhớ chung dự án và quy trình bàn giao liên phiên.',
    usedByAgents: true,
  },
  {
    path: '.antigravity/instructions.md',
    kind: 'file',
    branchGroup: '01. Giao thức Khởi động AI Agent (Root)',
    responsibility: 'Chỉ dẫn chuyên biệt cho Antigravity Agent đảm bảo nối tiếp công việc mượt mà với Claude và Codex.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/',
    kind: 'directory',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'Thư mục trung tâm lưu trữ bộ nhớ kiến trúc, bản đồ thư mục/file, file bàn giao hiện hành và lịch sử bàn giao.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/HANDOFF.md',
    kind: 'file',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'File bàn giao công việc chính thức: Agent nào vào làm cũng PHẢI ĐỌC ĐẦU TIÊN và PHẢI GHI LẠI TRƯỚC KHI KẾT THÚC.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/PROJECT_MEMORY.md',
    kind: 'file',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'Bộ nhớ dài hạn của dự án: lưu kiến trúc Dual-Adapter, công thức tối ưu giá bán, quy ước UI và lộ trình mở rộng.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/DIRECTORY_MAP.md',
    kind: 'file',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'Sơ đồ giải thích từng nhánh thư mục nhỏ và chức năng cụ thể của từng file trong mã nguồn.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/state.json',
    kind: 'file',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'Cơ sở dữ liệu JSON đồng bộ chiến dịch Ads, bài đăng MXH, hội thoại khách hàng và nhật ký thực thi AI Agent.',
    usedByAgents: true,
  },
  {
    path: '.agent-memory/handoff-logs/',
    kind: 'directory',
    branchGroup: '02. Bộ Nhớ Chung & Bàn Giao (.agent-memory)',
    responsibility: 'Lưu trữ bản chụp bàn giao theo dấu thời gian mỗi khi Antigravity, Claude hoặc Codex hoàn thành một phiên.',
    usedByAgents: true,
  },
  {
    path: 'scripts/agent-session.mjs',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'CLI chạy đầu phiên (agent:start) và cuối phiên (agent:finish) để kiểm증 mọi file đều có trong DIRECTORY_MAP.md và ghi HANDOFF.md.',
    usedByAgents: true,
  },
  {
    path: 'shared/types.ts',
    kind: 'file',
    branchGroup: '04. Lõi Dùng Chung (shared)',
    responsibility: 'Định nghĩa toàn bộ kiểu TypeScript dùng chung cho Web, Tauri Desktop, Backend Worker và AI Agent.',
    usedByAgents: true,
  },
  {
    path: 'shared/pricingEngine.ts',
    kind: 'file',
    branchGroup: '04. Lõi Dùng Chung (shared)',
    responsibility: 'Thuật toán độ co giãn cầu & chi phí CPA đề xuất 3 mức giá bán đảm bảo luôn có lời ròng và vẫn hút lượt truy cập/mua hàng.',
    usedByAgents: true,
  },
  {
    path: 'shared/productAssets.ts',
    kind: 'file',
    branchGroup: '04. Lõi Dùng Chung (shared)',
    responsibility: 'Tài sản ảnh studio sản phẩm nhúng chuẩn Retina đảm bảo hiển thị mượt mà trên Web, Windows và macOS Universal.',
    usedByAgents: false,
  },
  {
    path: 'server/index.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server)',
    responsibility: 'Máy chủ Express cung cấp REST API cho giao diện Web và đóng vai trò tiến trình phụ trợ tự động hóa trên Desktop.',
    usedByAgents: false,
  },
  {
    path: 'server/store.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server)',
    responsibility: 'Quản lý đọc/ghi bền vững state.json và đồng bộ hai chiều với các file Markdown trong .agent-memory/.',
    usedByAgents: true,
  },
  {
    path: 'server/adapters/channelTypes.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server/adapters)',
    responsibility: 'Hợp đồng giao tiếp Dual-Adapter tách biệt hoàn toàn logic nghiệp vụ khỏi phương thức kết nối nền tảng.',
    usedByAgents: true,
  },
  {
    path: 'server/adapters/browserSessionAdapter.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server/adapters)',
    responsibility: 'Thực thi chạy Ads (FB, Shopee, TikTok) và đăng bài/trả lời comment-inbox (FB, YT, Threads, IG, TikTok) qua phiên trình duyệt không cần API.',
    usedByAgents: true,
  },
  {
    path: 'server/adapters/officialApiSlots.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server/adapters)',
    responsibility: 'Khung chờ cắm API chính thống sau này (Meta Graph v21, Shopee Open Platform v2, TikTok Business v1.3, YouTube Data v3, Threads, IG).',
    usedByAgents: true,
  },
  {
    path: 'server/security/',
    kind: 'directory',
    branchGroup: '19. Bảo Mật & Truy Cập Từ Xa (server/security)',
    responsibility: 'Xác thực, phân quyền, CSRF, ghép thiết bị, kho secret của hệ điều hành.',
    usedByAgents: true,
  },
  {
    path: 'server/integrations/remote.ts',
    kind: 'file',
    branchGroup: '19. Bảo Mật & Truy Cập Từ Xa (server/integrations)',
    responsibility: 'Tailscale Serve riêng tư và Cloudflare Tunnel.',
    usedByAgents: true,
  },
  {
    path: 'server/net.ts',
    kind: 'file',
    branchGroup: '19. Bảo Mật & Truy Cập Từ Xa (server)',
    responsibility: 'Bind 127.0.0.1 mặc định; LAN chỉ khi Owner bật.',
    usedByAgents: true,
  },
  {
    path: 'server/routes/access.ts',
    kind: 'file',
    branchGroup: '09. Route Tự Động Hóa (server/routes)',
    responsibility: 'REST xác thực, truy cập từ xa, backup, GitHub.',
    usedByAgents: true,
  },
  {
    path: 'server/printing/',
    kind: 'directory',
    branchGroup: '20. 3D Printing Studio (server/printing)',
    responsibility: 'Đọc/chuyển đổi 3MF Bambu sang Flashforge Creator 5/5 Pro và Snapmaker U1, thông số có nguồn, T0–T3, G-code, chi phí, DoTo Slicer.',
    usedByAgents: true,
  },
  {
    path: 'src/components/printing/',
    kind: 'directory',
    branchGroup: '20. 3D Printing Studio (src/components/printing)',
    responsibility: 'Giao diện 3D Printing Studio 12 tab.',
    usedByAgents: true,
  },
  {
    path: 'engines/slicing/',
    kind: 'directory',
    branchGroup: '20. 3D Printing Studio (engines/slicing)',
    responsibility: 'DoTo Slicer (fork BambuStudio): patch đổi thương hiệu, icon, cài profile Flashforge/Snapmaker U1, build CI; ghi chú AGPL.',
    usedByAgents: true,
  },
  {
    path: 'shared/contracts/tasks.ts',
    kind: 'file',
    branchGroup: '10. Runtime Đa Agent (shared/contracts)',
    responsibility: 'Hợp đồng task dùng chung: 16 trạng thái, bảng chuyển trạng thái hợp lệ, TaskContract, quyền hạn, hành động cần phê duyệt.',
    usedByAgents: true,
  },
  {
    path: 'shared/contracts/agents.ts',
    kind: 'file',
    branchGroup: '10. Runtime Đa Agent (shared/contracts)',
    responsibility: 'Kiểu AgentManifest/AgentRecord/AgentRuntimeStatus và mức độ sẵn sàng active/experimental/planned.',
    usedByAgents: true,
  },
  {
    path: 'server/core/db.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'SQLite tích hợp Node (node:sqlite, WAL), migrations đánh số, transaction lồng bằng savepoint.',
    usedByAgents: true,
  },
  {
    path: 'server/core/taskStore.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Repository task: tạo (idempotency key), chuyển trạng thái có kiểm tra + optimistic concurrency, dependency, checkpoint.',
    usedByAgents: true,
  },
  {
    path: 'server/core/scheduler.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Task Scheduler: queue riêng mỗi agent, giới hạn toàn cục/agent/provider, DAG, phê duyệt, quota, RAM, khóa, retry backoff, circuit breaker, cancel/pause/resume, khôi phục sau crash.',
    usedByAgents: true,
  },
  {
    path: 'server/core/supervisor.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Chạy tiến trình con bằng argv (không shell), process group riêng; hủy chỉ cây tiến trình của task; timeout, heartbeat, đo RAM/CPU.',
    usedByAgents: true,
  },
  {
    path: 'server/core/workspace.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Workspace riêng theo project/agent/task và kiểm tra realpath chặn path traversal, symlink và truy cập chéo agent.',
    usedByAgents: true,
  },
  {
    path: 'server/core/locks.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Resource Lock Manager: khóa có lease/heartbeat trong SQLite, lấy tất cả-hoặc-không, tự hết hạn sau crash.',
    usedByAgents: true,
  },
  {
    path: 'server/core/events.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Event bus ghi sự kiện có id tăng dần (replay cho SSE) và audit log.',
    usedByAgents: true,
  },
  {
    path: 'server/core/approvals.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Approval Center: yêu cầu/duyệt/từ chối hành động nhạy cảm (push, đăng bài, ads, chi tiền, in...).',
    usedByAgents: true,
  },
  {
    path: 'server/core/resources.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Nhận diện phần cứng (CPU, RAM, ổ đĩa, GPU/VRAM từ công cụ OS) và 3 chế độ hiệu năng Light/Balanced/Max.',
    usedByAgents: true,
  },
  {
    path: 'server/core/settings.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Cài đặt key/value của runtime trong SQLite (không chứa secret).',
    usedByAgents: true,
  },
  {
    path: 'server/core/worktrees.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Git worktree + branch agent/<role>/<task> riêng cho agent lập trình; kiểm tra xung đột bằng git merge-tree.',
    usedByAgents: true,
  },
  {
    path: 'server/core/core.test.ts',
    kind: 'file',
    branchGroup: '11. Lõi Runtime (server/core)',
    responsibility: 'Kiểm thử lõi: state machine, song song, retry, hủy đúng tiến trình, crash, khóa, DAG, phê duyệt, quota, khôi phục, path guard.',
    usedByAgents: true,
  },
  {
    path: 'server/agents/catalog.ts',
    kind: 'file',
    branchGroup: '12. Agent Chuyên Biệt (server/agents)',
    responsibility: 'Danh mục ~80 agent chuyên biệt theo nhóm nghiệp vụ, mỗi agent ghi rõ maturity và lý do.',
    usedByAgents: true,
  },
  {
    path: 'server/agents/registry.ts',
    kind: 'file',
    branchGroup: '12. Agent Chuyên Biệt (server/agents)',
    responsibility: 'Agent Registry: seed catalog, override provider/model/effort/giới hạn, bật/tắt, clone, agent tùy chỉnh, export/import, trạng thái runtime.',
    usedByAgents: true,
  },
  {
    path: 'server/agents/handlers.ts',
    kind: 'file',
    branchGroup: '12. Agent Chuyên Biệt (server/agents)',
    responsibility: 'Handler deterministic: định giá, lợi nhuận, giá thành, ngân sách ads, dự báo ads, chạy ads/đăng bài qua trình duyệt, đồng bộ sàn, tồn kho, backup, git, build, báo cáo hệ thống.',
    usedByAgents: true,
  },
  {
    path: 'server/providers/types.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Interface chung ProviderAdapter (detect, auth, models, efforts, usage, capabilities, execute, health).',
    usedByAgents: true,
  },
  {
    path: 'server/providers/executables.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Tìm CLI không qua shell, đường dẫn tùy chỉnh, đọc --help/--version có cache, phân loại lỗi auth/quota.',
    usedByAgents: true,
  },
  {
    path: 'server/providers/claudeCode.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Adapter Claude Code: --print stream-json qua stdin, cờ theo --help thật, auth status, token từ log phiên cục bộ, rate limit qua statusline.',
    usedByAgents: true,
  },
  {
    path: 'server/providers/codex.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Adapter Codex: app-server JSON-RPC (model/list, account/rateLimits/read), exec --json, rate limit từ log phiên.',
    usedByAgents: true,
  },
  {
    path: 'server/providers/antigravity.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Adapter Antigravity: phát hiện CLI và lệnh con; chạy headless chỉ khi người dùng cấu hình, còn lại Unsupported.',
    usedByAgents: true,
  },
  {
    path: 'server/providers/index.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Provider Gateway và handler chạy task bằng AI provider (phiên riêng mỗi task, worktree, prompt/kết quả trong workspace).',
    usedByAgents: true,
  },
  {
    path: 'server/providers/state.ts',
    kind: 'file',
    branchGroup: '13. AI Provider Runtime (server/providers)',
    responsibility: 'Cache trạng thái/model/effort của provider cho router (TTL 10 phút).',
    usedByAgents: true,
  },
  {
    path: 'server/usage/service.ts',
    kind: 'file',
    branchGroup: '14. AI Usage Monitor (server/usage)',
    responsibility: 'Theo dõi usage: quota chính thức vs token cục bộ, ngưỡng 70/85/95, đánh dấu hết quota, thống kê theo agent/project, snapshot.',
    usedByAgents: true,
  },
  {
    path: 'server/orchestrator/router.ts',
    kind: 'file',
    branchGroup: '15. AI Manager (server/orchestrator)',
    responsibility: 'Router deterministic: chọn agent theo từ khóa, chia DAG, chọn provider/model/effort có lý do, kiểm tra kế hoạch.',
    usedByAgents: true,
  },
  {
    path: 'server/orchestrator/manager.ts',
    kind: 'file',
    branchGroup: '15. AI Manager (server/orchestrator)',
    responsibility: 'AI Manager Bot: lập kế hoạch (router hoặc AI provider), giao task con, tổng hợp, giao sửa có giới hạn, ghi bộ nhớ.',
    usedByAgents: true,
  },
  {
    path: 'server/memory/service.ts',
    kind: 'file',
    branchGroup: '16. Bộ Nhớ Chung (server/memory)',
    responsibility: 'Memory service namespaced có version, lịch sử, che secret, tìm kiếm theo quyền, handoff riêng từng agent có khóa.',
    usedByAgents: true,
  },
  {
    path: 'server/system/backup.ts',
    kind: 'file',
    branchGroup: '17. Hệ Thống (server/system)',
    responsibility: 'Backup repo bằng git (clone/update/snapshot, không xóa đích), kiểm tra ổ đĩa Windows, xác minh SHA.',
    usedByAgents: true,
  },
  {
    path: 'server/routes/runtime.ts',
    kind: 'file',
    branchGroup: '09. Route Tự Động Hóa (server/routes)',
    responsibility: 'REST runtime: agent, task, AI Manager, phê duyệt, provider, usage, hệ thống, bộ nhớ, khóa, audit, SSE có replay.',
    usedByAgents: true,
  },
  {
    path: 'server/runtime.ts',
    kind: 'file',
    branchGroup: '05. Backend Worker & Sidecar (server)',
    responsibility: 'Khởi động runtime: seed agent, đăng ký handler, scheduler, làm mới provider, polling usage, tắt êm.',
    usedByAgents: true,
  },
  {
    path: 'server/runtime.test.ts',
    kind: 'file',
    branchGroup: '18. Kiểm Thử (server/testing)',
    responsibility: 'Kiểm thử tích hợp: adapter, router, Manager, bộ nhớ, backup và 10 bài kiểm thử đồng thời bắt buộc.',
    usedByAgents: true,
  },
  {
    path: 'server/testing/harness.ts',
    kind: 'file',
    branchGroup: '18. Kiểm Thử (server/testing)',
    responsibility: 'Môi trường test: DB/workspace tạm, CLI giả lập, scheduler thật.',
    usedByAgents: true,
  },
  {
    path: 'server/testing/fakeClaude.mjs',
    kind: 'file',
    branchGroup: '18. Kiểm Thử (server/testing)',
    responsibility: 'CLI Claude Code giả lập định dạng stream-json để test không tốn quota.',
    usedByAgents: true,
  },
  {
    path: 'server/testing/fakeCodex.mjs',
    kind: 'file',
    branchGroup: '18. Kiểm Thử (server/testing)',
    responsibility: 'CLI Codex giả lập exec --json và app-server JSON-RPC.',
    usedByAgents: true,
  },
  {
    path: 'scripts/run-tests.mjs',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'Chạy test server với DOTO_DATA_DIR tạm để không ghi vào dữ liệu thật.',
    usedByAgents: true,
  },
  {
    path: 'scripts/backup-project.sh',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'Backup mã nguồn kèm lịch sử Git (macOS/Linux), không xóa đích, snapshot khi đích có thay đổi.',
    usedByAgents: true,
  },
  {
    path: 'scripts/backup-project.ps1',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'Backup mã nguồn trên Windows (vd. E:\\...), kiểm tra ổ đĩa, không xóa đích.',
    usedByAgents: true,
  },
  {
    path: 'scripts/verify-backup.mjs',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'Xác minh bản backup: trùng commit SHA, đủ file, không chứa thư mục nặng/secret.',
    usedByAgents: true,
  },
  {
    path: 'src-tauri/Cargo.toml',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Cấu hình gói Rust cho Tauri v2 tạo bộ cài siêu nhẹ trên Windows (.msi/.exe) và macOS Universal (Apple Silicon + Intel).',
    usedByAgents: false,
  },
  {
    path: 'src-tauri/Cargo.lock',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Khóa phiên bản crate Rust (sinh bởi cargo) để bản build Windows và macOS Universal tái lập được.',
    usedByAgents: false,
  },
  {
    path: 'src-tauri/tauri.conf.json',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Khai báo cửa sổ ứng dụng Desktop, cấu hình bundle đa nền tảng Windows NSIS/MSI và macOS Universal.',
    usedByAgents: false,
  },
  {
    path: 'src-tauri/icons/',
    kind: 'directory',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Bộ biểu tượng ứng dụng chuẩn Windows (.ico), macOS Universal (.icns) và PNG đa độ phân giải.',
    usedByAgents: false,
  },
  {
    path: 'src-tauri/src/lib.rs',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Mã nguồn Rust cung cấp thông tin hệ điều hành thực thi (Windows/macOS Universal) và cầu nối tới tiến trình tự động hóa.',
    usedByAgents: false,
  },
  {
    path: 'src-tauri/src/main.rs',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (src-tauri)',
    responsibility: 'Hàm main khởi chạy ứng dụng Desktop Tauri v2.',
    usedByAgents: false,
  },
  {
    path: '.github/workflows/build-universal.yml',
    kind: 'file',
    branchGroup: '06. Đóng Gói Windows & macOS Universal (CI/CD)',
    responsibility: 'Pipeline GitHub Actions tự động biên dịch bản cài Windows x64, bản macOS Universal (--target universal-apple-darwin) và bản Web.',
    usedByAgents: false,
  },
  {
    path: 'src/App.tsx',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src)',
    responsibility: 'Khung ứng dụng chính quản lý chuyển đổi giữa Tổng quan, Chạy Ads, Tối ưu Giá, Quản trị MXH, AI Agent và Bộ nhớ Bàn giao.',
    usedByAgents: false,
  },
  {
    path: 'src/api/client.ts',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src/api)',
    responsibility: 'Tầng giao tiếp HTTP tới Backend Worker với cơ chế tự động dự phòng mượt mà khi xem bản tĩnh.',
    usedByAgents: false,
  },
  {
    path: 'src/data/seedData.ts',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src/data)',
    responsibility: 'Dữ liệu mẫu chuẩn hóa gồm lộ trình tính năng hiện có/sắp ra mắt, sản phẩm mẫu, chiến dịch, bài đăng và tin nhắn khách hàng.',
    usedByAgents: false,
  },
  {
    path: 'src/styles/tokens.css',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src/styles)',
    responsibility: 'Hệ thống Design Tokens Vanilla CSS (bảng màu Warm Alabaster & Terracotta, font Be Vietnam Pro & JetBrains Mono).',
    usedByAgents: false,
  },
  {
    path: 'src/styles/layout.css',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src/styles)',
    responsibility: 'Bố cục App Shell, thanh điều hướng dọc, thanh trạng thái trên cùng và lưới hiển thị co giãn linh hoạt.',
    usedByAgents: false,
  },
  {
    path: 'src/styles/components.css',
    kind: 'file',
    branchGroup: '07. Giao Diện Người Dùng Đa Nền Tảng (src/styles)',
    responsibility: 'Định kiểu chi tiết cho thẻ KPI, bản đồ ghim bán kính địa lý, biểu đồ lợi nhuận theo giá, hộp thư hợp nhất và trình xem bộ nhớ.',
    usedByAgents: false,
  },
  {
    path: 'src/components/Sidebar.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Thanh điều hướng hiển thị rõ nhóm tính năng Đang hoạt động, nhóm Sắp ra mắt và trạng thái kết nối AI Agent.',
    usedByAgents: false,
  },
  {
    path: 'src/components/OverviewDashboard.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Dashboard trung tâm thể hiện bức tranh tổng thể các tính năng hiện có (Marketing toàn diện) và lộ trình tính năng sắp ra mắt.',
    usedByAgents: false,
  },
  {
    path: 'src/components/AdsCampaignStudio.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Trình tạo & quản lý chiến dịch Ads trên Facebook, Shopee, TikTok theo lứa tuổi, khu vực, thiết bị, giới tính và khoảng cách bán kính trên bản đồ.',
    usedByAgents: false,
  },
  {
    path: 'src/components/PricingOptimizerPanel.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Công cụ tính toán tối ưu chi phí quảng cáo và đề xuất giá thành bán đảm bảo trừ hết quảng cáo vẫn có lời nhưng vẫn hút traffic & đơn hàng.',
    usedByAgents: false,
  },
  {
    path: 'src/components/SocialOmnichannelHub.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Phân hệ đăng bài, quản lý lịch đăng, trả lời Comment & Tin nhắn trên 5 nền tảng (Facebook, YouTube, Threads, Instagram, TikTok).',
    usedByAgents: false,
  },
  {
    path: 'src/components/AiAgentWorkspace.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Giao diện ra lệnh cho Claude, Codex, Antigravity tự thực thi tác vụ Marketing và theo dõi quy trình đọc/ghi bàn giao.',
    usedByAgents: false,
  },
  {
    path: 'src/components/HandoffMemoryExplorer.tsx',
    kind: 'file',
    branchGroup: '08. Các Phân Hệ Giao Diện Chuyên Biệt (src/components)',
    responsibility: 'Trình kiểm tra trực tiếp file HANDOFF.md, PROJECT_MEMORY.md, sơ đồ từng nhánh thư mục DIRECTORY_MAP.md và xuất bàn giao mới.',
    usedByAgents: false,
  },
  {
    path: 'server/paths.ts',
    kind: 'file',
    branchGroup: '05. Máy chủ Tự động hóa (server)',
    responsibility: 'Đường dẫn dữ liệu chạy của worker: DOTO_DATA_DIR (app-data khi cài Desktop), .doto-data/browser-profiles và .agent-memory.',
    usedByAgents: true,
  },
  {
    path: 'server/browser/accounts.ts',
    kind: 'file',
    branchGroup: '06. Phiên Trình Duyệt Thật (server/browser)',
    responsibility: 'Danh sách 7 tài khoản (Facebook, Instagram, Threads, YouTube, TikTok, Shopee Seller, TikTok Shop Seller): URL đăng nhập và tên cookie phiên.',
    usedByAgents: true,
  },
  {
    path: 'server/browser/session.ts',
    kind: 'file',
    branchGroup: '06. Phiên Trình Duyệt Thật (server/browser)',
    responsibility: 'Mở cửa sổ Chrome/Edge để người dùng tự đăng nhập, kiểm tra phiên bằng cookie, cấp profile cho job; không lưu mật khẩu.',
    usedByAgents: true,
  },
  {
    path: 'server/browser/steps.ts',
    kind: 'file',
    branchGroup: '06. Phiên Trình Duyệt Thật (server/browser)',
    responsibility: 'Bộ thực thi kịch bản theo bước (goto, fill, click, upload, expectText); dừng với NeedsHumanError khi gặp checkpoint/xác minh.',
    usedByAgents: true,
  },
  {
    path: 'server/browser/steps.test.ts',
    kind: 'file',
    branchGroup: '06. Phiên Trình Duyệt Thật (server/browser)',
    responsibility: 'Kiểm thử bộ thực thi kịch bản trên trang HTML cục bộ bằng Chromium thật.',
    usedByAgents: true,
  },
  {
    path: 'server/browser/recipes.ts',
    kind: 'file',
    branchGroup: '06. Phiên Trình Duyệt Thật (server/browser)',
    responsibility: 'Công thức thao tác theo sàn và loại tác vụ (đăng bài, chạy ads nháp, thêm/cập nhật sản phẩm, đồng bộ tồn kho). Selector chưa kiểm thử trên tài khoản thật.',
    usedByAgents: true,
  },
  {
    path: 'server/jobs/queue.ts',
    kind: 'file',
    branchGroup: '07. Hàng Đợi Tự Động Hóa (server/jobs)',
    responsibility: 'Hàng đợi job chạy tuần tự: queued → running → succeeded/failed/needs_human, retry có độ trễ, chờ khi cửa sổ đăng nhập đang mở.',
    usedByAgents: true,
  },
  {
    path: 'server/sync/inventory.ts',
    kind: 'file',
    branchGroup: '08. Đồng Bộ Sản Phẩm & Tồn Kho (server/sync)',
    responsibility: 'Engine thuần đồng bộ tồn kho và sản phẩm giữa Shopee và TikTok Shop: tỉ lệ phân bổ, gộp job trùng, cập nhật listing sau khi job xong.',
    usedByAgents: true,
  },
  {
    path: 'server/sync/inventory.test.ts',
    kind: 'file',
    branchGroup: '08. Đồng Bộ Sản Phẩm & Tồn Kho (server/sync)',
    responsibility: 'Unit test cho engine đồng bộ tồn kho (node:test).',
    usedByAgents: true,
  },
  {
    path: 'server/routes/automation.ts',
    kind: 'file',
    branchGroup: '09. Route Tự Động Hóa (server/routes)',
    responsibility: 'REST route cho tài khoản trình duyệt, hàng đợi job, sản phẩm, tồn kho, bán hàng theo sàn và tỉ lệ hiển thị.',
    usedByAgents: true,
  },
  {
    path: 'src/components/BrowserAccountsPanel.tsx',
    kind: 'file',
    branchGroup: '10. Giao Diện Tự Động Hóa (src/components)',
    responsibility: 'Tab "Tài khoản & Trình duyệt": thẻ 7 tài khoản (mở đăng nhập, kiểm tra phiên, đóng cửa sổ) và hàng đợi job có nhật ký, thử lại.',
    usedByAgents: true,
  },
  {
    path: 'src/components/InventorySyncPanel.tsx',
    kind: 'file',
    branchGroup: '10. Giao Diện Tự Động Hóa (src/components)',
    responsibility: 'Tab "Kho & Đồng bộ sàn": bảng sản phẩm × Shopee × TikTok Shop, nhập/xuất kho, ghi nhận bán, tỉ lệ hiển thị, form thêm sản phẩm, nhật ký đồng bộ.',
    usedByAgents: true,
  },
  {
    path: 'scripts/build-worker.mjs',
    kind: 'file',
    branchGroup: '03. Công Cụ Kiểm Tra & Tự Động Bàn Giao (scripts)',
    responsibility: 'Đóng gói worker cho Desktop: bundle server bằng esbuild, copy playwright-core, ảnh sản phẩm và binary Node vào src-tauri/resources/worker.',
    usedByAgents: true,
  },
  {
    path: 'src-tauri/resources/worker/README.md',
    kind: 'file',
    branchGroup: '11. Worker đóng gói cho Desktop (src-tauri/resources)',
    responsibility: 'Ghi chú: các tệp trong thư mục này (server.mjs, bin/, node_modules/, public/) do build-worker.mjs sinh ra và không commit.',
    usedByAgents: true,
  },
];

function safeReadText(filePath: string, fallback: string): string {
  try {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf8');
    }
  } catch {
    // ignore read error
  }
  return fallback;
}

export function renderHandoffMarkdown(state: AppPersistentState): string {
  const nowIso = state.lastUpdatedAt;
  return `# BIÊN BẢN BÀN GIAO CÔNG VIỆC LIÊN PHIÊN (HANDOFF.md)

> **QUY TẮC BẮT BUỘC CHO MỌI AI AGENT (ANTIGRAVITY / CLAUDE / CODEX):**
> 1. **Đầu phiên chạy:** Bắt buộc đọc toàn bộ file này cùng \`.agent-memory/PROJECT_MEMORY.md\` và \`.agent-memory/DIRECTORY_MAP.md\` trước khi sửa code hoặc thực thi nghiệp vụ.
> 2. **Cuối phiên chạy:** Bắt buộc cập nhật lại file \`HANDOFF.md\` này và ghi bản lưu vào \`.agent-memory/handoff-logs/\` trước khi kết thúc phiên.

## 1. Thông Tin Phiên Gần Nhất
- **Agent thực hiện cuối cùng:** \`${state.lastAgent.toUpperCase()}\`
- **Thời điểm cập nhật:** \`${nowIso}\`
- **Tiêu đề phiên:** ${state.sessionTitle}
- **Trạng thái hệ thống:** Đang vận hành ổn định (Web + Tauri v2 Windows & macOS Universal)

## 2. Hạng Mục Đã Hoàn Thành
${state.completedItems.map((item) => `- [x] ${item}`).join('\n')}

## 3. Hạng Mục Đang Chạy / Trạng Thái Nghiệp Vụ Hiện Tại
- Chiến dịch Ads đang quản lý: **${state.campaigns.length} chiến dịch** (Facebook, Shopee, TikTok — chế độ Dual-Adapter)
- Bài đăng Mạng xã hội: **${state.socialPosts.length} bài đăng** (Facebook, YouTube, Threads, Instagram, TikTok)
- Tương tác Comment & Tin nhắn chờ phản hồi: **${state.interactions.filter((i) => i.status !== 'replied').length} hội thoại**
${state.inProgressItems.map((item) => `- [ ] ${item}`).join('\n')}

## 4. Việc Cần Tiếp Tục Cho Agent Kế Tiếp (Antigravity / Claude / Codex)
${state.nextStepsForNextAgent.map((step, idx) => `${idx + 1}. ${step}`).join('\n')}

## 5. Lưu Ý Kỹ Thuật & Ràng Buộc Quan Trọng
${state.criticalWarnings.map((w) => `- **Lưu ý:** ${w}`).join('\n')}
`;
}

/**
 * Bổ sung các trường của phiên bản mới cho state.json cũ (v1.0.0 không có jobs/listings/stockOnHand).
 * Hàm này chỉ sửa đối tượng trong bộ nhớ; state được ghi lại ở lần lưu kế tiếp.
 */
function migrateState(state: AppPersistentState): AppPersistentState {
  state.jobs ??= [];
  state.listings ??= [];
  state.stockEvents ??= [];
  for (const product of state.products) {
    if (typeof product.stockOnHand !== 'number') {
      product.stockOnHand = INITIAL_PRODUCTS.find((p) => p.id === product.id)?.stockOnHand ?? 0;
    }
  }
  for (const product of state.products) {
    ensureListingsForProduct(state as SyncState, product);
  }
  return state;
}

export function ensureStoreInitialized(): AppPersistentState {
  fs.mkdirSync(HANDOFF_LOGS_DIR, { recursive: true });

  if (fs.existsSync(STATE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as AppPersistentState;
      return migrateState(parsed);
    } catch {
      // recreate if corrupted
    }
  }

  const initial: AppPersistentState = {
    products: INITIAL_PRODUCTS.map((p) => ({ ...p })),
    campaigns: INITIAL_CAMPAIGNS,
    socialPosts: INITIAL_SOCIAL_POSTS,
    interactions: INITIAL_INTERACTIONS,
    agentRuns: INITIAL_AGENT_RUNS,
    jobs: [],
    listings: [],
    stockEvents: [],
    lastAgent: 'antigravity',
    sessionTitle: 'Khởi tạo kiến trúc toàn trình DoToApp v1.0 (Web + Windows + macOS Universal)',
    completedItems: [
      'Xây dựng Dashboard trung tâm hiển thị phân hệ Marketing đang mở và 5 phân hệ Sắp ra mắt',
      'Triển khai Studio Chạy Ads (Facebook, Shopee, TikTok) theo lứa tuổi, giới tính, thiết bị, khu vực & bán kính vị trí ghim',
      'Xây dựng thuật toán Tối ưu chi phí Ads & Đề xuất 3 mức giá bán có lãi ròng vẫn hút traffic và đơn hàng',
      'Hoàn thiện Social Hub đăng bài, quản lý bài, trả lời Comment & Tin nhắn trên 5 kênh (FB, YT, Threads, IG, TikTok)',
      'Tích hợp bộ điều phối AI Agent (Claude, Codex, Antigravity) và hệ thống Bộ nhớ chung + File bàn giao .agent-memory/',
    ],
    inProgressItems: [
      'Theo dõi hiệu suất chuyển đổi thực tế của 2 chiến dịch Ads mẫu trên Facebook, Shopee, TikTok',
      'Chờ người dùng gắn khóa Official API trong tương lai khi muốn chuyển từ Browser Session sang cổng chính thống',
    ],
    nextStepsForNextAgent: [
      'Khi người dùng yêu cầu thêm kịch bản Browser Automation chi tiết cho từng sàn, mở rộng selector trong server/adapters/browserSessionAdapter.ts',
      'Khi có App ID / Token chính thức từ Meta, Shopee, TikTok, bật cờ configured=true trong server/adapters/officialApiSlots.ts',
      'Luôn chạy npm run agent:finish sau mỗi phiên chỉnh sửa để kiểm chứng DIRECTORY_MAP.md khớp 100% với cây thư mục thực tế',
    ],
    criticalWarnings: [
      'Tuyệt đối giữ nguyên kiến trúc Dual-Adapter: mọi tính năng mới trong Marketing đều phải chạy được ở chế độ không dùng API chính thống VÀ có interface chờ cho Official API.',
      'Không vượt CAPTCHA hoặc cơ chế chống bot trái phép; khi sàn yêu cầu xác minh 2FA phải dừng chờ chủ tài khoản xác nhận.',
      'Mọi file mới thêm vào repo bắt buộc phải khai báo chức năng trong .agent-memory/DIRECTORY_MAP.md.',
    ],
    lastUpdatedAt: new Date().toISOString(),
  };

  migrateState(initial);
  saveStateAndSyncHandoff(initial);
  return initial;
}

/**
 * Ghi state.json mà KHÔNG ghi lại HANDOFF.md (dùng cho thay đổi nhỏ như trạng thái job).
 * Chạy đồng bộ nên không có hai thao tác nào xen kẽ khi đang ghi.
 */
export function persistState(state: AppPersistentState): void {
  fs.mkdirSync(MEMORY_DIR, { recursive: true });
  state.lastUpdatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

/**
 * Đọc state mới nhất, áp một thay đổi đồng bộ, rồi ghi lại.
 * Mọi thay đổi (route HTTP hoặc worker chạy job) đều đi qua đây để không ghi đè lên nhau.
 */
export function mutateState<T>(fn: (state: AppPersistentState) => T): T {
  const state = ensureStoreInitialized();
  const result = fn(state);
  persistState(state);
  return result;
}

export function saveStateAndSyncHandoff(
  state: AppPersistentState,
  writeArchiveLog = false
): void {
  fs.mkdirSync(HANDOFF_LOGS_DIR, { recursive: true });
  state.lastUpdatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');

  const handoffMd = renderHandoffMarkdown(state);
  fs.writeFileSync(HANDOFF_MD_FILE, handoffMd, 'utf8');

  if (writeArchiveLog) {
    const safeStamp = state.lastUpdatedAt.replace(/[:.]/g, '-').slice(0, 19);
    const archivePath = path.join(
      HANDOFF_LOGS_DIR,
      `${safeStamp}_${state.lastAgent}.md`
    );
    fs.writeFileSync(archivePath, handoffMd, 'utf8');
  }
}

export function getFullDashboardPayload() {
  const state = ensureStoreInitialized();
  const handoffSnapshot: HandoffSnapshot = {
    lastUpdatedAt: state.lastUpdatedAt,
    lastAgent: state.lastAgent,
    sessionTitle: state.sessionTitle,
    completedItems: state.completedItems,
    inProgressItems: state.inProgressItems,
    nextStepsForNextAgent: state.nextStepsForNextAgent,
    criticalWarnings: state.criticalWarnings,
    handoffMarkdown: safeReadText(HANDOFF_MD_FILE, renderHandoffMarkdown(state)),
    projectMemoryMarkdown: safeReadText(
      PROJECT_MEMORY_MD_FILE,
      '# PROJECT_MEMORY.md đang được đồng bộ...'
    ),
    directoryMapMarkdown: safeReadText(
      DIRECTORY_MAP_MD_FILE,
      '# DIRECTORY_MAP.md đang được đồng bộ...'
    ),
    directoryEntries: DIRECTORY_ENTRIES,
  };

  return {
    features: FEATURE_MODULES,
    products: state.products,
    campaigns: state.campaigns,
    socialPosts: state.socialPosts,
    interactions: state.interactions,
    agents: AGENT_PROFILES,
    adapterSlots: ADAPTER_SLOTS,
    agentRuns: state.agentRuns,
    handoff: handoffSnapshot,
  };
}
