export type RuntimePlatform = 'web' | 'windows' | 'macos-universal';

export type AdsPlatform = 'facebook' | 'shopee' | 'tiktok';

export type SocialPlatform = 'facebook' | 'youtube' | 'threads' | 'instagram' | 'tiktok';

export type ExecutionMode = 'browser_session' | 'sandbox_sim' | 'official_api_slot';

export type AgentProviderId = 'antigravity' | 'claude' | 'codex';

export type GenderTarget = 'all' | 'male' | 'female';

export type DeviceTarget = 'ios' | 'android' | 'windows_pc' | 'macos_desktop';

export interface GeoRadiusTarget {
  label: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
}

export interface AudienceTargeting {
  ageMin: number;
  ageMax: number;
  ageSegments: string[];
  genders: GenderTarget;
  femaleWeightPercent: number;
  regions: string[];
  devices: DeviceTarget[];
  connectionType: 'all' | 'wifi_only' | 'mobile_4g_5g';
  geoPin: GeoRadiusTarget;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  imageUrl: string;
  cogsVnd: number;
  packagingCostVnd: number;
  shippingSubsidyVnd: number;
  currentPriceVnd: number;
  recommendedPriceVnd: number;
  USP: string;
  /** Tồn kho thực tế trong kho nội bộ — nguồn sự thật duy nhất cho đồng bộ sàn. */
  stockOnHand: number;
}

/** Sàn thương mại điện tử có thể đồng bộ sản phẩm & tồn kho. */
export type CommerceChannel = 'shopee' | 'tiktok_shop';

/** Tài khoản đăng nhập qua trình duyệt thật (profile bền vững, không lưu mật khẩu). */
export type BrowserAccountId =
  | 'facebook'
  | 'instagram'
  | 'threads'
  | 'youtube'
  | 'tiktok'
  | 'shopee'
  | 'tiktok_shop';

export interface BrowserAccountStatus {
  id: BrowserAccountId;
  label: string;
  loginUrl: string;
  /** Đã đăng nhập theo cookie phiên (heuristic), chưa đăng nhập, hoặc chưa kiểm tra. */
  sessionState: 'logged_in' | 'logged_out' | 'unknown';
  loginWindowOpen: boolean;
  lastCheckedAt?: string;
  lastMessage?: string;
}

export type AutomationJobKind =
  | 'publish_post'
  | 'run_ads'
  | 'add_product'
  | 'update_product'
  | 'sync_stock';

export type AutomationJobStatus = 'queued' | 'running' | 'needs_human' | 'succeeded' | 'failed';

export interface AutomationJob {
  id: string;
  kind: AutomationJobKind;
  account: BrowserAccountId;
  /** Id đối tượng gốc: chiến dịch, bài đăng, sản phẩm hoặc listing. */
  refId: string;
  label: string;
  payload: Record<string, unknown>;
  status: AutomationJobStatus;
  attempts: number;
  maxAttempts: number;
  /** Không chạy trước thời điểm này (dùng cho retry có độ trễ). */
  notBefore?: string;
  logs: string[];
  error?: string;
  createdAt: string;
  updatedAt: string;
}

/** Trạng thái một sản phẩm trên một sàn. Một sản phẩm có tối đa một listing cho mỗi sàn. */
export interface ChannelListing {
  id: string;
  productId: string;
  sku: string;
  channel: CommerceChannel;
  status: 'not_listed' | 'listed';
  /** Phần trăm tồn kho được phép hiển thị trên sàn này (0–100). */
  allocationPercent: number;
  lastPushedQuantity: number | null;
  lastPushedAt?: string;
  externalListingId?: string;
  lastError?: string;
}

export interface StockSyncEvent {
  id: string;
  at: string;
  productId: string;
  sku: string;
  reason: 'manual_adjust' | 'channel_sale' | 'product_created' | 'product_updated';
  sourceChannel?: CommerceChannel;
  delta: number;
  onHandAfter: number;
  affected: Array<{
    channel: CommerceChannel;
    quantity: number;
    action: 'queued' | 'already_queued' | 'unchanged' | 'not_listed';
  }>;
}

export interface AdsCampaign {
  id: string;
  name: string;
  productId: string;
  platforms: AdsPlatform[];
  executionMode: ExecutionMode;
  status: 'running' | 'scheduled' | 'paused' | 'draft_ready';
  dailyBudgetVnd: number;
  sellingPriceVnd: number;
  targeting: AudienceTargeting;
  metrics: {
    impressions: number;
    clicks: number;
    ctrPercent: number;
    orders: number;
    adSpendVnd: number;
    revenueVnd: number;
    netProfitVnd: number;
    roas: number;
  };
  createdAt: string;
  createdByAgent?: AgentProviderId | 'user';
  /** Mặc định false: robot chỉ điền chiến dịch nháp, người dùng tự bấm Publish trên sàn. */
  autoPublish?: boolean;
}

export interface PricingInput {
  cogsVnd: number;
  packagingVnd: number;
  shippingSubsidyVnd: number;
  platformFeePercent: number;
  paymentFeePercent: number;
  dailyAdBudgetVnd: number;
  estimatedCpcVnd: number;
  baseConversionRatePercent: number;
  competitorAvgPriceVnd: number;
  targetMinMarginPercent: number;
}

export interface PricingTierRecommendation {
  tierKey: 'traffic_magnet' | 'optimal_sweet_spot' | 'margin_shield';
  label: string;
  badge: string;
  suggestedPriceVnd: number;
  discountVsCompetitorPercent: number;
  estimatedCtrPercent: number;
  estimatedCvrPercent: number;
  estimatedDailyClicks: number;
  estimatedDailyOrders: number;
  adCostPerOrderVnd: number;
  platformFeesVnd: number;
  netProfitPerUnitVnd: number;
  netMarginPercent: number;
  estimatedDailyNetProfitVnd: number;
  estimatedMonthlyNetProfitVnd: number;
  roas: number;
  rationale: string;
}

export interface PricingOptimizationResult {
  breakEvenMinPriceBeforeAdsVnd: number;
  safeFloorPriceWithAdsVnd: number;
  breakEvenRoas: number;
  maxAllowableCpaAtSweetSpotVnd: number;
  recommendations: PricingTierRecommendation[];
  priceCurvePoints: Array<{
    priceVnd: number;
    dailyOrders: number;
    netProfitPerOrderVnd: number;
    totalDailyNetProfitVnd: number;
  }>;
}

export interface SocialPostItem {
  id: string;
  title: string;
  caption: string;
  productId: string;
  platforms: SocialPlatform[];
  executionMode: ExecutionMode;
  status: 'published' | 'scheduled' | 'queued_browser' | 'draft';
  scheduledAt: string;
  mediaUrl: string;
  hashtags: string[];
  stats: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
  };
  managedByAgent?: AgentProviderId | 'user';
}

export interface SocialInteractionItem {
  id: string;
  channel: SocialPlatform;
  kind: 'comment' | 'message';
  customerName: string;
  customerHandle: string;
  postTitle?: string;
  content: string;
  intent: 'hot_lead_price' | 'shipping_query' | 'product_detail' | 'feedback';
  status: 'unreplied' | 'ai_drafted' | 'replied';
  receivedAt: string;
  aiSuggestedReply: string;
  finalReply?: string;
  repliedVia?: ExecutionMode;
  repliedBy?: AgentProviderId | 'user';
}

export interface FeatureModuleInfo {
  id: string;
  title: string;
  subtitle: string;
  category: 'active' | 'upcoming';
  phase: string;
  progressPercent: number;
  highlights: string[];
  adapterReadiness: string;
}

export interface AgentProviderProfile {
  id: AgentProviderId;
  name: string;
  vendor: string;
  roleTitle: string;
  cliCommand: string;
  instructionFile: string;
  status: 'ready' | 'running' | 'standby';
  strengths: string[];
  connectedVia: 'workspace_protocol' | 'cli_bridge' | 'api_slot';
}

export interface AgentTaskRun {
  id: string;
  agentId: AgentProviderId;
  prompt: string;
  status: 'completed' | 'in_progress';
  preRunHandoffRead: boolean;
  postRunHandoffWritten: boolean;
  actionsExecuted: string[];
  summary: string;
  startedAt: string;
  completedAt: string;
  handoffLogFile: string;
}

export interface ChannelAdapterSlotStatus {
  platform: AdsPlatform | SocialPlatform;
  domain: 'ads' | 'social';
  browserSessionStatus: 'active_ready' | 'login_required';
  browserProfilePath: string;
  officialApiSlot: {
    sdkInterfaceName: string;
    endpointBaseUrl: string;
    requiredScopes: string[];
    configured: boolean;
    notes: string;
  };
}

export interface DirectoryEntryDoc {
  path: string;
  kind: 'directory' | 'file';
  branchGroup: string;
  responsibility: string;
  usedByAgents: boolean;
}

export interface HandoffSnapshot {
  lastUpdatedAt: string;
  lastAgent: AgentProviderId;
  sessionTitle: string;
  completedItems: string[];
  inProgressItems: string[];
  nextStepsForNextAgent: string[];
  criticalWarnings: string[];
  handoffMarkdown: string;
  projectMemoryMarkdown: string;
  directoryMapMarkdown: string;
  directoryEntries: DirectoryEntryDoc[];
}
