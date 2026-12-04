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
