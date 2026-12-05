import { PROVIDER_IDS, type ProviderId } from '../../shared/contracts/tasks';
import { getProvider } from './index';
import type { DiscoveryResult, ModelInfo, ProviderStatus } from './types';

/**
 * Cache thông tin provider (cài đặt, đăng nhập, model, effort) để router không phải gọi CLI mỗi lần.
 * Làm mới tối đa mỗi 10 phút hoặc khi người dùng bấm làm mới.
 */

export interface ProviderCatalogEntry {
  status: ProviderStatus;
  models: DiscoveryResult<ModelInfo>;
  efforts: DiscoveryResult<string>;
  refreshedAt: number;
}

const catalog = new Map<ProviderId, ProviderCatalogEntry>();
const TTL_MS = 10 * 60_000;

export async function refreshProvider(id: ProviderId, force = false): Promise<ProviderCatalogEntry> {
  const hit = catalog.get(id);
  if (!force && hit && Date.now() - hit.refreshedAt < TTL_MS) return hit;
  const adapter = getProvider(id);
  const status = await adapter.healthCheck();
  const models = status.installed ? await adapter.discoverModels() : { state: 'not_installed' as const, source: 'none', items: [] };
  const efforts = status.installed ? await adapter.discoverEfforts() : { state: 'not_installed' as const, source: 'none', items: [] };
  const entry = { status, models, efforts, refreshedAt: Date.now() };
  catalog.set(id, entry);
  return entry;
}

export async function refreshAllProviders(force = false): Promise<ProviderCatalogEntry[]> {
  return Promise.all(PROVIDER_IDS.map((id) => refreshProvider(id, force)));
}

export function cachedProviderCatalog(): Partial<Record<ProviderId, ProviderCatalogEntry>> {
  return Object.fromEntries(catalog.entries());
}

export function setProviderCatalogForTesting(id: ProviderId, entry: ProviderCatalogEntry | null): void {
  if (entry) catalog.set(id, entry);
  else catalog.delete(id);
}
