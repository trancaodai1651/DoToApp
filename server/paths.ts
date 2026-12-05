import path from 'node:path';

/**
 * Đường dẫn dữ liệu chạy của worker.
 * - Dev / web: mặc định là thư mục gốc repo (ghi `.agent-memory/` và `.doto-data/` ở đó).
 * - Desktop (Tauri): app đặt DOTO_DATA_DIR = thư mục dữ liệu ứng dụng của hệ điều hành,
 *   để không ghi vào thư mục cài đặt.
 */
export const ROOT_DIR = process.cwd();
export const DATA_DIR = process.env.DOTO_DATA_DIR
  ? path.resolve(process.env.DOTO_DATA_DIR)
  : ROOT_DIR;

export const RUNTIME_DIR = path.join(DATA_DIR, '.doto-data');
export const PROFILES_DIR = path.join(RUNTIME_DIR, 'browser-profiles');
export const MEMORY_DIR = path.join(DATA_DIR, '.agent-memory');

export function profileDirFor(accountId: string): string {
  return path.join(PROFILES_DIR, accountId);
}
