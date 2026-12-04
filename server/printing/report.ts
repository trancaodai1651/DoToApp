import type { CompatibilityReport, SettingValue } from '../../shared/printing/types';

const CLASS_LABEL: Record<string, string> = {
  A_portable: 'A — Mang sang được',
  B_calibrated: 'B — Hiệu chuẩn (đã kẹp)',
  C_machine: 'C — Đặc thù máy',
  D_unsupported: 'D — Không hỗ trợ',
};

function cell(v: SettingValue | null): string {
  if (v === null) return '—';
  const s = Array.isArray(v) ? v.join(', ') : v;
  const oneLine = s.replace(/\r?\n/g, '⏎').replace(/\|/g, '\\|');
  return oneLine.length > 80 ? `${oneLine.slice(0, 77)}…` : oneLine || '""';
}

const yesNo = (v: boolean | null) => (v === null ? 'chưa kiểm tra' : v ? 'GIỐNG' : 'KHÁC');

export function renderReportMarkdown(r: CompatibilityReport, options: { maxRows?: number } = {}): string {
  const L: string[] = [];
  L.push(`# Báo cáo tương thích — ${r.source.fileName} → ${r.target.displayName}`);
  L.push('');
  L.push(`- Thời điểm: ${r.generatedAt}`);
  L.push(`- Loại file nguồn: \`${r.source.kind}\` (SHA-256 \`${r.source.sha256}\`)`);
  L.push(`- File xuất: ${r.output ? `\`${r.output.fileName}\` (SHA-256 \`${r.output.sha256}\`)` : 'KHÔNG tạo (bị chặn)'}`);
  L.push(`- Kết luận: **${r.verdict === 'blocked' ? 'BỊ CHẶN' : 'Đã chuyển đổi — BẮT BUỘC slice lại cho máy đích'}**`);
  L.push(`- Profile máy: \`${r.target.machineProfile}\`, process: \`${r.target.processProfile}\` (chưa hiệu chuẩn)`);
  L.push(`- Slice: ${r.slicing.status} — ${r.slicing.note}`);
  if (r.blockers.length > 0) {
    L.push('', '## Lý do chặn');
    for (const b of r.blockers) L.push(`- ${b}`);
  }
  L.push('', '## Số lượng trước / sau', '', '| Hạng mục | Trước | Sau |', '|---|---|---|');
  const c = r.counts;
  const row = (label: string, a: number, b: number | null) => L.push(`| ${label} | ${a} | ${b ?? '—'} |`);
  row('Object', c.objectsBefore, c.objectsAfter);
  row('Volume (part + modifier)', c.volumesBefore, c.volumesAfter);
  row('Plate', c.platesBefore, c.platesAfter);
  row('Đỉnh', c.verticesBefore, c.verticesAfter);
  row('Tam giác', c.trianglesBefore, c.trianglesAfter);
  row('Filament', c.filamentsBefore, c.filamentsAfter);
  L.push('');
  L.push(`- Hash hình học: ${yesNo(r.geometryHashEqual)} (\`${r.geometryHashBefore.slice(0, 16)}…\` → \`${r.geometryHashAfter?.slice(0, 16) ?? '—'}…\`)`);
  L.push(`- Transform: ${yesNo(r.transformsEqual)}`);
  L.push(`- Dữ liệu sơn (màu/support/seam): ${yesNo(r.paintPreserved)}`);
  L.push(`- Màu trước: ${r.colorsBefore.join(', ') || '—'}`);
  L.push(`- Màu sau: ${r.colorsAfter?.join(', ') ?? '—'}`);
  L.push('', '## Vùng in', '', `- Vùng in máy đích: ${r.bounds.targetVolume} — trạng thái: **${r.bounds.status}**`, `- ${r.bounds.note}`);
  for (const o of r.bounds.oversizeObjects) L.push(`- Quá khổ: ${o.name ?? o.id} (${o.size.join(' × ')} mm)`);

  L.push('', '## Ánh xạ đầu in', '', '| Đầu in | Filament nguồn | Màu | Vật liệu | Profile đích | Nhiệt in | Nhiệt chờ |', '|---|---|---|---|---|---|---|');
  for (const t of r.toolMap.tools) {
    L.push(
      `| ${t.label} | ${t.sourceFilaments.join(', ') || '—'} | ${t.colors.join(', ') || '—'} | ${t.materialTypes.join(', ') || '—'} | ${t.targetFilamentProfile ?? '—'} | ${t.nozzleTemperature.value ?? '—'} | ${t.standbyTemperature.value ?? '—'} |`
    );
  }
  for (const e of r.toolMap.errors) L.push(`- LỖI: ${e}`);
  for (const w of r.toolMap.warnings) L.push(`- Cảnh báo: ${w}`);

  L.push('', '## Thiết lập', '');
  for (const [k, v] of Object.entries(r.settings.counts)) L.push(`- ${CLASS_LABEL[k] ?? k}: ${v} khoá`);
  for (const [k, v] of Object.entries(r.settings.statusCounts)) L.push(`- Trạng thái \`${k}\`: ${v}`);
  const rows = r.settings.rows.filter((x) => x.original !== null || x.warning !== null);
  const max = options.maxRows ?? 400;
  L.push('', '| Khoá | Nhóm | Gốc (Bambu) | Đích (Flashforge) | Trạng thái | Cảnh báo |', '|---|---|---|---|---|---|');
  for (const x of rows.slice(0, max)) {
    L.push(`| \`${x.key}\` | ${x.settingClass.slice(0, 1)} | ${cell(x.original)} | ${cell(x.target)} | ${x.status} | ${(x.warning ?? '').replace(/\|/g, '\\|')} |`);
  }
  if (rows.length > max) L.push(`| … | | | | | còn ${rows.length - max} dòng trong báo cáo JSON |`);

  L.push('', '## Không hỗ trợ / bị loại');
  for (const u of r.unsupported) L.push(`- ${u}`);
  for (const e of r.removedEntries) L.push(`- Đã loại: ${e}`);
  for (const e of r.modifiedEntries) L.push(`- Đã sửa: ${e}`);
  for (const e of r.addedEntries) L.push(`- Thêm: ${e}`);
  if (r.warnings.length > 0) {
    L.push('', '## Cảnh báo');
    for (const w of [...new Set(r.warnings)]) L.push(`- ${w}`);
  }
  L.push('', '## Nguồn profile');
  for (const s of r.target.profileSources) L.push(`- ${s.project} @ \`${s.commit}\` (${s.ref}) — \`${s.file}\``);
  L.push('');
  return L.join('\n');
}
