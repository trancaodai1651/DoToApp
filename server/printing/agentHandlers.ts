import fs from 'node:fs';
import path from 'node:path';
import { isNozzleSupported, isPrinterTargetId, printerTargetIdList, targetNozzles, type NozzleVariant } from './profiles/targets';
import type { PrinterTargetId } from '../../shared/printing/types';
import { NonRetryableError, type ExecutionContext, type TaskHandler } from '../core/scheduler';
import { runProcess } from '../core/supervisor';
import { RUNTIME_DIR } from '../paths';
import { calculateCost, parseCostInput, CostInputError } from './cost';
import { writeSlicerProfileFiles } from './profiles/export';
import { ProjectStore } from './projectStore';
import { renderReportMarkdown } from './report';
import { buildSliceArgs, getSlicerStatus, normalizeExitCode, BAMBU_CLI_EXIT_CODES } from './slicer';
import { read3mf } from './threemf/reader';
import { convert3mf } from './threemf/writer';
import { buildToolMap, filamentProfilesFromToolMap } from './toolmap';

/**
 * Handler cho các agent in 3D. Chúng thao tác trên project đã tải lên 3D Printing Studio
 * (`printingProjectId`), dùng đúng logic của module in 3D, và ghi kết quả vào output/ của task.
 * File gốc không bao giờ bị ghi đè.
 */

function store(): ProjectStore {
  return new ProjectStore(path.join(RUNTIME_DIR, 'printing', 'projects'));
}

function params(ctx: ExecutionContext): { id: string; targetId: PrinterTargetId; nozzle: NozzleVariant } {
  const id = String(ctx.task.input.printingProjectId ?? '');
  if (!id) throw new NonRetryableError('Cần printingProjectId (tải file lên 3D Printing Studio trước)');
  const targetId = ctx.task.input.targetId ?? 'flashforge_creator_5_pro';
  if (!isPrinterTargetId(targetId)) throw new NonRetryableError(`targetId phải là một trong: ${printerTargetIdList()}`);
  const nozzle = Number(ctx.task.input.nozzle ?? 0.4);
  if (!isNozzleSupported(targetId, nozzle)) {
    throw new NonRetryableError(`nozzle phải là ${targetNozzles(targetId).join(', ')} cho máy ${targetId}`);
  }
  return { id, targetId, nozzle };
}

function writeOut(ctx: ExecutionContext, name: string, data: unknown): string {
  fs.writeFileSync(path.join(ctx.workspace.dirs.output, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  return `output/${name}`;
}

function convertProject(ctx: ExecutionContext) {
  const { id, targetId, nozzle } = params(ctx);
  const projects = store();
  const meta = projects.meta(id);
  const result = convert3mf(new Uint8Array(projects.readOriginal(id)), null, { targetId, nozzle, sourceFileName: meta.fileName });
  return { id, targetId, nozzle, projects, meta, result };
}

export const PRINTING_HANDLERS: Record<string, TaskHandler> = {
  async printing_convert(ctx) {
    ctx.step('Đọc và chuyển đổi 3MF');
    const { id, targetId, projects, result } = convertProject(ctx);
    const outputs = [writeOut(ctx, 'compatibility-report.json', result.report), writeOut(ctx, 'compatibility-report.md', renderReportMarkdown(result.report))];
    if (result.output) {
      const name = `converted-${targetId}-${new Date().toISOString().replace(/[:.]/g, '-')}.3mf`;
      projects.writeOutput(id, name, result.output);
      fs.writeFileSync(path.join(ctx.workspace.dirs.output, name), result.output);
      outputs.push(`output/${name}`);
    }
    const blocked = !result.output;
    if (blocked) throw new NonRetryableError(`Không tạo được 3MF: ${result.toolMap.errors.join(' ') || 'xem compatibility-report'}`);
    return { summary: `Đã chuyển đổi sang ${targetId} (file gốc giữ nguyên)`, outputs, data: { toolMapStatus: result.toolMap.status } };
  },

  async printing_toolmap(ctx) {
    const { id, targetId, nozzle } = params(ctx);
    const read = read3mf(new Uint8Array(store().readOriginal(id)));
    const map = buildToolMap(read.analysis.filaments, { targetId, nozzle });
    const out = writeOut(ctx, 'tool-map.json', map);
    if (map.status !== 'ok') throw new NonRetryableError(`Cần remap: ${map.errors.join(' ')}`);
    return { summary: `${read.analysis.filaments.length} filament → ${map.tools.filter((t) => t.sourceFilaments.length).length} đầu in`, outputs: [out], data: { status: map.status } };
  },

  async printing_profile(ctx) {
    const { result } = convertProject(ctx);
    if (!result.comparison) throw new NonRetryableError('File không chứa thông số in để so sánh');
    const out = writeOut(ctx, 'settings-comparison.json', result.comparison);
    return { summary: `So sánh ${result.comparison.rows.length} thông số`, outputs: [out] };
  },

  async printing_cost(ctx) {
    try {
      const breakdown = calculateCost(parseCostInput(ctx.task.input.cost ?? ctx.task.input));
      const out = writeOut(ctx, 'print-cost.json', breakdown);
      return { summary: `Giá thành bản in tính xong`, outputs: [out], data: breakdown as unknown as Record<string, unknown> };
    } catch (error) {
      if (error instanceof CostInputError) throw new NonRetryableError(error.message);
      throw error;
    }
  },

  async printing_slice(ctx) {
    const { id, targetId, nozzle } = params(ctx);
    const status = await getSlicerStatus();
    if (status.status !== 'available' || !status.executablePath) {
      throw new NonRetryableError(`Chưa có BambuStudio sidecar: ${status.guidance.join(' ')}`);
    }
    const projects = store();
    const input = String(ctx.task.input.convertedFile ?? '');
    if (!/^converted-[A-Za-z0-9._-]+\.3mf$/.test(input)) throw new NonRetryableError('convertedFile phải là converted-*.3mf (chạy agent Chuyển đổi 3MF trước)');
    const read = read3mf(new Uint8Array(projects.readOutput(id, input)));
    const map = buildToolMap(read.analysis.filaments, { targetId, nozzle });
    if (map.status !== 'ok') throw new NonRetryableError(map.errors.join(' '));
    const profiles = filamentProfilesFromToolMap(map);
    if (profiles.some((p) => p === null)) throw new NonRetryableError('Chưa đủ profile filament cho mọi đầu in');
    const files = writeSlicerProfileFiles(path.join(ctx.workspace.dirs.temp, 'profiles'), targetId, nozzle, profiles as string[]);
    const outDir = ctx.workspace.dirs.output;
    const args = buildSliceArgs({ input3mf: projects.outputPath(id, input), outputDir: outDir, settingsFiles: files.settingsFiles, filamentFiles: files.filamentFiles });
    ctx.step('Slicing bằng BambuStudio');
    const r = await runProcess({
      command: status.executablePath,
      args,
      cwd: ctx.workspace.dirs.temp,
      timeoutMs: ctx.task.timeoutMs,
      signal: ctx.signal,
      onSpawn: ctx.onPid,
      onStdoutLine: (l) => ctx.log(l, 'stdout'),
      onStderrLine: (l) => ctx.log(l, 'stderr'),
    });
    const code = normalizeExitCode(r.exitCode);
    if (r.cancelled) throw new Error('Bị hủy');
    if (code !== 0) throw new NonRetryableError(`BambuStudio lỗi: ${code === null ? 'không rõ' : BAMBU_CLI_EXIT_CODES[code] ?? `mã ${code}`}`);
    return { summary: 'Slicing xong (G-code chưa được gửi tới máy in)', outputs: fs.readdirSync(outDir).map((f) => `output/${f}`) };
  },
};
