import type { AutomationJobKind, BrowserAccountId } from '../../shared/types';
import type { Step } from './steps';

/**
 * Công thức thao tác trên từng sàn / mạng xã hội, theo loại tác vụ.
 *
 * !!! CẢNH BÁO: Mọi URL và nhãn (label/nút) bên dưới được viết từ kiến thức chung về giao diện
 * của các nền tảng, CHƯA được kiểm thử trên tài khoản thật. Giao diện sàn thay đổi thường xuyên.
 * Khi một bước thất bại, hãy mở đúng trang đó trong cửa sổ tài khoản, chỉnh nhãn/URL ở đây,
 * rồi chạy lại tác vụ.
 *
 * Quy tắc an toàn đã áp dụng:
 * - Chạy ads chỉ điền chiến dịch nháp. Bước bấm Publish chỉ chạy khi `autoPublish` = true.
 * - Không có bước nào nhập mật khẩu. Phiên đăng nhập lấy từ profile trình duyệt.
 */

export type RecipeKey = `${BrowserAccountId}:${AutomationJobKind}`;

const SELLER_SHOPEE_PRODUCT_NEW = 'https://seller.shopee.vn/portal/product/new';
const SELLER_SHOPEE_PRODUCT_LIST = 'https://seller.shopee.vn/portal/product/list/all';
const SELLER_TIKTOK_SHOP_PRODUCT_NEW = 'https://seller-vn.tiktok.com/product/create';
const SELLER_TIKTOK_SHOP_PRODUCT_LIST = 'https://seller-vn.tiktok.com/product/list';

/** Điền form sản phẩm dùng chung cho Shopee và TikTok Shop (cùng ý nghĩa trường, khác nhãn). */
function productFormSteps(labels: {
  name: string;
  sku: string;
  price: string;
  stock: string;
  description: string;
  submit: string;
}): Step[] {
  return [
    { op: 'fill', label: labels.name, value: '{{productName}}' },
    { op: 'fill', label: labels.sku, value: '{{sku}}' },
    { op: 'fill', label: labels.price, value: '{{price}}' },
    { op: 'fill', label: labels.stock, value: '{{quantity}}' },
    { op: 'fill', label: labels.description, value: '{{description}}', when: 'description' },
    { op: 'upload', file: '{{imagePath}}', when: 'imagePath' },
    { op: 'click', name: labels.submit },
  ];
}

/** Tìm sản phẩm theo SKU trong danh sách rồi mở trang chỉnh sửa. */
function openProductBySkuSteps(listUrl: string, searchLabel: string): Step[] {
  return [
    { op: 'goto', url: listUrl },
    { op: 'fill', label: searchLabel, value: '{{sku}}' },
    { op: 'press', key: 'Enter' },
    { op: 'wait', ms: 1500 },
    { op: 'click', name: 'Chỉnh sửa | Edit', role: 'link' },
  ];
}

export const RECIPES: Partial<Record<RecipeKey, Step[]>> = {
  // ---------- Đăng bài mạng xã hội ----------
  'facebook:publish_post': [
    { op: 'goto', url: 'https://business.facebook.com/latest/composer' },
    { op: 'fill', label: 'Viết gì đó | Write something | Nội dung', value: '{{caption}}' },
    { op: 'upload', file: '{{mediaPath}}', when: 'mediaPath' },
    { op: 'click', name: 'Đăng | Publish | Post' },
  ],
  'instagram:publish_post': [
    { op: 'goto', url: 'https://www.instagram.com/' },
    { op: 'click', name: 'Tạo | Create | New post', role: 'link' },
    { op: 'upload', file: '{{mediaPath}}', when: 'mediaPath' },
    { op: 'fill', label: 'Viết chú thích | Write a caption', value: '{{caption}}' },
    { op: 'click', name: 'Chia sẻ | Share | Đăng | Post' },
  ],
  'threads:publish_post': [
    { op: 'goto', url: 'https://www.threads.net/' },
    { op: 'click', name: 'Tạo | Create | New thread', role: 'link' },
    { op: 'fill', label: "Bạn đang nghĩ gì? | What's new? | Nội dung", value: '{{caption}}' },
    { op: 'upload', file: '{{mediaPath}}', when: 'mediaPath' },
    { op: 'click', name: 'Đăng | Post' },
  ],
  'youtube:publish_post': [
    { op: 'goto', url: 'https://studio.youtube.com' },
    { op: 'click', name: 'Tạo | Create' },
    { op: 'click', name: 'Tải video lên | Upload videos', role: 'menuitem' },
    { op: 'upload', file: '{{mediaPath}}', when: 'mediaPath' },
    { op: 'fill', label: 'Tiêu đề | Title', value: '{{title}}' },
    { op: 'fill', label: 'Mô tả | Description', value: '{{caption}}' },
    { op: 'click', name: 'Lưu | Save | Publish | Xuất bản' },
  ],
  'tiktok:publish_post': [
    { op: 'goto', url: 'https://www.tiktok.com/tiktokstudio/upload' },
    { op: 'upload', file: '{{mediaPath}}', when: 'mediaPath' },
    { op: 'fill', label: 'Mô tả | Caption | Description', value: '{{caption}}' },
    { op: 'click', name: 'Đăng | Post | Publish' },
  ],

  // ---------- Chạy ads (chỉ điền nháp trừ khi autoPublish) ----------
  'facebook:run_ads': [
    { op: 'goto', url: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns' },
    { op: 'click', name: 'Tạo | Create' },
    { op: 'fill', label: 'Tên chiến dịch | Campaign name', value: '{{campaignName}}' },
    { op: 'fill', label: 'Ngân sách | Budget', value: '{{dailyBudgetVnd}}' },
    { op: 'fill', label: 'Nội dung quảng cáo | Primary text | Ad copy', value: '{{caption}}' },
    { op: 'click', name: 'Xuất bản | Publish', when: 'autoPublish' },
  ],
  'tiktok:run_ads': [
    { op: 'goto', url: 'https://ads.tiktok.com/i18n/manage/campaign/create' },
    { op: 'fill', label: 'Tên chiến dịch | Campaign name', value: '{{campaignName}}' },
    { op: 'fill', label: 'Ngân sách | Budget', value: '{{dailyBudgetVnd}}' },
    { op: 'fill', label: 'Nội dung quảng cáo | Ad text', value: '{{caption}}' },
    { op: 'click', name: 'Xuất bản | Publish', when: 'autoPublish' },
  ],
  'shopee:run_ads': [
    { op: 'goto', url: 'https://seller.shopee.vn/portal/marketing/ads' },
    { op: 'click', name: 'Tạo | Create | Thêm quảng cáo' },
    { op: 'fill', label: 'Tên quảng cáo | Ad name', value: '{{campaignName}}' },
    { op: 'fill', label: 'Ngân sách | Budget', value: '{{dailyBudgetVnd}}' },
    { op: 'click', name: 'Xác nhận | Confirm | Xuất bản', when: 'autoPublish' },
  ],

  // ---------- Thêm / cập nhật / đồng bộ sản phẩm ----------
  'shopee:add_product': [
    { op: 'goto', url: SELLER_SHOPEE_PRODUCT_NEW },
    ...productFormSteps({
      name: 'Tên sản phẩm | Product name',
      sku: 'SKU | Mã sản phẩm | Seller SKU',
      price: 'Giá | Price',
      stock: 'Kho hàng | Stock | Số lượng',
      description: 'Mô tả sản phẩm | Product description',
      submit: 'Đăng sản phẩm | Lưu và đăng | Submit',
    }),
  ],
  'shopee:update_product': [
    ...openProductBySkuSteps(SELLER_SHOPEE_PRODUCT_LIST, 'Tìm kiếm | Search'),
    { op: 'fill', label: 'Tên sản phẩm | Product name', value: '{{productName}}', when: 'productName' },
    { op: 'fill', label: 'Giá | Price', value: '{{price}}', when: 'price' },
    { op: 'click', name: 'Lưu | Save' },
  ],
  'shopee:sync_stock': [
    ...openProductBySkuSteps(SELLER_SHOPEE_PRODUCT_LIST, 'Tìm kiếm | Search'),
    { op: 'fill', label: 'Kho hàng | Stock | Số lượng', value: '{{quantity}}' },
    { op: 'click', name: 'Lưu | Save' },
  ],
  'tiktok_shop:add_product': [
    { op: 'goto', url: SELLER_TIKTOK_SHOP_PRODUCT_NEW },
    ...productFormSteps({
      name: 'Tên sản phẩm | Product name',
      sku: 'SKU | Seller SKU | Mã sản phẩm',
      price: 'Giá | Price',
      stock: 'Số lượng tồn kho | Stock | Kho hàng',
      description: 'Mô tả sản phẩm | Product description',
      submit: 'Gửi duyệt | Submit | Lưu và đăng',
    }),
  ],
  'tiktok_shop:update_product': [
    ...openProductBySkuSteps(SELLER_TIKTOK_SHOP_PRODUCT_LIST, 'Tìm kiếm | Search'),
    { op: 'fill', label: 'Tên sản phẩm | Product name', value: '{{productName}}', when: 'productName' },
    { op: 'fill', label: 'Giá | Price', value: '{{price}}', when: 'price' },
    { op: 'click', name: 'Lưu | Save' },
  ],
  'tiktok_shop:sync_stock': [
    ...openProductBySkuSteps(SELLER_TIKTOK_SHOP_PRODUCT_LIST, 'Tìm kiếm | Search'),
    { op: 'fill', label: 'Số lượng tồn kho | Stock | Kho hàng', value: '{{quantity}}' },
    { op: 'click', name: 'Lưu | Save' },
  ],
};

export function getRecipe(account: BrowserAccountId, kind: AutomationJobKind): Step[] | undefined {
  return RECIPES[`${account}:${kind}`];
}
