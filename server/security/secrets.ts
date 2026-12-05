import { runProcess } from '../core/supervisor';
import { findOnPath } from '../providers/executables';

/**
 * Lưu secret (token GitHub, token Cloudflare Tunnel...) vào kho bảo mật của hệ điều hành:
 * - macOS: Keychain qua `security`.
 * - Windows: Credential Manager qua PowerShell + CredWrite/CredRead (secret truyền qua stdin).
 * - Linux: Secret Service qua `secret-tool` (secret truyền qua stdin).
 * Không có kho → báo lỗi rõ ràng, KHÔNG lưu plaintext vào SQLite/settings.
 */

const SERVICE = 'doto-app';
const ACCOUNT = /^[A-Za-z0-9:_.-]{1,80}$/;

export class SecretStoreUnavailableError extends Error {}

function check(account: string): void {
  if (!ACCOUNT.test(account)) throw new Error('Tên secret không hợp lệ');
}

const WIN_SCRIPT = (mode: 'read' | 'write' | 'delete', target: string) => `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class DotoCred {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten; public int CredentialBlobSize; public IntPtr CredentialBlob;
    public int Persist; public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName; }
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CredWrite(ref CREDENTIAL c, int f);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CredRead(string t, int type, int f, out IntPtr c);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CredDelete(string t, int type, int f);
  [DllImport("advapi32.dll")] public static extern void CredFree(IntPtr c);
}
"@
$target = '${target}'
if ('${mode}' -eq 'write') {
  $secret = [Console]::In.ReadToEnd()
  $bytes = [Text.Encoding]::Unicode.GetBytes($secret)
  $c = New-Object DotoCred+CREDENTIAL
  $c.Type = 1; $c.TargetName = $target; $c.Persist = 2; $c.UserName = 'doto'
  $c.CredentialBlobSize = $bytes.Length
  $c.CredentialBlob = [Runtime.InteropServices.Marshal]::AllocHGlobal($bytes.Length)
  [Runtime.InteropServices.Marshal]::Copy($bytes, 0, $c.CredentialBlob, $bytes.Length)
  if (-not [DotoCred]::CredWrite([ref]$c, 0)) { exit 2 }
} elseif ('${mode}' -eq 'read') {
  $p = [IntPtr]::Zero
  if (-not [DotoCred]::CredRead($target, 1, 0, [ref]$p)) { exit 3 }
  $c = [Runtime.InteropServices.Marshal]::PtrToStructure($p, [type][DotoCred+CREDENTIAL])
  $s = [Runtime.InteropServices.Marshal]::PtrToStringUni($c.CredentialBlob, $c.CredentialBlobSize / 2)
  [DotoCred]::CredFree($p)
  [Console]::Out.Write($s)
} else {
  if (-not [DotoCred]::CredDelete($target, 1, 0)) { exit 3 }
}
`;

async function run(command: string, args: string[], stdin?: string): Promise<{ code: number | null; out: string }> {
  const r = await runProcess({ command, args, cwd: process.cwd(), timeoutMs: 20_000, stdin });
  return { code: r.exitCode, out: r.stdout.replace(/\n$/, '') };
}

export function secretBackend(): 'keychain' | 'credential_manager' | 'secret_service' | 'unavailable' {
  if (process.platform === 'darwin') return 'keychain';
  if (process.platform === 'win32') return 'credential_manager';
  return findOnPath(['secret-tool']) ? 'secret_service' : 'unavailable';
}

export async function setSecret(account: string, value: string): Promise<void> {
  check(account);
  if (!value || value.length > 10_000) throw new Error('Secret rỗng hoặc quá dài');
  const backend = secretBackend();
  if (backend === 'keychain') {
    // `security` chỉ nhận secret qua argv; tiến trình tồn tại rất ngắn và chỉ chạy trên máy host.
    const r = await run('security', ['add-generic-password', '-U', '-a', account, '-s', SERVICE, '-w', value]);
    if (r.code !== 0) throw new Error('Không ghi được vào Keychain');
  } else if (backend === 'credential_manager') {
    const r = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_SCRIPT('write', `${SERVICE}:${account}`)], value);
    if (r.code !== 0) throw new Error('Không ghi được vào Credential Manager');
  } else if (backend === 'secret_service') {
    const r = await run('secret-tool', ['store', '--label', `DoToApp ${account}`, 'service', SERVICE, 'account', account], value);
    if (r.code !== 0) throw new Error('Không ghi được vào Secret Service');
  } else {
    throw new SecretStoreUnavailableError('Máy này không có kho secret của hệ điều hành (cần secret-tool trên Linux)');
  }
}

export async function getSecret(account: string): Promise<string | null> {
  check(account);
  const backend = secretBackend();
  let r: { code: number | null; out: string };
  if (backend === 'keychain') r = await run('security', ['find-generic-password', '-a', account, '-s', SERVICE, '-w']);
  else if (backend === 'credential_manager') r = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_SCRIPT('read', `${SERVICE}:${account}`)]);
  else if (backend === 'secret_service') r = await run('secret-tool', ['lookup', 'service', SERVICE, 'account', account]);
  else return null;
  return r.code === 0 && r.out ? r.out : null;
}

export async function deleteSecret(account: string): Promise<void> {
  check(account);
  const backend = secretBackend();
  if (backend === 'keychain') await run('security', ['delete-generic-password', '-a', account, '-s', SERVICE]);
  else if (backend === 'credential_manager') await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_SCRIPT('delete', `${SERVICE}:${account}`)]);
  else if (backend === 'secret_service') await run('secret-tool', ['clear', 'service', SERVICE, 'account', account]);
}
