import type {
  FilamentInfo,
  PrinterTargetId,
  SourcedValue,
  ToolAssignmentInput,
  ToolheadPlan,
  ToolMapResult,
} from '../../shared/printing/types';
import { describeFilament, getPrinterTarget, targetFilamentFor, type NozzleVariant } from './profiles/targets';

/**
 * Ánh xạ filament nguồn → đầu in T0–T3 của Creator 5 / 5 Pro.
 * - ≤ số đầu in: mặc định filament i → T(i-1), người dùng có thể đổi.
 * - > số đầu in: BẮT BUỘC người dùng remap (gộp có chủ đích). Không bao giờ bỏ màu im lặng:
 *   mọi filament nguồn phải được gán; màu bị gộp được liệt kê trong `mergedColors`.
 */

export interface ToolMapOptions {
  targetId: PrinterTargetId;
  nozzle?: NozzleVariant;
  assignments?: ToolAssignmentInput[];
  /** Ghi đè profile filament đích theo đầu in (tool → tên profile) */
  toolProfiles?: Record<number, string>;
}

function normType(t: string | null): string {
  return (t ?? '').trim().toUpperCase();
}

const HIGH_TEMP = new Set(['ABS', 'ASA', 'PC', 'PA', 'PAHT', 'PA-CF', 'PPA-CF', 'PPS', 'PPS-CF']);
const LOW_TEMP = new Set(['PLA', 'PLA-CF', 'TPU', 'PVA']);

export function buildToolMap(filaments: FilamentInfo[], options: ToolMapOptions): ToolMapResult {
  const target = getPrinterTarget(options.targetId, options.nozzle ?? 0.4);
  const toolheadCount = target.toolheadCount.value ?? 0;
  const errors: string[] = [];
  const warnings: string[] = [];
  if (toolheadCount === 0) errors.push('Không xác định được số đầu in của máy đích từ profile.');

  const sourceCount = filaments.length;
  let mapping = new Map<number, number>();
  if (options.assignments && options.assignments.length > 0) {
    for (const a of options.assignments) {
      if (!Number.isInteger(a.sourceFilament) || a.sourceFilament < 1 || a.sourceFilament > sourceCount) {
        errors.push(`Filament nguồn ${a.sourceFilament} không tồn tại (dự án có ${sourceCount} filament).`);
        continue;
      }
      if (!Number.isInteger(a.tool) || a.tool < 0 || a.tool >= toolheadCount) {
        errors.push(`Đầu in T${a.tool} không hợp lệ — máy đích chỉ có T0–T${toolheadCount - 1}.`);
        continue;
      }
      if (mapping.has(a.sourceFilament)) {
        errors.push(`Filament ${a.sourceFilament} được gán hai lần.`);
        continue;
      }
      mapping.set(a.sourceFilament, a.tool);
    }
    const unassigned = filaments.filter((f) => !mapping.has(f.index)).map((f) => f.index);
    if (unassigned.length > 0) {
      errors.push(`Chưa gán đầu in cho filament ${unassigned.join(', ')} — không được bỏ màu.`);
    }
  } else if (sourceCount <= toolheadCount) {
    mapping = new Map(filaments.map((f, i) => [f.index, i]));
  }

  const needsRemap = sourceCount > toolheadCount && !(options.assignments && options.assignments.length > 0);
  if (needsRemap) {
    errors.push(
      `Dự án dùng ${sourceCount} filament nhưng ${target.displayName} chỉ có ${toolheadCount} đầu in độc lập. ` +
        'Cần người dùng gán lại (gộp màu có chủ đích) hoặc tách dự án — hệ thống không tự bỏ màu.'
    );
  }

  const assignments = filaments.map((f) => ({
    sourceFilament: f.index,
    tool: mapping.get(f.index) ?? -1,
    color: f.color,
    type: f.type,
  }));

  const process = target.standbyTemperatureDelta;
  const tools: ToolheadPlan[] = [];
  const mergedColors: { tool: number; colors: string[] }[] = [];
  for (let tool = 0; tool < toolheadCount; tool += 1) {
    const src = filaments.filter((f) => mapping.get(f.index) === tool);
    const types = [...new Set(src.map((f) => normType(f.type)).filter(Boolean))];
    const colors = [...new Set(src.map((f) => (f.color ?? '').toUpperCase()).filter(Boolean))];
    const toolWarnings: string[] = [];
    if (types.length > 1) {
      const msg = `T${tool} nhận nhiều loại vật liệu (${types.join(', ')}) — một đầu in không thể in đồng thời nhiều vật liệu.`;
      toolWarnings.push(msg);
      errors.push(msg);
    }
    if (colors.length > 1) {
      mergedColors.push({ tool, colors });
      toolWarnings.push(`T${tool} gộp ${colors.length} màu (${colors.join(', ')}) theo lựa chọn của người dùng.`);
    }
    const profileName = options.toolProfiles?.[tool] ?? (src[0] ? targetFilamentFor(options.targetId, src[0].type, options.nozzle ?? 0.4) : null);
    let nozzleTemperature: SourcedValue<number> = { value: null, source: null, warning: 'Đầu in không dùng' };
    let standbyTemperature: SourcedValue<number> = { value: null, source: null, warning: 'Đầu in không dùng' };
    if (src.length > 0 && !profileName) {
      toolWarnings.push(`Không có profile filament của máy đích cho vật liệu "${src[0].type ?? '?'}" — cần chọn thủ công.`);
      nozzleTemperature = { value: null, source: null, warning: 'Chưa có profile filament đích' };
      standbyTemperature = { value: null, source: null, warning: 'Chưa có profile filament đích' };
    } else if (profileName) {
      try {
        const fp = describeFilament(profileName);
        nozzleTemperature = fp.nozzleTemperature;
        if (fp.nozzleTemperature.value !== null && process.value !== null && target.oozePrevention.value) {
          standbyTemperature = {
            value: fp.nozzleTemperature.value + process.value,
            source: process.source,
            warning: `= nozzle_temperature (${fp.nozzleTemperature.value}) + standby_temperature_delta (${process.value}) khi ooze_prevention = 1`,
          };
        } else {
          standbyTemperature = {
            value: null,
            source: null,
            warning: 'Profile không bật ooze_prevention/standby_temperature_delta — không suy ra nhiệt chờ.',
          };
        }
        if (fp.materialType && types.length > 0 && !types.includes(normType(fp.materialType)) && !normType(fp.materialType).startsWith(types[0])) {
          toolWarnings.push(`Profile ${profileName} (${fp.materialType}) khác vật liệu nguồn (${types.join(', ')}).`);
        }
      } catch (error) {
        toolWarnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    tools.push({
      tool,
      label: `T${tool}`,
      sourceFilaments: src.map((f) => f.index),
      colors,
      materialTypes: types,
      targetFilamentProfile: src.length > 0 ? profileName : null,
      nozzleTemperature,
      standbyTemperature,
      warnings: toolWarnings,
    });
  }

  // Cảnh báo tương thích vật liệu giữa các đầu in
  const usedTypes = [...new Set(tools.flatMap((t) => t.materialTypes))];
  const hasHigh = usedTypes.some((t) => HIGH_TEMP.has(t));
  const hasLow = usedTypes.some((t) => LOW_TEMP.has(t) || t.startsWith('PLA'));
  if (hasHigh && hasLow) {
    warnings.push(`Trộn vật liệu nhiệt cao và thấp (${usedTypes.join(', ')}): nhiệt bàn/buồng in xung đột, độ bám giữa vật liệu kém.`);
  }
  if (usedTypes.some((t) => t.startsWith('PETG')) && usedTypes.some((t) => t.startsWith('PLA'))) {
    warnings.push('PETG và PLA bám dính kém với nhau — chỉ nên dùng làm lớp tiếp xúc support.');
  }
  if (usedTypes.some((t) => t.startsWith('TPU')) && usedTypes.length > 1) {
    warnings.push('TPU in cùng vật liệu cứng: kiểm tra tốc độ chung (TPU có lưu lượng tối đa thấp).');
  }
  const bedTemps = tools
    .map((t) => (t.targetFilamentProfile ? describeFilament(t.targetFilamentProfile).texturedPlateTemp.value : null))
    .filter((v): v is number => v !== null);
  if (bedTemps.length > 1 && Math.max(...bedTemps) - Math.min(...bedTemps) > 20) {
    warnings.push(`Nhiệt bàn khuyến nghị lệch nhau ${Math.min(...bedTemps)}–${Math.max(...bedTemps)} °C giữa các đầu in.`);
  }
  if (usedTypes.some((t) => HIGH_TEMP.has(t)) && target.chamberTemperatureControl.value === false) {
    warnings.push(`${target.displayName} không có điều khiển nhiệt buồng in (support_chamber_temp_control = 0) — vật liệu nhiệt cao dễ cong vênh.`);
  }

  const status: ToolMapResult['status'] = needsRemap ? 'needs_remap' : errors.length > 0 ? 'error' : 'ok';
  return {
    status,
    targetId: options.targetId,
    toolheadCount,
    sourceFilamentCount: sourceCount,
    assignments,
    tools,
    mergedColors,
    errors,
    warnings,
  };
}

/** Profile filament đích theo từng filament nguồn (theo đầu in được gán). */
export function filamentProfilesFromToolMap(map: ToolMapResult): (string | null)[] {
  return map.assignments.map((a) => map.tools.find((t) => t.tool === a.tool)?.targetFilamentProfile ?? null);
}
