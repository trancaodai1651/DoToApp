import type {
  AdsCampaign,
  AdsPlatform,
  ExecutionMode,
  SocialInteractionItem,
  SocialPlatform,
  SocialPostItem,
} from '../../shared/types';
import type {
  AdapterExecutionReceipt,
  IAdsChannelAdapter,
  ISocialChannelAdapter,
} from './channelTypes';
import { buildOfficialAdsPayloadPreview } from './officialApiSlots';
import { enqueueAutomationJob } from '../jobs/queue';
import { ensureStoreInitialized } from '../store';

/**
 * BrowserSessionAdapter: vận hành KHÔNG CẦN API CHÍNH THỐNG.
 *
 * - `browser_session`: xếp một job thật vào hàng đợi (server/jobs/queue.ts). Worker mở Chrome/Edge
 *   với profile đã đăng nhập của tài khoản, rồi chạy công thức trong server/browser/recipes.ts.
 * - `sandbox_sim`: chỉ mô phỏng để demo, không thao tác trình duyệt nào.
 *
 * Adapter không tự đăng nhập, không vượt CAPTCHA/2FA; gặp xác minh job sẽ chuyển needs_human.
 */

function sandboxReceipt(
  platform: string,
  mode: ExecutionMode,
  steps: string[],
  note: string
): AdapterExecutionReceipt {
  return {
    ok: true,
    platform: platform as AdsPlatform,
    modeUsed: mode,
    externalReferenceId: `sim-${platform}-${Date.now().toString(36)}`,
    stepsLogged: steps,
    humanReviewNote: note,
  };
}

export class BrowserSessionAdsAdapter implements IAdsChannelAdapter {
  public readonly platform: AdsPlatform;
  public readonly mode: ExecutionMode;

  constructor(platform: AdsPlatform, mode: ExecutionMode = 'browser_session') {
    this.platform = platform;
    this.mode = mode;
  }

  async deployCampaign(campaign: AdsCampaign): Promise<AdapterExecutionReceipt> {
    const { targeting } = campaign;
    const label = this.platform.toUpperCase();

    if (this.mode !== 'browser_session') {
      return sandboxReceipt(
        this.platform,
        this.mode,
        [
          `[${label}] Chế độ sandbox: không thao tác trình duyệt thật`,
          `[${label}] Độ tuổi ${targeting.ageMin}-${targeting.ageMax}, bán kính ${targeting.geoPin.radiusKm}km, ngân sách ${campaign.dailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày`,
        ],
        'Đây là mô phỏng. Chuyển sang chế độ Browser Session để chạy trên tài khoản thật.'
      );
    }

    const product = ensureStoreInitialized().products.find((p) => p.id === campaign.productId);
    const job = enqueueAutomationJob({
      kind: 'run_ads',
      account: this.platform,
      refId: campaign.id,
      label: `Chạy ads "${campaign.name}" trên ${label}`,
      payload: {
        campaignName: campaign.name,
        dailyBudgetVnd: campaign.dailyBudgetVnd,
        caption: product ? `${product.name} — ${product.USP}` : campaign.name,
        productName: product?.name ?? '',
        autoPublish: campaign.autoPublish === true,
        ageRange: `${targeting.ageMin}-${targeting.ageMax}`,
        genders: targeting.genders,
        regions: targeting.regions.join(', '),
        radiusKm: targeting.geoPin.radiusKm,
      },
    });

    return {
      ok: true,
      platform: this.platform,
      modeUsed: this.mode,
      externalReferenceId: job.id,
      stepsLogged: [
        `[${label}] Đã xếp job ${job.id} vào hàng đợi trình duyệt`,
        `[${label}] Robot sẽ điền tên chiến dịch, ngân sách và nội dung quảng cáo vào trang tạo chiến dịch`,
        `[${label}] Phần nhắm mục tiêu (độ tuổi, giới tính, bán kính ${targeting.geoPin.radiusKm}km) chưa được tự động điền; cần chỉnh tay trên sàn`,
      ],
      humanReviewNote: campaign.autoPublish
        ? 'Robot sẽ tự bấm Publish. Tiền quảng cáo sẽ bị trừ theo ngân sách.'
        : 'Robot chỉ điền chiến dịch nháp. Bạn mở chiến dịch trên sàn, kiểm tra rồi tự bấm Publish.',
      officialApiPayloadPreview: buildOfficialAdsPayloadPreview(this.platform, campaign),
    };
  }
}

export class BrowserSessionSocialAdapter implements ISocialChannelAdapter {
  public readonly platform: SocialPlatform;
  public readonly mode: ExecutionMode;

  constructor(platform: SocialPlatform, mode: ExecutionMode = 'browser_session') {
    this.platform = platform;
    this.mode = mode;
  }

  async publishPost(post: SocialPostItem): Promise<AdapterExecutionReceipt> {
    const label = this.platform.toUpperCase();

    if (this.mode !== 'browser_session') {
      return sandboxReceipt(
        this.platform,
        this.mode,
        [`[${label}] Chế độ sandbox: bài "${post.title}" chỉ được mô phỏng`],
        'Đây là mô phỏng. Chuyển sang chế độ Browser Session để đăng trên tài khoản thật.'
      );
    }

    const job = enqueueAutomationJob({
      kind: 'publish_post',
      account: this.platform,
      refId: post.id,
      label: `Đăng bài "${post.title}" lên ${label}`,
      payload: {
        title: post.title,
        caption: [post.caption, post.hashtags.join(' ')].filter(Boolean).join('\n\n'),
        mediaUrl: post.mediaUrl,
        scheduledAt: post.scheduledAt,
      },
    });

    return {
      ok: true,
      platform: this.platform,
      modeUsed: this.mode,
      externalReferenceId: job.id,
      stepsLogged: [
        `[${label}] Đã xếp job ${job.id} vào hàng đợi trình duyệt`,
        `[${label}] Robot sẽ đăng ngay. Hẹn giờ đăng chưa được tự động hóa, cần đặt lịch thủ công trên sàn nếu muốn`,
      ],
      humanReviewNote: 'Nếu sàn yêu cầu xác minh bảo mật, job sẽ dừng ở trạng thái "Cần xử lý" để bạn tự xác minh.',
    };
  }

  async sendInteractionReply(
    interaction: SocialInteractionItem,
    replyText: string
  ): Promise<AdapterExecutionReceipt> {
    const label = this.platform.toUpperCase();

    if (this.mode !== 'browser_session') {
      return sandboxReceipt(
        this.platform,
        this.mode,
        [`[${label}] Chế độ sandbox: phản hồi cho ${interaction.customerName} chỉ được mô phỏng`],
        'Đây là mô phỏng.'
      );
    }

    // Chưa có công thức trả lời comment/DM. Không trả về thành công giả.
    return {
      ok: false,
      platform: this.platform,
      modeUsed: this.mode,
      externalReferenceId: '',
      stepsLogged: [
        `[${label}] Chưa tự động hóa trả lời ${interaction.kind === 'comment' ? 'comment' : 'tin nhắn'}. Nội dung: "${replyText.slice(0, 70)}"`,
      ],
      humanReviewNote:
        'Tự động trả lời comment/DM chưa được bật trong phiên bản này. Hãy trả lời trực tiếp trên sàn.',
    };
  }
}
