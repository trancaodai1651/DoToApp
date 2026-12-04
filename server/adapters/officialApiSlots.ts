import type {
  AdsCampaign,
  AdsPlatform,
  SocialInteractionItem,
  SocialPlatform,
  SocialPostItem,
} from '../../shared/types';
import type {
  AdapterExecutionReceipt,
  IAdsChannelAdapter,
  ISocialChannelAdapter,
} from './channelTypes';

/**
 * Bản ánh xạ sẵn cấu trúc JSON chuẩn cho API Chính Thống tương lai:
 * - Facebook Marketing API v21.0 (act_{id}/adsets với custom_locations lat/lng/radius)
 * - Shopee Open Platform v2 Ads API
 * - TikTok Business API v1.3 (location_ids, age_groups, operating_systems)
 */
export function buildOfficialAdsPayloadPreview(
  platform: AdsPlatform,
  campaign: AdsCampaign
): Record<string, unknown> {
  const { targeting } = campaign;

  if (platform === 'facebook') {
    return {
      api_target: 'Meta Marketing API v21.0 (RESERVED SLOT)',
      campaign_name: campaign.name,
      daily_budget_vnd: campaign.dailyBudgetVnd,
      targeting_spec: {
        age_min: targeting.ageMin,
        age_max: targeting.ageMax,
        genders: targeting.genders === 'male' ? [1] : targeting.genders === 'female' ? [2] : [1, 2],
        geo_locations: {
          custom_locations: [
            {
              latitude: targeting.geoPin.latitude,
              longitude: targeting.geoPin.longitude,
              radius: targeting.geoPin.radiusKm,
              distance_unit: 'kilometer',
              name: targeting.geoPin.label,
            },
          ],
          regions: targeting.regions,
        },
        user_os: targeting.devices,
      },
    };
  }

  if (platform === 'tiktok') {
    return {
      api_target: 'TikTok Business API v1.3 (RESERVED SLOT)',
      campaign_name: campaign.name,
      budget_mode: 'BUDGET_MODE_DAY',
      budget: campaign.dailyBudgetVnd,
      adgroup_targeting: {
        gender:
          targeting.genders === 'male'
            ? 'GENDER_MALE'
            : targeting.genders === 'female'
              ? 'GENDER_FEMALE'
              : 'GENDER_UNLIMITED',
        age_groups: targeting.ageSegments,
        operating_systems: targeting.devices,
        geo_radius_pin: {
          lat: targeting.geoPin.latitude,
          lng: targeting.geoPin.longitude,
          radius_km: targeting.geoPin.radiusKm,
        },
      },
    };
  }

  return {
    api_target: 'Shopee Open Platform Ads API v2 (RESERVED SLOT)',
    campaign_name: campaign.name,
    daily_quota_vnd: campaign.dailyBudgetVnd,
    promoted_price_vnd: campaign.sellingPriceVnd,
    shop_audience_filter: {
      age_range: [targeting.ageMin, targeting.ageMax],
      gender: targeting.genders,
      buyer_regions: targeting.regions,
      warehouse_proximity_km: targeting.geoPin.radiusKm,
    },
  };
}

export class ReservedOfficialAdsApiAdapter implements IAdsChannelAdapter {
  public readonly platform: AdsPlatform;
  public readonly mode = 'official_api_slot' as const;

  constructor(platform: AdsPlatform) {
    this.platform = platform;
  }

  async deployCampaign(campaign: AdsCampaign): Promise<AdapterExecutionReceipt> {
    return {
      ok: true,
      platform: this.platform,
      modeUsed: 'official_api_slot',
      externalReferenceId: `api-slot-${this.platform}-${Date.now().toString(36)}`,
      stepsLogged: [
        `[${this.platform.toUpperCase()} OFFICIAL API SLOT] Đã biên dịch đầy đủ JSON Payload chuẩn chính thống.`,
        `[${this.platform.toUpperCase()} OFFICIAL API SLOT] Đang ở trạng thái chờ gắn Access Token / Partner Key trong mục Cấu hình API tương lai.`,
      ],
      officialApiPayloadPreview: buildOfficialAdsPayloadPreview(this.platform, campaign),
    };
  }
}

export class ReservedOfficialSocialApiAdapter implements ISocialChannelAdapter {
  public readonly platform: SocialPlatform;
  public readonly mode = 'official_api_slot' as const;

  constructor(platform: SocialPlatform) {
    this.platform = platform;
  }

  async publishPost(post: SocialPostItem): Promise<AdapterExecutionReceipt> {
    return {
      ok: true,
      platform: this.platform,
      modeUsed: 'official_api_slot',
      externalReferenceId: `social-api-slot-${this.platform}-${Date.now().toString(36)}`,
      stepsLogged: [
        `[${this.platform.toUpperCase()} OFFICIAL API SLOT] Đã chuẩn bị payload đăng bài "${post.title}" theo chuẩn OAuth2 Graph/Data API.`,
        `[${this.platform.toUpperCase()} OFFICIAL API SLOT] Sẵn sàng kích hoạt ngay khi điền khóa API chính thức.`,
      ],
    };
  }

  async sendInteractionReply(
    interaction: SocialInteractionItem,
    replyText: string
  ): Promise<AdapterExecutionReceipt> {
    return {
      ok: true,
      platform: this.platform,
      modeUsed: 'official_api_slot',
      externalReferenceId: `reply-api-slot-${this.platform}-${Date.now().toString(36)}`,
      stepsLogged: [
        `[${this.platform.toUpperCase()} OFFICIAL API SLOT] Đã đóng gói Webhook Reply cho ${interaction.customerHandle}: "${replyText.slice(0, 50)}..."`,
      ],
    };
  }
}
