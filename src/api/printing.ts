import { apiUrl } from './client';
import type {
  CompatibilityReport,
  CostBreakdown,
  CostInput,
  DeviceAdapterInfo,
  GcodeValidationReport,
  PrinterTarget,
  PrinterTargetId,
  PrinterTargetSummary,
  PrintingProjectSummary,
  PrintPreset,
  SettingDecision,
  SettingsComparison,
  SliceJobInfo,
  SlicerStatus,
  ThreeMfAnalysis,
  ToolAssignmentInput,
  ToolMapResult,
} from '../../shared/printing/types';

/** Client cho các endpoint /api/printing/* (router do server/printing/routes.ts cung cấp). */

const BASE = '/api/printing';

export class PrintingApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(apiUrl(`${BASE}${path}`), init);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : `Lỗi máy chủ (HTTP ${res.status})`;
    throw new PrintingApiError(res.status, msg, data);
  }
  return data as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export interface ConversionInput {
  targetId: PrinterTargetId;
  nozzle?: number;
  assignments?: ToolAssignmentInput[];
  toolProfiles?: Record<number, string>;
  decisions?: SettingDecision[];
}

export interface PreviewObject {
  id: string;
  name: string | null;
  color: string | null;
  subtype: string;
  positions: number[];
  indices: number[];
}

export type PreviewResponse =
  | { available: true; objects: PreviewObject[]; triangleCount: number }
  | { available: false; reason: string };

export const printingApi = {
  targets: () => call<{ targets: PrinterTargetSummary[] }>('/targets'),
  target: (id: PrinterTargetId, nozzle = 0.4) => call<{ target: PrinterTarget }>(`/targets/${id}?nozzle=${nozzle}`),
  projects: () => call<{ projects: PrintingProjectSummary[] }>('/projects'),
  upload: (file: File) =>
    call<{ project: PrintingProjectSummary & { uploadKind: string }; analysis: ThreeMfAnalysis }>(
      `/projects?fileName=${encodeURIComponent(file.name)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file }
    ),
  analysis: (projectId: string) =>
    call<{ project: PrintingProjectSummary; analysis: ThreeMfAnalysis; outputs: string[] }>(`/projects/${projectId}/analysis`),
  preview: (projectId: string) => call<PreviewResponse>(`/projects/${projectId}/preview`),
  toolMap: (projectId: string, input: ConversionInput) => call<ToolMapResult>(`/projects/${projectId}/toolmap`, jsonInit('POST', input)),
  compare: (projectId: string, input: ConversionInput) =>
    call<{ comparison: SettingsComparison; toolMap: ToolMapResult }>(`/projects/${projectId}/settings/compare`, jsonInit('POST', input)),
  convert: async (projectId: string, input: ConversionInput) => {
    try {
      return await call<{ report: CompatibilityReport; outputs: string[] }>(`/projects/${projectId}/convert`, jsonInit('POST', input));
    } catch (error) {
      // 422 = bị chặn nhưng vẫn có báo cáo
      if (error instanceof PrintingApiError && error.status === 422 && error.body && typeof error.body === 'object' && 'report' in error.body) {
        return error.body as { report: CompatibilityReport; outputs: string[] };
      }
      throw error;
    }
  },
  outputUrl: (projectId: string, name: string) => apiUrl(`${BASE}/projects/${projectId}/outputs/${encodeURIComponent(name)}`),
  validateGcode: (text: string, targetId: PrinterTargetId, limits: { maxNozzleTemp?: number; maxBedTemp?: number } = {}) => {
    const q = new URLSearchParams({ targetId });
    if (limits.maxNozzleTemp) q.set('maxNozzleTemp', String(limits.maxNozzleTemp));
    if (limits.maxBedTemp) q.set('maxBedTemp', String(limits.maxBedTemp));
    return call<GcodeValidationReport>(`/gcode/validate?${q.toString()}`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: text });
  },
  cost: (input: CostInput) => call<CostBreakdown>('/cost', jsonInit('POST', input)),
  presets: (targetId?: PrinterTargetId) => call<{ presets: PrintPreset[] }>(`/presets${targetId ? `?targetId=${targetId}` : ''}`),
  createPreset: (input: Partial<PrintPreset>) => call<{ preset: PrintPreset }>('/presets', jsonInit('POST', input)),
  updatePreset: (id: string, input: Partial<PrintPreset>) => call<{ preset: PrintPreset }>(`/presets/${encodeURIComponent(id)}`, jsonInit('PUT', input)),
  deletePreset: (id: string) => call<null>(`/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  slicerStatus: (probe = false) => call<SlicerStatus>(`/slicer/status${probe ? '?probe=1' : ''}`),
  slice: (projectId: string, input: ConversionInput & { convertedFile: string; plate?: number }) =>
    call<{ job: SliceJobInfo; note: string }>(`/projects/${projectId}/slice`, jsonInit('POST', input)),
  sliceJobs: (projectId?: string) => call<{ jobs: SliceJobInfo[] }>(`/slice-jobs${projectId ? `?projectId=${projectId}` : ''}`),
  cancelSlice: (jobId: string) => call<{ job: SliceJobInfo }>(`/slice-jobs/${jobId}/cancel`, { method: 'POST' }),
  devices: () => call<{ adapters: DeviceAdapterInfo[] }>('/devices'),
};
