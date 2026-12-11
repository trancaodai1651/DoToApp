import { useEffect, useState } from 'react';
import { activeIntegrationConsole, consoleOrigin, type IntegrationName, type IntegrationStatus } from '../contracts/infrastructure.js';
import { igam3Hosts, type Igam3Id } from '../contracts/igam3-hosts.js';
import { api, ApiError } from './api.js';

type Host = { node: Igam3Id; services: IntegrationStatus[] };

export function AutomationConsole({ name }: { name: IntegrationName }) {
  const title = name === 'n8n' ? 'n8n' : 'OpenClaw';
  const [hosts, setHosts] = useState<Host[]>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const status = await api<Host[]>('/infrastructure/integrations', undefined, controller.signal);
        if (controller.signal.aborted) return;
        setHosts(status);
        setError('');
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) setHosts([]);
        setError((error as Error).message);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 3000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [reload]);

  const url = activeIntegrationConsole(name, hosts ?? []);
  const origin = url && consoleOrigin(url, name);
  const node = origin && hosts?.find(host => host.services.some(service => service.name === name && service.consoleUrl === url))?.node;
  const label = igam3Hosts.find(host => host.id === node)?.label;

  return <section className="automation-console" aria-label={'Giao diện '+title}>
    <div className="studio-toolbar">
      <p role="status">{error || (origin ? label : hosts ?
        'Đang chờ dịch vụ trên máy nhận ghi. Trang sẽ tự kết nối khi sẵn sàng.' : 'Đang kiểm tra máy hoạt động…')}</p>
      <button type="button" onClick={() => setReload(value => value + 1)}>Kết nối lại</button>
    </div>
    {origin && <iframe key={origin+':'+reload} src={origin+'/'} title={title}
      allow="local-network 'src'; local-network-access 'src'"
      referrerPolicy="no-referrer" sandbox="allow-same-origin allow-scripts allow-forms allow-downloads allow-popups"/>}
    <p className="muted">Cần kết nối Tailscale. Nếu trình duyệt hỏi quyền truy cập mạng cục bộ, chọn Cho phép rồi bấm Kết nối lại.</p>
  </section>;
}
