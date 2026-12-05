import type { BrowserAccountId } from '../../shared/types';

export interface BrowserAccountDef {
  id: BrowserAccountId;
  label: string;
  /** Trang đăng nhập mở ra để người dùng tự đăng nhập. App KHÔNG nhập mật khẩu thay người dùng. */
  loginUrl: string;
  /** URL dùng để đọc cookie của phiên đăng nhập. */
  cookieUrl: string;
  /**
   * Tên cookie cho biết đã đăng nhập. Đây là heuristic: sàn có thể đổi tên cookie.
   * Nếu trạng thái "đã đăng nhập" sai, chỉnh danh sách này và kiểm tra lại trên tài khoản thật.
   */
  sessionCookieNames: string[];
}

export const BROWSER_ACCOUNTS: BrowserAccountDef[] = [
  {
    id: 'facebook',
    label: 'Facebook (Meta Business)',
    loginUrl: 'https://www.facebook.com/login',
    cookieUrl: 'https://www.facebook.com/',
    sessionCookieNames: ['c_user', 'xs'],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    loginUrl: 'https://www.instagram.com/accounts/login/',
    cookieUrl: 'https://www.instagram.com/',
    sessionCookieNames: ['sessionid'],
  },
  {
    id: 'threads',
    label: 'Threads',
    loginUrl: 'https://www.threads.net/login',
    cookieUrl: 'https://www.threads.net/',
    sessionCookieNames: ['sessionid'],
  },
  {
    id: 'youtube',
    label: 'YouTube (Google)',
    loginUrl: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://studio.youtube.com',
    cookieUrl: 'https://www.youtube.com/',
    sessionCookieNames: ['SAPISID', '__Secure-3PAPISID'],
  },
  {
    id: 'tiktok',
    label: 'TikTok (Studio & Ads Manager)',
    loginUrl: 'https://www.tiktok.com/login',
    cookieUrl: 'https://www.tiktok.com/',
    sessionCookieNames: ['sessionid', 'sid_tt'],
  },
  {
    id: 'shopee',
    label: 'Shopee Seller Center',
    loginUrl: 'https://seller.shopee.vn/account/signin',
    cookieUrl: 'https://seller.shopee.vn/',
    sessionCookieNames: ['SPC_EC', 'SPC_ST'],
  },
  {
    id: 'tiktok_shop',
    label: 'TikTok Shop Seller Center',
    loginUrl: 'https://seller-vn.tiktok.com/',
    cookieUrl: 'https://seller-vn.tiktok.com/',
    sessionCookieNames: ['sessionid', 'sid_tt', 'sessionid_ss'],
  },
];

export function getBrowserAccount(id: string): BrowserAccountDef | undefined {
  return BROWSER_ACCOUNTS.find((a) => a.id === id);
}
