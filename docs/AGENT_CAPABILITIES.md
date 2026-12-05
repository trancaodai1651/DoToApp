# Ma trận năng lực Agent (AGENT_CAPABILITIES)

Sinh tự động từ `server/agents/catalog.ts` (v2.0.0-alpha.1). **active** = có công cụ thật và kiểm thử tự động; **experimental** = công cụ thật nhưng cần tài khoản/CLI/thiết bị thật để kiểm chứng; **planned** = chưa có công cụ thực thi, task bị BLOCKED kèm lý do.

Tổng: 76 agent — 11 active, 45 experimental, 20 planned.

## management

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| AI Manager (AI Manager) | `ai_manager` | builtin: manager | active | — | — |  |
| Quản lý dự án (Project Management) | `project_management` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Tự động hóa quy trình (Workflow Automation) | `workflow_automation` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Lập kế hoạch công việc (Task Planning) | `task_planning` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Trợ lý cá nhân (Personal Assistant) | `personal_assistant` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |

## marketing

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Chiến lược Marketing (Marketing Strategy) | `marketing_strategy` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Content Marketing (Content Marketing) | `content_marketing` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| SEO (SEO) | `seo` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Nghiên cứu thị trường (Market Research) | `market_research` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Nghiên cứu đối thủ (Competitor Research) | `competitor_research` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Nghiên cứu sản phẩm (Product Research) | `product_research` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |

## advertising

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Facebook Ads (Facebook Ads) | `facebook_ads` | builtin: ads_campaign | experimental | ads_change | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| TikTok Ads (TikTok Ads) | `tiktok_ads` | builtin: ads_campaign | experimental | ads_change | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Shopee Ads (Shopee Ads) | `shopee_ads` | builtin: ads_campaign | experimental | ads_change | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Tối ưu quảng cáo (Ads Optimization) | `ads_optimization` | builtin: ads_forecast | active | — | — | Dùng hệ số tham chiếu nội bộ, không phải số liệu thật của sàn. |
| Phân tích quảng cáo (Ads Analytics) | `ads_analytics` | AI provider | planned | — | — | Cần Official API hoặc export số liệu từ nền tảng. |

## social

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Facebook (Facebook) | `facebook_agent` | builtin: social_publish | experimental | publish_post | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| TikTok (TikTok) | `tiktok_agent` | builtin: social_publish | experimental | publish_post | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Instagram (Instagram) | `instagram_agent` | builtin: social_publish | experimental | publish_post | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Threads (Threads) | `threads_agent` | builtin: social_publish | experimental | publish_post | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| YouTube (YouTube) | `youtube_agent` | builtin: social_publish | experimental | publish_post | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Nội dung mạng xã hội (Social Content) | `social_content` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Quản lý bình luận (Comment Management) | `comment_management` | AI provider | planned | send_message | — | Chưa có công cụ trả lời bình luận tự động. |
| Tin nhắn khách hàng (Customer Messaging) | `customer_messaging` | AI provider | planned | send_message | — | Chưa có công cụ gửi tin nhắn tự động. |

## ecommerce

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| TikTok Shop (TikTok Shop) | `tiktok_shop_agent` | builtin: channel_sync | experimental | — | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Shopee (Shopee) | `shopee_agent` | builtin: channel_sync | experimental | — | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Đăng sản phẩm (Product Listing) | `product_listing` | builtin: product_listing | experimental | — | — | Điều khiển trình duyệt đã đăng nhập; công thức thao tác chưa kiểm chứng trên tài khoản thật. |
| Định giá (Pricing) | `pricing` | builtin: pricing | active | — | — |  |
| Quản lý đơn hàng (Order Management) | `order_management` | AI provider | planned | — | — | Cần Official API của sàn. |
| Tồn kho (Inventory) | `inventory` | builtin: inventory_adjust | active | — | — |  |
| Chăm sóc khách hàng (Customer Service) | `customer_service` | AI provider | planned | send_message | — | Chưa có kênh gửi tin nhắn tự động. |
| CRM (CRM) | `crm` | AI provider | planned | — | — | Chưa có dữ liệu khách hàng. |
| Giá đối thủ (Competitor Pricing) | `competitor_pricing` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |

## finance

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Kế toán (Accounting) | `accounting` | AI provider | planned | — | — | Chưa có module sổ sách. |
| Phân tích lợi nhuận (Profit Analysis) | `profit_analysis` | builtin: profit_analysis | active | — | — |  |
| Tính giá thành (Cost Calculation) | `cost_calculation` | builtin: cost_breakdown | active | — | — |  |
| Ngân sách quảng cáo (Advertising Budget) | `ads_budget` | builtin: ads_budget | active | — | — |  |
| Báo cáo tài chính (Financial Report) | `financial_report` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Đối soát (Reconciliation) | `reconciliation` | AI provider | planned | — | — | Cần dữ liệu thanh toán từ sàn. |

## creative

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Thiết kế hình ảnh (Image Design) | `image_design` | AI provider | planned | — | — | Chưa tích hợp công cụ tạo ảnh. |
| Ảnh sản phẩm (Product Photography) | `product_photography` | AI provider | planned | — | — | Chưa tích hợp công cụ xử lý ảnh. |
| Sản xuất video (Video Production) | `video_production` | AI provider | planned | — | — | Video Studio chưa có trong DoToApp. |
| Biên tập video (Video Editing) | `video_editing` | AI provider | planned | — | — | Video Studio chưa có trong DoToApp. |
| Viết kịch bản (Script Writing) | `script_writing` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Lồng tiếng (Voiceover) | `voiceover` | AI provider | planned | — | — | Chưa tích hợp công cụ tạo giọng. |
| Thumbnail (Thumbnail) | `thumbnail` | AI provider | planned | — | — | Chưa tích hợp công cụ tạo ảnh. |
| Poster mạng xã hội (Social Poster) | `social_poster` | AI provider | planned | — | — | Chưa tích hợp công cụ tạo ảnh. |

## development

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Phân tích nghiệp vụ (Business Analyst) | `business_analyst` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Kiến trúc phần mềm (Software Architect) | `software_architect` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Frontend Developer (Frontend Developer) | `frontend_developer` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Backend Developer (Backend Developer) | `backend_developer` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Database Developer (Database Developer) | `database_developer` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| UI/UX (UI/UX) | `uiux` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| QA Tester (QA Tester) | `qa_tester` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Security Reviewer (Security Reviewer) | `security_reviewer` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Code Reviewer (Code Reviewer) | `code_reviewer` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| DevOps (DevOps) | `devops` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Tài liệu (Documentation) | `documentation` | AI provider | experimental | — | có | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |

## printing

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| Mô hình 3D (3D Model) | `model_3d` | AI provider | planned | — | — | Chưa tích hợp công cụ CAD. |
| Chuyển đổi 3MF (3MF Conversion) | `conversion_3mf` | builtin: printing_convert | experimental | — | — |  |
| Slicing (Slicing) | `slicing` | builtin: printing_slice | experimental | — | — |  |
| Hồ sơ in (Print Profile) | `print_profile` | builtin: printing_profile | experimental | — | — |  |
| Đa đầu in (Multi-Toolhead) | `multi_toolhead` | builtin: printing_toolmap | experimental | — | — |  |
| Hiệu chuẩn máy in (Printer Calibration) | `printer_calibration` | AI provider | planned | — | — | Cần máy in thật. |
| Chi phí in (Print Cost) | `print_cost` | builtin: printing_cost | experimental | — | — |  |
| Quản lý máy in (Printer Management) | `printer_management` | AI provider | planned | print_start, printer_motion | — | Cần máy in thật để kiểm chứng giao thức. |
| Chất lượng in (Print Quality) | `print_quality` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |

## system

| Agent | ID | Thực thi | Mức | Phê duyệt bắt buộc | Worktree | Ghi chú |
|---|---|---|---|---|---|---|
| GitHub (GitHub) | `github_agent` | builtin: github_status | active | — | — |  |
| Build (Build) | `build_agent` | builtin: build_check | experimental | — | — |  |
| Release (Release) | `release_agent` | AI provider | planned | release_publish, git_push | — | Phát hành qua workflow CI, cần quyền GitHub. |
| Backup (Backup) | `backup_agent` | builtin: backup | active | — | — |  |
| Quản trị hệ thống (System Administration) | `system_admin` | builtin: system_report | active | — | — |  |
| Mạng (Network) | `network_agent` | builtin: network_report | experimental | — | — |  |
| Bảo mật hệ thống (Security) | `security_agent` | AI provider | experimental | — | — | Chạy thật qua CLI AI đã cài trên máy host; chưa kiểm chứng với tài khoản thật trong CI. |
| Quản lý file (File Management) | `file_management` | AI provider | planned | — | — | Đang dùng Artifact Storage của từng task. |
| Quản lý tri thức (Knowledge Management) | `knowledge_management` | builtin: knowledge_search | active | — | — |  |

