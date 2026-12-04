import type {
  AdsCampaign,
  AdsPlatform,
  ExecutionMode,
  SocialInteractionItem,
  SocialPlatform,
  SocialPostItem,
} from '../../shared/types';

export interface AdapterExecutionReceipt {
  ok: boolean;
  platform: AdsPlatform | SocialPlatform;
  modeUsed: ExecutionMode;
  externalReferenceId: string;
  stepsLogged: string[];
  humanReviewNote?: string;
  officialApiPayloadPreview?: Record<string, unknown>;
}

export interface IAdsChannelAdapter {
  readonly platform: AdsPlatform;
  readonly mode: ExecutionMode;
  deployCampaign(campaign: AdsCampaign): Promise<AdapterExecutionReceipt>;
}

export interface ISocialChannelAdapter {
  readonly platform: SocialPlatform;
  readonly mode: ExecutionMode;
  publishPost(post: SocialPostItem): Promise<AdapterExecutionReceipt>;
  sendInteractionReply(
    interaction: SocialInteractionItem,
    replyText: string
  ): Promise<AdapterExecutionReceipt>;
}
