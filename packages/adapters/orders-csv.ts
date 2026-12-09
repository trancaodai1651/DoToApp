import { parse } from 'csv-parse/sync';
import { orderEvent, type OrderEvent } from '../contracts/index.js';

export const orderCsvColumns = ['order_id', 'status', 'updated_at', 'product_id', 'variant_id', 'quantity'];
export function parseOrders(csv: string): OrderEvent[] {
  const records = parse(csv, {
    bom: true, skip_empty_lines: true, max_record_size: 4096,
    columns: (header: string[]) => {
      if (header.length !== orderCsvColumns.length || header.some((key, i) => key !== orderCsvColumns[i])) {
        throw new Error('Tiêu đề CSV phải đúng mẫu dữ liệu đơn hàng.');
      }
      return header;
    },
  }) as Record<string, string>[];
  if (!records.length || records.length > 2000) throw new Error('Mỗi tệp cần từ 1 đến 2.000 dòng hàng.');
  const events = new Map<string, OrderEvent>();
  for (const record of records) {
    const rawQuantity = record.quantity ?? '';
    const parsed = orderEvent.safeParse({
      orderId: record.order_id, state: record.status, updatedAt: record.updated_at,
      lines: [{
        product: record.product_id, variant: record.variant_id,
        quantity: /^\d+$/.test(rawQuantity) ? Number(rawQuantity) : NaN,
      }],
    });
    if (!parsed.success) throw new Error('Dòng hàng có mã, giờ, trạng thái hoặc số lượng sai mẫu.');
    const next = parsed.data;
    next.updatedAt = new Date(next.updatedAt).toISOString();
    const old = events.get(next.orderId);
    if (old && (old.state !== next.state || old.updatedAt !== next.updatedAt))
      throw new Error('Mỗi tệp chỉ được chứa một ảnh chụp đầy đủ cho từng đơn.');
    if (old) {
      const line = next.lines[0]!;
      if (old.lines.length >= 100 || old.lines.some(item => item.product === line.product && item.variant === line.variant))
        throw new Error('Đơn bị trùng biến thể hoặc vượt 100 dòng.');
      old.lines.push(line);
    } else {
      events.set(next.orderId, next);
    }
  }
  const compare = (a:string,b:string) => a<b?-1:a>b?1:0;
  return [...events.values()].map(event => ({
    ...event, lines: event.lines.sort((a, b) => compare(JSON.stringify(a),JSON.stringify(b))),
  })).sort((a, b) => compare(a.orderId,b.orderId));
}
