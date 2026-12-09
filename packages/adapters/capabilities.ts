const commerceRead = {
  browserLogin: 'interactive-pilot',
  identity: 'not-implemented',
  products: 'not-implemented',
  orders: 'manual-export',
  campaigns: 'not-implemented',
  advertising: 'not-implemented',
  financeAndOperations: 'not-implemented',
} as const;

export const capabilities = {
  commerce: { TIKTOK_SHOP: 'manual-export', SHOPEE: 'manual-export' },
  commerceRead: { TIKTOK_SHOP: commerceRead, SHOPEE: commerceRead },
  social: {
    YOUTUBE: 'manual-export', TIKTOK: 'manual-export', THREADS: 'manual-export',
    FACEBOOK_PAGE: 'manual-export', INSTAGRAM: 'manual-export',
  },
  externalWrite: false,
} as const;
