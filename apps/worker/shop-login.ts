import type { Page } from 'playwright';
import type { ShopLoginControls,ShopPlatform } from '../../packages/contracts/shop-browser.js';
import { RuleError } from '../api/fault.js';

export function shopLoginFields(platform:ShopPlatform,url:URL) {
  if (url.username||url.password) return;
  const path=url.pathname.replace(/\/$/,'');
  if (platform==='TIKTOK_SHOP'&&url.origin==='https://seller-vn.tiktok.com'&&path==='/account/login') {
    return {account:'input[autocomplete="username"]:is([name="mobile"],[name="email"])',password:'input[name="password"][type="password"]',switchPassword:false};
  }
  if (platform==='TIKTOK_SHOP'&&url.origin==='https://www.tiktok.com'&&/^\/login\/phone-or-email(?:\/(email|phone-password))?$/.test(path)) {
    return {account:'input:is([name="mobile"],[name="email"],[name="username"])',password:'input[type="password"]',switchPassword:true};
  }
  if (platform==='SHOPEE'&&url.origin==='https://accounts.shopee.vn'&&path==='/seller/login') {
    return {account:'input[name="loginKey"]',password:'input[name="password"][type="password"]',switchPassword:false};
  }
}

const passwordOption=/^(?:đăng nhập bằng mật khẩu|log in with password)$/i;

export async function shopLoginControls(page:Page,platform:ShopPlatform):Promise<ShopLoginControls|undefined> {
  const fields=shopLoginFields(platform,new URL(page.url()));
  if (!fields) return;
  const [account,password]=await Promise.all([page.locator(fields.account+':visible').count(),page.locator(fields.password+':visible').count()]);
  const switchPassword=fields.switchPassword&&await page.getByText(passwordOption).filter({visible:true}).count()===1;
  return {account:account===1,password:password===1&&!switchPassword,switchPassword};
}

export async function useShopLoginControl(page:Page,platform:ShopPlatform,field:'account'|'password'|'switch-password') {
  const fields=shopLoginFields(platform,new URL(page.url()));
  const controls=await shopLoginControls(page,platform);
  if (!fields||!controls) throw new RuleError('Mở trang đăng nhập chính thức của sàn trước khi nhập tài khoản.',409);
  try {
    if (field==='switch-password'&&controls.switchPassword) {
      await page.getByText(passwordOption).filter({visible:true}).click({timeout:2000});
      return;
    }
    if (field!=='switch-password'&&controls[field]) {
      const input=page.locator(fields[field]+':visible');
      const current=shopLoginFields(platform,new URL(page.url()));
      if (current?.[field]===fields[field]&&await input.isEditable({timeout:1500})) {
        await input.focus({timeout:1500});
        return;
      }
    }
  } catch {
    // Do not expose the page, typed data or Playwright diagnostics to the client.
  }
  throw new RuleError('Ô đăng nhập chưa sẵn sàng. Hãy kiểm tra trang của sàn rồi thử lại.',409);
}
