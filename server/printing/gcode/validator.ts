import type { GcodeIssue, GcodeValidationReport, PrinterTargetId } from '../../../shared/printing/types';
import { getPrinterTarget, resolvedMachine, type NozzleVariant } from '../profiles/targets';

/**
 * Kiểm tra TĨNH G-code (không gửi tới máy in):
 * - Toạ độ đùn trong vùng in (printable_area/printable_height của profile đích), di chuyển không đùn ngoài vùng → cảnh báo.
 * - Nhiệt độ: so với dải nozzle_temperature_range_high cao nhất của các profile filament đích đã ghim (nguồn có thật);
 *   giới hạn cứng tuỳ chọn do người dùng nhập.
 * - Đổi đầu in: chỉ T0..T(n-1); đùn bằng đầu in chưa được gia nhiệt → lỗi.
 * - Lệnh nguy hiểm (ghi EEPROM, reset, cập nhật firmware…) → lỗi; lệnh lạ → cảnh báo.
 */

export interface GcodeValidateOptions {
  targetId: PrinterTargetId;
  nozzle?: NozzleVariant;
  /** Giới hạn cứng do người dùng nhập (không có trong profile chính thức). */
  maxNozzleTemp?: number;
  maxBedTemp?: number;
  maxIssues?: number;
}

const KNOWN = new Set([
  'G0', 'G1', 'G2', 'G3', 'G4', 'G10', 'G11', 'G17', 'G21', 'G28', 'G29', 'G90', 'G91', 'G92',
  'M17', 'M18', 'M82', 'M83', 'M84', 'M104', 'M105', 'M106', 'M107', 'M109', 'M114', 'M117', 'M118',
  'M140', 'M141', 'M190', 'M191', 'M201', 'M203', 'M204', 'M205', 'M220', 'M221', 'M400', 'M73',
  'M486', 'M25', 'M24', 'M900', 'M593', 'M1002', 'M622', 'M623',
  // Klipper (gcode_flavor = klipper trong profile Creator 5)
  'EXCLUDE_OBJECT_DEFINE', 'EXCLUDE_OBJECT_START', 'EXCLUDE_OBJECT_END', 'SET_PRESSURE_ADVANCE',
  'SET_VELOCITY_LIMIT', 'SET_RETRACTION', 'BED_MESH_CALIBRATE', 'TURN_OFF_HEATERS', 'SET_FAN_SPEED',
  'TIMELAPSE_TAKE_FRAME', 'SET_PRINT_STATS_INFO', 'SET_GCODE_OFFSET', 'RESPOND',
]);

const DANGEROUS: Record<string, string> = {
  M500: 'Ghi cấu hình vào EEPROM',
  M501: 'Nạp lại EEPROM (ghi đè thiết lập đang chạy)',
  M502: 'Khôi phục cài đặt gốc firmware',
  M504: 'Kiểm tra/ghi EEPROM',
  M997: 'Cập nhật firmware',
  M999: 'Khởi động lại sau lỗi',
  M303: 'Tự động dò PID (gia nhiệt kéo dài)',
  M851: 'Đổi Z-offset đầu dò',
  M206: 'Đổi gốc toạ độ (home offset)',
  M260: 'Gửi dữ liệu I2C',
  M43: 'Debug chân điều khiển',
  M112: 'Dừng khẩn cấp',
  M302: 'Cho phép đùn nguội',
  SAVE_CONFIG: 'Ghi cấu hình Klipper và khởi động lại',
  FIRMWARE_RESTART: 'Khởi động lại firmware Klipper',
  RESTART: 'Khởi động lại Klipper',
};

/** Ngưỡng an toàn tối thiểu khi đùn (giống mặc định chống đùn nguội của firmware Marlin/Klipper: 170 °C). */
const MIN_EXTRUDE_TEMP = 170;

function parseWords(line: string): Map<string, number> {
  const words = new Map<string, number>();
  const re = /([A-Z])\s*(-?\d*\.?\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) words.set(m[1], Number(m[2]));
  return words;
}

/** Các khoá G-code mẫu trong profile máy (start/end/đổi đầu/đổi lớp/tạm dừng). */
const PROFILE_GCODE_KEYS = [
  'machine_start_gcode',
  'machine_end_gcode',
  'change_filament_gcode',
  'before_layer_change_gcode',
  'layer_change_gcode',
  'machine_pause_gcode',
  'time_lapse_gcode',
];

/**
 * Lệnh/macro xuất hiện trong G-code mẫu của CHÍNH profile chính thức máy đích (vd. PRINT_START, SM_PRINT_* của
 * Snapmaker U1) được coi là đã biết cho máy đó. Lệnh nguy hiểm vẫn luôn bị chặn trước bước này.
 */
export function profileGcodeCommands(targetId: PrinterTargetId, nozzle: NozzleVariant = 0.4): Set<string> {
  const machine = resolvedMachine(targetId, nozzle);
  const out = new Set<string>();
  for (const key of PROFILE_GCODE_KEYS) {
    const v = machine.values[key];
    if (typeof v !== 'string') continue;
    for (const line of v.split(/\r?\n/)) {
      const m = /^\s*([A-Z][A-Z0-9_]*)(?=\s|$)/.exec(line.replace(/;.*$/, ''));
      if (m && !/^[GMT]\d/.test(m[1])) out.add(m[1]);
    }
  }
  return out;
}

export function validateGcode(text: string, options: GcodeValidateOptions): GcodeValidationReport {
  const target = getPrinterTarget(options.targetId, options.nozzle ?? 0.4);
  const targetKnown = profileGcodeCommands(options.targetId, options.nozzle ?? 0.4);
  const area = target.printableArea.value;
  const height = target.printableHeight.value;
  const toolCount = target.toolheadCount.value ?? 0;
  const maxIssues = options.maxIssues ?? 500;
  const issues: GcodeIssue[] = [];
  let truncated = false;
  const add = (line: number, severity: GcodeIssue['severity'], code: string, message: string) => {
    if (issues.length >= maxIssues) {
      truncated = true;
      return;
    }
    issues.push({ line, severity, code, message });
  };

  const sourcedHigh = target.filamentProfiles
    .map((f) => f.nozzleTemperatureRangeHigh.value)
    .filter((v): v is number => v !== null);
  const profileMaxNozzle = sourcedHigh.length > 0 ? Math.max(...sourcedHigh) : null;

  const counts: Record<string, number> = {};
  const unknown = new Set<string>();
  const toolSequence: number[] = [];
  const toolTemps = new Map<number, number>();
  const coldReported = new Set<number>();
  let activeTool: number | null = null;
  let absXYZ = true;
  let absE = true;
  const pos = { X: 0, Y: 0, Z: 0, E: 0 };
  let moveCount = 0;
  let maxNozzle: number | null = null;
  let maxBed: number | null = null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let extruded = false;
  let warnedNoTool = false;
  let outsideTravelReported = 0;
  let outsideExtrudeReported = 0;
  const eps = 1e-6;

  const lines = text.split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const code = rawLine.replace(/;.*$/, '').trim();
    if (!code) return;
    const upper = code.toUpperCase();
    const head = upper.split(/\s+/)[0];
    let cmd = head;
    const tMatch = /^T(\d+)$/.exec(head);
    if (/^[GM]\d+(\.\d+)?$/.test(head)) cmd = head.replace(/^([GM])0*(\d)/, '$1$2');
    counts[tMatch ? 'T' : cmd] = (counts[tMatch ? 'T' : cmd] ?? 0) + 1;

    if (tMatch) {
      const tool = Number(tMatch[1]);
      if (tool >= toolCount) {
        add(lineNo, 'error', 'invalid_tool', `T${tool} không tồn tại — ${target.displayName} chỉ có T0–T${toolCount - 1}`);
      } else {
        if (activeTool === tool) add(lineNo, 'info', 'redundant_tool_change', `Đổi sang T${tool} trong khi đang dùng T${tool}`);
        toolSequence.push(tool);
      }
      activeTool = tool;
      return;
    }
    if (DANGEROUS[cmd]) {
      add(lineNo, 'error', 'dangerous_command', `${cmd}: ${DANGEROUS[cmd]} — không được có trong file in`);
      return;
    }
    if (!KNOWN.has(cmd)) {
      if (!targetKnown.has(cmd)) unknown.add(cmd);
      return;
    }
    const w = parseWords(upper.slice(head.length));
    switch (cmd) {
      case 'G90':
        absXYZ = true;
        absE = true;
        break;
      case 'G91':
        absXYZ = false;
        absE = false;
        break;
      case 'M82':
        absE = true;
        break;
      case 'M83':
        absE = false;
        break;
      case 'G92':
        for (const k of ['X', 'Y', 'Z', 'E'] as const) if (w.has(k)) pos[k] = w.get(k) as number;
        break;
      case 'G28':
        // Về gốc: không biết toạ độ chính xác sau home trên máy đích → giữ nguyên (chỉ dùng cho đùn)
        break;
      case 'M104':
      case 'M109': {
        const s = w.get('S') ?? w.get('R');
        const tool = w.has('T') ? (w.get('T') as number) : activeTool ?? 0;
        if (w.has('T') && tool >= toolCount) add(lineNo, 'error', 'invalid_tool', `${cmd} T${tool} không tồn tại trên máy đích`);
        if (s !== undefined) {
          toolTemps.set(tool, s);
          maxNozzle = Math.max(maxNozzle ?? s, s);
          if (options.maxNozzleTemp !== undefined && s > options.maxNozzleTemp) {
            add(lineNo, 'error', 'nozzle_temp_limit', `Nhiệt đầu phun ${s} °C vượt giới hạn nhập ${options.maxNozzleTemp} °C`);
          } else if (profileMaxNozzle !== null && s > profileMaxNozzle) {
            add(lineNo, 'warning', 'nozzle_temp_above_profiles', `Nhiệt đầu phun ${s} °C cao hơn mọi dải nhiệt filament đã ghim (tối đa ${profileMaxNozzle} °C)`);
          }
        }
        break;
      }
      case 'M140':
      case 'M190': {
        const s = w.get('S') ?? w.get('R');
        if (s !== undefined) {
          maxBed = Math.max(maxBed ?? s, s);
          if (options.maxBedTemp !== undefined && s > options.maxBedTemp) {
            add(lineNo, 'error', 'bed_temp_limit', `Nhiệt bàn ${s} °C vượt giới hạn nhập ${options.maxBedTemp} °C`);
          }
        }
        break;
      }
      case 'M141':
      case 'M191': {
        const s = w.get('S') ?? 0;
        if (s > 0 && target.chamberTemperatureControl.value === false) {
          add(lineNo, 'warning', 'chamber_unsupported', `${cmd} S${s}: ${target.displayName} không có điều khiển nhiệt buồng in (support_chamber_temp_control = 0)`);
        }
        break;
      }
      case 'G0':
      case 'G1':
      case 'G2':
      case 'G3': {
        moveCount += 1;
        for (const k of ['X', 'Y', 'Z'] as const) {
          if (w.has(k)) pos[k] = absXYZ ? (w.get(k) as number) : pos[k] + (w.get(k) as number);
        }
        let extruding = false;
        if (w.has('E')) {
          const e = w.get('E') as number;
          const delta = absE ? e - pos.E : e;
          pos.E = absE ? e : pos.E + e;
          extruding = delta > 0 && (w.has('X') || w.has('Y') || w.has('Z'));
          if (delta > 0) {
            if (activeTool === null && !warnedNoTool) {
              warnedNoTool = true;
              add(lineNo, 'info', 'implicit_tool', 'Đùn trước lệnh chọn đầu in — giả định T0');
              activeTool = 0;
            }
            const tool = activeTool ?? 0;
            const temp = toolTemps.get(tool);
            if ((temp === undefined || temp < MIN_EXTRUDE_TEMP) && !coldReported.has(tool)) {
              coldReported.add(tool);
              add(lineNo, 'error', 'cold_extrusion', `Đùn bằng T${tool} khi chưa đặt nhiệt (hoặc < ${MIN_EXTRUDE_TEMP} °C)`);
            }
          }
        }
        if (area && height !== null) {
          const outside =
            pos.X < area.minX - eps || pos.X > area.maxX + eps || pos.Y < area.minY - eps || pos.Y > area.maxY + eps || pos.Z > height + eps || pos.Z < -eps;
          if (outside) {
            if (extruding) {
              if (outsideExtrudeReported < 20) add(lineNo, 'error', 'extrude_out_of_bounds', `Đùn ngoài vùng in tại X${pos.X} Y${pos.Y} Z${pos.Z}`);
              outsideExtrudeReported += 1;
            } else {
              if (outsideTravelReported < 20) add(lineNo, 'warning', 'travel_out_of_bounds', `Di chuyển ngoài vùng in tại X${pos.X} Y${pos.Y} Z${pos.Z}`);
              outsideTravelReported += 1;
            }
          }
        }
        if (extruding) {
          extruded = true;
          const p = [pos.X, pos.Y, pos.Z];
          for (let i = 0; i < 3; i += 1) {
            min[i] = Math.min(min[i], p[i]);
            max[i] = Math.max(max[i], p[i]);
          }
        }
        break;
      }
      default:
        break;
    }
  });

  if (!area || height === null) add(0, 'warning', 'no_bounds_source', 'Profile đích không có vùng in — bỏ qua kiểm tra toạ độ');
  if (options.maxNozzleTemp === undefined) {
    add(0, 'info', 'no_hardware_temp_limit', 'Profile chính thức không khai báo nhiệt đầu phun tối đa của phần cứng; chỉ so với dải nhiệt filament đã ghim.');
  }
  if (unknown.size > 0) {
    add(0, 'warning', 'unknown_commands', `Lệnh không nhận diện: ${[...unknown].slice(0, 30).join(', ')}`);
  }
  if (outsideExtrudeReported > 20) add(0, 'error', 'extrude_out_of_bounds', `Tổng ${outsideExtrudeReported} lệnh đùn ngoài vùng in`);
  if (outsideTravelReported > 20) add(0, 'warning', 'travel_out_of_bounds', `Tổng ${outsideTravelReported} lệnh di chuyển ngoài vùng in`);
  if (truncated) issues.push({ line: 0, severity: 'warning', code: 'issues_truncated', message: `Chỉ hiển thị ${maxIssues} vấn đề đầu tiên` });

  const hasError = issues.some((i) => i.severity === 'error');
  const hasWarning = issues.some((i) => i.severity === 'warning');
  return {
    status: hasError ? 'fail' : hasWarning ? 'warning' : 'pass',
    targetId: options.targetId,
    lineCount: lines.length,
    moveCount,
    extrudingBounds: extruded ? { min, max } : null,
    toolSequence,
    toolChangeCount: toolSequence.length,
    maxNozzleTempSeen: maxNozzle,
    maxBedTempSeen: maxBed,
    commandCounts: counts,
    unknownCommands: [...unknown],
    issues,
    note: 'Kiểm tra tĩnh, không gửi lệnh tới máy in. Kết quả không thay thế việc chạy thử có giám sát.',
  };
}
