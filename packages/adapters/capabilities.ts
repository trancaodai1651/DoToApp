export const capabilities = {
  commerce: { TIKTOK_SHOP: 'manual-export', SHOPEE: 'manual-export' },
  social: {
    YOUTUBE: 'manual-export', TIKTOK: 'manual-export', THREADS: 'manual-export',
    FACEBOOK_PAGE: 'manual-export', INSTAGRAM: 'manual-export',
  },
  externalWrite: false,
} as const;
