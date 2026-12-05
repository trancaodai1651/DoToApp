/**
 * localStorage an toàn: trình duyệt riêng tư, WebView bị chặn bộ nhớ hoặc dữ liệu hỏng
 * đều trả về giá trị mặc định thay vì làm sập giao diện.
 */
export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // bỏ qua: chỉ là tiện ích theo từng thiết bị
  }
}
