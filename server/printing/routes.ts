import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { spawn } from 'node:child_process';
import type {
  PrinterTargetId,
  SettingAction,
  SettingDecision,
  ToolAssignmentInput,
} from '../../shared/printing/types';
import { RUNTIME_DIR } from '../paths';
import { calculateCost, CostInputError, parseCostInput } from './cost';
import { BambuAdapter } from './devices/bambu';
import { FlashforgeAdapter } from './devices/flashforge';
import { SnapmakerAdapter } from './devices/snapmaker';
import { InMemoryPrinterLock } from './devices/lock';
import type { PhysicalAction, PrinterAdapter } from './devices/types';
import { validateGcode } from './gcode/validator';
import { meshTo3mf, MeshImportError, parseObj, parseStl } from './mesh/import';
import { PresetError, PresetStore } from './presets';
import { buildPreview } from './preview';
import { writeSlicerProfileFiles } from './profiles/export';
import {
  getPrinterTarget,
  isNozzleSupported,
  isPrinterTargetId,
  listPrinterTargets,
  printerTargetIdList,
  targetFilamentNames,
  targetNozzles,
  type NozzleVariant,
} from './profiles/targets';
import { ProjectStore, ProjectStoreError, detectUploadKind, sanitizeFileName } from './projectStore';
import { renderReportMarkdown } from './report';
import { buildUniversalPreset, compareSettings } from './settings/converter';
import { getSlicerStatus, SliceJobManager } from './slicer';
import { read3mf, ThreeMfError } from './threemf/reader';
import { convert3mf } from './threemf/writer';
import { buildToolMap, filamentProfilesFromToolMap } from './toolmap';
import { ZipSecurityError } from './zip';

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
export const MAX_GCODE_BYTES = 200 * 1024 * 1024;
const NORMALIZED_SOURCE = 'normalized-source.3mf';

export interface PrintingRouterOptions {
  baseDir?: string;
  spawner?: typeof spawn;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SETTING_ACTIONS: SettingAction[] = ['keep', 'target_default', 'auto', 'override'];

function parseTarget(v: unknown): PrinterTargetId {
  if (!isPrinterTargetId(v)) throw new HttpError(400, `targetId phải là một trong: ${printerTargetIdList()}`);
  return v;
}

function parseNozzle(v: unknown, targetId: PrinterTargetId): NozzleVariant {
  if (v === undefined || v === null || v === '') return 0.4;
  const n = Number(v);
  if (!isNozzleSupported(targetId, n)) {
    throw new HttpError(400, `nozzle phải là ${targetNozzles(targetId).join(', ')} cho máy ${targetId}`);
  }
  return n;
}

function parseAssignments(v: unknown): ToolAssignmentInput[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v) || v.length > 64) throw new HttpError(400, 'assignments phải là mảng (tối đa 64)');
  return v.map((a, i) => {
    const r = (a ?? {}) as Record<string, unknown>;
    const sourceFilament = Number(r.sourceFilament);
    const tool = Number(r.tool);
    if (!Number.isInteger(sourceFilament) || !Number.isInteger(tool)) throw new HttpError(400, `assignments[${i}] không hợp lệ`);
    return { sourceFilament, tool };
  });
}

function parseToolProfiles(v: unknown, targetId: PrinterTargetId, nozzle: NozzleVariant): Record<number, string> | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'toolProfiles phải là object');
  const out: Record<number, string> = {};
  for (const [k, name] of Object.entries(v as Record<string, unknown>)) {
    const tool = Number(k);
    if (!Number.isInteger(tool) || tool < 0 || tool > 15) throw new HttpError(400, `Đầu in "${k}" không hợp lệ`);
    if (typeof name !== 'string' || !targetFilamentNames(targetId, nozzle).includes(name)) {
      throw new HttpError(400, `Profile filament "${String(name)}" không thuộc dữ liệu đã ghim của máy ${targetId} (đầu phun ${nozzle} mm)`);
    }
    out[tool] = name;
  }
  return out;
}

function parseDecisions(v: unknown): SettingDecision[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v) || v.length > 2000) throw new HttpError(400, 'decisions phải là mảng (tối đa 2000)');
  return v.map((d, i) => {
    const r = (d ?? {}) as Record<string, unknown>;
    if (typeof r.key !== 'string' || !/^[a-z0-9_]{1,80}$/.test(r.key)) throw new HttpError(400, `decisions[${i}].key không hợp lệ`);
    if (!SETTING_ACTIONS.includes(r.action as SettingAction)) throw new HttpError(400, `decisions[${i}].action không hợp lệ`);
    const out: SettingDecision = { key: r.key, action: r.action as SettingAction };
    if (r.action === 'override') {
      const val = r.value;
      const ok =
        (typeof val === 'string' && val.length <= 4096) ||
        (Array.isArray(val) && val.length <= 64 && val.every((x) => typeof x === 'string' && x.length <= 4096));
      if (!ok) throw new HttpError(400, `decisions[${i}].value không hợp lệ`);
      out.value = val as string | string[];
    }
    return out;
  });
}

function sendError(res: Response, error: unknown) {
  if (error instanceof HttpError || error instanceof ProjectStoreError || error instanceof PresetError) {
    res.status(error.status).json({ error: error.message });
  } else if (error instanceof ZipSecurityError) {
    res.status(400).json({ error: error.message, code: error.code });
  } else if (error instanceof ThreeMfError) {
    res.status(422).json({ error: error.message, code: error.code });
  } else if (error instanceof CostInputError || error instanceof MeshImportError) {
    res.status(400).json({ error: error.message });
  } else {
    console.error('[printing]', error);
    res.status(500).json({ error: 'Lỗi xử lý nội bộ' });
  }
}

type Handler = (req: Request, res: Response) => Promise<void> | void;
const wrap = (fn: Handler) => async (req: Request, res: Response, _next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    sendError(res, error);
  }
};

function param(req: Request, name: string): string {
  const v = req.params[name];
  return typeof v === 'string' ? v : '';
}

export function createPrintingRouter(options: PrintingRouterOptions = {}): express.Router {
  const router = express.Router();
  const baseDir = options.baseDir ?? path.join(RUNTIME_DIR, 'printing');
  const projects = new ProjectStore(path.join(baseDir, 'projects'));
  const presets = new PresetStore(baseDir);
  const slices = new SliceJobManager(options.spawner);
  const lock = new InMemoryPrinterLock();
  const adapters: Record<string, PrinterAdapter> = {
    bambu: new BambuAdapter(),
    flashforge: new FlashforgeAdapter(),
    snapmaker: new SnapmakerAdapter(),
  };
  const json = express.json({ limit: '2mb' });

  const sourceBytes = (id: string): Uint8Array => {
    const meta = projects.meta(id);
    if (meta.uploadKind === '3mf') return new Uint8Array(projects.readOriginal(id));
    return new Uint8Array(projects.readOutput(id, NORMALIZED_SOURCE));
  };

  router.get('/printing/targets', (_req, res) => {
    res.json({ targets: listPrinterTargets() });
  });

  router.get(
    '/printing/targets/:id',
    wrap((req, res) => {
      const targetId = parseTarget(param(req, 'id'));
      res.json({ target: getPrinterTarget(targetId, parseNozzle(req.query.nozzle, targetId)) });
    })
  );

  router.get(
    '/printing/projects',
    wrap((_req, res) => {
      res.json({ projects: projects.list() });
    })
  );

  router.post(
    '/printing/projects',
    express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
    wrap((req, res) => {
      const rawName = typeof req.query.fileName === 'string' ? req.query.fileName : '';
      if (!rawName) throw new HttpError(400, 'Thiếu tham số fileName');
      const fileName = sanitizeFileName(rawName);
      const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (data.length === 0) throw new HttpError(400, 'File rỗng');
      const uploadKind = detectUploadKind(fileName, data);
      let normalized: Uint8Array;
      if (uploadKind === '3mf') normalized = new Uint8Array(data);
      else if (uploadKind === 'stl') normalized = meshTo3mf(fileName, parseStl(data));
      else normalized = meshTo3mf(fileName, parseObj(data.toString('utf8')));
      const { analysis } = read3mf(normalized); // phân tích trước khi lưu: file hỏng/độc hại bị từ chối
      const meta = projects.create(fileName, data, uploadKind, uploadKind === '3mf' ? analysis.kind : uploadKind);
      if (uploadKind !== '3mf') projects.writeOutput(meta.id, NORMALIZED_SOURCE, normalized);
      res.status(201).json({ project: meta, analysis });
    })
  );

  router.get(
    '/printing/projects/:id/analysis',
    wrap((req, res) => {
      const id = param(req, 'id');
      res.json({ project: projects.meta(id), analysis: read3mf(sourceBytes(id)).analysis, outputs: projects.listOutputs(id) });
    })
  );

  router.get(
    '/printing/projects/:id/preview',
    wrap((req, res) => {
      res.json(buildPreview(sourceBytes(param(req, 'id'))));
    })
  );

  router.post(
    '/printing/projects/:id/toolmap',
    json,
    wrap((req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const { analysis } = read3mf(sourceBytes(param(req, 'id')));
      const targetId = parseTarget(body.targetId);
      const nozzle = parseNozzle(body.nozzle, targetId);
      res.json(
        buildToolMap(analysis.filaments, {
          targetId,
          nozzle,
          assignments: parseAssignments(body.assignments),
          toolProfiles: parseToolProfiles(body.toolProfiles, targetId, nozzle),
        })
      );
    })
  );

  router.post(
    '/printing/projects/:id/settings/compare',
    json,
    wrap((req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetId = parseTarget(body.targetId);
      const nozzle = parseNozzle(body.nozzle, targetId);
      const read = read3mf(sourceBytes(param(req, 'id')));
      const map = buildToolMap(read.analysis.filaments, {
        targetId,
        nozzle,
        assignments: parseAssignments(body.assignments),
        toolProfiles: parseToolProfiles(body.toolProfiles, targetId, nozzle),
      });
      const comparison = compareSettings(read.projectSettings, {
        targetId,
        nozzle,
        filamentProfiles: filamentProfilesFromToolMap(map),
        decisions: parseDecisions(body.decisions),
      });
      res.json({ comparison, toolMap: map });
    })
  );

  router.post(
    '/printing/projects/:id/convert',
    json,
    wrap((req, res) => {
      const id = param(req, 'id');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetId = parseTarget(body.targetId);
      const nozzle = parseNozzle(body.nozzle, targetId);
      const meta = projects.meta(id);
      const bytes = sourceBytes(id);
      const result = convert3mf(bytes, null, {
        targetId,
        nozzle,
        sourceFileName: meta.fileName,
        assignments: parseAssignments(body.assignments),
        toolProfiles: parseToolProfiles(body.toolProfiles, targetId, nozzle),
        decisions: parseDecisions(body.decisions),
      });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const stem = `${targetId}-${stamp}`;
      const outputs: string[] = [];
      if (result.output) {
        const name = `converted-${stem}.3mf`;
        result.report.output = { fileName: name, sha256: result.report.output?.sha256 ?? '' };
        projects.writeOutput(id, name, result.output);
        outputs.push(name);
        if (result.comparison) {
          const preset = buildUniversalPreset(
            `${meta.fileName} → ${targetId}`,
            result.comparison,
            { targetId, nozzle, filamentProfiles: filamentProfilesFromToolMap(result.toolMap) },
            result.toolMap.tools.map((t) => ({ tool: t.tool, nozzleTemperature: t.nozzleTemperature.value, standbyTemperature: t.standbyTemperature.value }))
          );
          const presetName = `universal-preset-${stem}.json`;
          projects.writeOutput(id, presetName, JSON.stringify(preset, null, 2));
          outputs.push(presetName);
        }
      }
      const reportJson = `report-${stem}.json`;
      const reportMd = `report-${stem}.md`;
      projects.writeOutput(id, reportJson, JSON.stringify(result.report, null, 2));
      projects.writeOutput(id, reportMd, renderReportMarkdown(result.report));
      outputs.push(reportJson, reportMd);
      res.status(result.output ? 201 : 422).json({ report: result.report, outputs });
    })
  );

  router.get(
    '/printing/projects/:id/outputs/:name',
    wrap((req, res) => {
      const name = param(req, 'name');
      const data = projects.readOutput(param(req, 'id'), name);
      const type = name.endsWith('.json')
        ? 'application/json; charset=utf-8'
        : name.endsWith('.md')
          ? 'text/markdown; charset=utf-8'
          : name.endsWith('.3mf')
            ? 'model/3mf'
            : 'application/octet-stream';
      res.setHeader('Content-Type', type);
      res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(data);
    })
  );

  router.post(
    '/printing/gcode/validate',
    express.text({ type: ['text/*', 'application/octet-stream'], limit: MAX_GCODE_BYTES }),
    json,
    wrap((req, res) => {
      const text = typeof req.body === 'string' ? req.body : typeof req.body?.gcode === 'string' ? (req.body.gcode as string) : null;
      if (text === null || text.length === 0) throw new HttpError(400, 'Thiếu nội dung G-code');
      const targetId = parseTarget(req.query.targetId ?? req.body?.targetId);
      const num = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v));
      const maxNozzleTemp = num(req.query.maxNozzleTemp);
      const maxBedTemp = num(req.query.maxBedTemp);
      for (const v of [maxNozzleTemp, maxBedTemp]) {
        if (v !== undefined && (!Number.isFinite(v) || v <= 0 || v > 600)) throw new HttpError(400, 'Giới hạn nhiệt không hợp lệ');
      }
      res.json(validateGcode(text, { targetId, nozzle: parseNozzle(req.query.nozzle, targetId), maxNozzleTemp, maxBedTemp }));
    })
  );

  router.post(
    '/printing/cost',
    json,
    wrap((req, res) => {
      res.json(calculateCost(parseCostInput(req.body)));
    })
  );

  router.get(
    '/printing/presets',
    wrap((req, res) => {
      const t = req.query.targetId;
      res.json({ presets: presets.list(t === undefined ? undefined : parseTarget(t)) });
    })
  );
  router.post(
    '/printing/presets',
    json,
    wrap((req, res) => {
      res.status(201).json({ preset: presets.create(req.body) });
    })
  );
  router.put(
    '/printing/presets/:id',
    json,
    wrap((req, res) => {
      res.json({ preset: presets.update(param(req, 'id'), req.body) });
    })
  );
  router.delete(
    '/printing/presets/:id',
    wrap((req, res) => {
      presets.remove(param(req, 'id'));
      res.status(204).end();
    })
  );

  router.get(
    '/printing/slicer/status',
    wrap(async (req, res) => {
      res.json(await getSlicerStatus({ probe: req.query.probe === '1' }));
    })
  );

  router.post(
    '/printing/projects/:id/slice',
    json,
    wrap(async (req, res) => {
      const id = param(req, 'id');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetId = parseTarget(body.targetId);
      const nozzle = parseNozzle(body.nozzle, targetId);
      const status = await getSlicerStatus();
      if (status.status !== 'available' || !status.executablePath) {
        res.status(409).json({ error: 'Slicer sidecar chưa sẵn sàng', slicer: status });
        return;
      }
      const input = typeof body.convertedFile === 'string' ? body.convertedFile : '';
      if (!input.startsWith('converted-') || !input.endsWith('.3mf')) {
        throw new HttpError(400, 'convertedFile phải là file 3MF đã chuyển đổi (converted-*.3mf)');
      }
      const inputPath = projects.outputPath(id, input);
      const read = read3mf(new Uint8Array(projects.readOutput(id, input)));
      const map = buildToolMap(read.analysis.filaments, { targetId, nozzle, assignments: parseAssignments(body.assignments), toolProfiles: parseToolProfiles(body.toolProfiles, targetId, nozzle) });
      if (map.status !== 'ok') throw new HttpError(422, map.errors.join(' '));
      const profiles = filamentProfilesFromToolMap(map);
      if (profiles.some((p) => p === null)) throw new HttpError(422, 'Chưa chọn đủ profile filament cho mọi đầu in');
      const plate = body.plate === undefined ? 0 : Number(body.plate);
      const work = projects.workDir(id, `slice-${Date.now()}`);
      const files = writeSlicerProfileFiles(path.join(work, 'profiles'), targetId, nozzle, profiles as string[]);
      const job = slices.start({
        executable: status.executablePath,
        projectId: id,
        input3mf: inputPath,
        outputDir: path.join(work, 'out'),
        settingsFiles: files.settingsFiles,
        filamentFiles: files.filamentFiles,
        plate,
      });
      res.status(202).json({ job, note: 'Kết quả slice cho máy 4 đầu in độc lập CHƯA ĐƯỢC XÁC MINH trên máy thật. Hãy kiểm tra G-code trước khi in.' });
    })
  );

  router.get(
    '/printing/slice-jobs',
    wrap((req, res) => {
      res.json({ jobs: slices.list(typeof req.query.projectId === 'string' ? req.query.projectId : undefined) });
    })
  );
  router.get(
    '/printing/slice-jobs/:jobId',
    wrap((req, res) => {
      const job = slices.get(param(req, 'jobId'));
      if (!job) throw new HttpError(404, 'Không tìm thấy job');
      res.json({ job });
    })
  );
  router.post(
    '/printing/slice-jobs/:jobId/cancel',
    wrap((req, res) => {
      const job = slices.cancel(param(req, 'jobId'));
      if (!job) throw new HttpError(404, 'Không tìm thấy job');
      res.json({ job });
    })
  );

  router.get('/printing/devices', (_req, res) => {
    res.json({ adapters: Object.values(adapters).map((a) => a.info()) });
  });

  router.post(
    '/printing/devices/:adapter/actions',
    json,
    wrap((req, res) => {
      const adapter = adapters[param(req, 'adapter')];
      if (!adapter) throw new HttpError(404, 'Không có adapter này');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const printerId = typeof body.printerId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(body.printerId) ? body.printerId : null;
      if (!printerId) throw new HttpError(400, 'printerId không hợp lệ');
      const action = body.action as PhysicalAction;
      if (!['start_print', 'heat', 'move'].includes(action)) throw new HttpError(400, 'action không hợp lệ');
      const result = adapter.requestAction(
        { printerId, action, approved: body.approved === true, requestedBy: typeof body.requestedBy === 'string' ? body.requestedBy.slice(0, 64) : 'ui' },
        lock
      );
      const status = result.status === 'rejected_not_approved' ? 403 : result.status === 'conflict' ? 409 : 202;
      res.status(status).json(result);
    })
  );

  return router;
}
