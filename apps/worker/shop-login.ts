import type { Page } from 'playwright';
import type { ShopLoginControls,ShopPlatform,ShopVerification } from '../../packages/contracts/shop-browser.js';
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
const signIn=/^(?:đăng nhập|log in)$/i;

export async function shopVerification(page:Page,platform:ShopPlatform):Promise<ShopVerification|undefined> {
  if (platform!=='TIKTOK_SHOP'||new URL(page.url()).origin!=='https://seller-vn.tiktok.com') return;
  const blocked=page.getByText(/không thể đăng nhập[.!]?\s*h[aã]y cập nhật lên phiên bản ứng dụng mới nhất|(?:couldn.t|can.t|unable to)\s+(?:log|sign) in[.!]?\s*(?:please )?(?:update|upgrade) (?:the |to the )?latest (?:app )?version/i);
  if (await blocked.filter({visible:true}).count()) return 'UPDATE_REQUIRED';
  const heading=page.getByText(/^(xác minh (?:2|hai) bước|2[- ]step verification|two[- ]step verification)$/i);
  if (await heading.filter({visible:true}).count()) return 'VERIFY';
}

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

export async function submitShopCredentials(page:Page,platform:ShopPlatform,account:string,password:string) {
  const entry=new URL(page.url());
  const fields=shopLoginFields(platform,entry);
  if (!fields) throw new RuleError('Mở biểu mẫu đăng nhập chính thức của sàn trước khi gửi.',409);
  try {
    if (entry.origin==='https://seller-vn.tiktok.com') {
      const usesEmail=account.includes('@');
      if (!usesEmail&&!/^\+?[0-9]{7,16}$/.test(account))
        throw new RuleError('Dùng email hoặc số điện thoại Seller Center. Tên người dùng TikTok cần chọn Đăng nhập bằng tài khoản TikTok.',400);
      const name=usesEmail?'email':'mobile';
      if (!await page.locator(`input[name="${name}"][autocomplete="username"]:visible`).count()) {
        const option=usesEmail?/^(đăng nhập bằng email|log in with email)$/i:/^(đăng nhập bằng số điện thoại|log in with phone number)$/i;
        await page.getByText(option).filter({visible:true}).click({timeout:2000});
      }
    }
    const current=new URL(page.url());
    if (current.origin!==entry.origin||current.pathname!==entry.pathname) throw new Error('Login form changed');
    const user=page.locator(fields.account+':visible');
    const secret=page.locator(fields.password+':visible');
    const button=page.getByRole('button',{name:signIn}).filter({visible:true});
    if (await user.count()!==1||await secret.count()!==1||await button.count()!==1) throw new Error('Ambiguous login form');
    // The handles stay tied to these elements if Seller Center navigates or replaces the form.
    const userField=await user.elementHandle({timeout:1200});
    const passField=await secret.elementHandle({timeout:1200});
    const submit=await button.elementHandle({timeout:1200});
    try {
      if (page.url()!==current.href) throw new Error('Login form changed');
      await userField.fill(account,{timeout:1800});
      await passField.fill(password,{timeout:1800});
      await submit.click({timeout:2800,noWaitAfter:true});
    } finally {
      await Promise.allSettled([userField.dispose(),passField.dispose(),submit.dispose()]);
    }
  } catch (error) {
    if (error instanceof RuleError) throw error;
    throw new RuleError('Chưa xác nhận được việc gửi biểu mẫu. Kiểm tra cửa sổ Seller Center trước khi thử lại.',409);
  }
}
