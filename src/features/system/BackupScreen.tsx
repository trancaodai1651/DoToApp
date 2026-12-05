import { useState } from 'react';
import { HardDriveDownload } from 'lucide-react';
import { eventTypeIn } from '../../api/events';
import { fetchBackupStatus, runBackup, saveBackupConfig } from '../../api/runtime';
import { useAuth } from '../auth/authContext';
import { useLang, useTr } from '../../i18n/context';
import { formatDateTime } from '../../lib/format';
import { useAction, useResource } from '../../lib/hooks';
import { Badge, ErrorNote, Field, KV, PageHeader, Panel, ResourceView } from '../../ui/primitives';
import { useOpenTask } from '../tasks/taskDrawerContext';

export function BackupScreen() {
  const tr = useTr();
  const { lang } = useLang();
  const auth = useAuth();
  const openTask = useOpenTask();
  const status = useResource(fetchBackupStatus, [], { refreshOn: eventTypeIn(['task.status']) });
  const action = useAction();
  const [dest, setDest] = useState('');
  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Sao lưu & Khôi phục', 'Backup & Restore')}
        lead={tr(
          'Backup Agent sao lưu mã nguồn kèm lịch sử Git bằng git clone/fetch: không mang theo node_modules, dữ liệu chạy hay secret; không bao giờ xóa đích. Đích có thay đổi chưa commit thì tạo bản snapshot có timestamp.',
          'The Backup Agent copies the source with full Git history via git clone/fetch: no node_modules, runtime data or secrets; the destination is never deleted. A destination with uncommitted changes gets a timestamped snapshot instead.'
        )}
      />
      {action.error && <ErrorNote error={action.error} />}
      <ResourceView resource={status}>
        {(s) => (
          <Panel
            title={tr('Trạng thái', 'Status')}
            actions={
              auth.canWrite &&
              s.destination && (
                <button type="button" className="btn btn-primary btn-sm" disabled={action.busy !== null} onClick={() => void action.run('run', runBackup).then((r) => r && openTask(r.task.id))}>
                  <HardDriveDownload size={13} /> {tr('Sao lưu ngay', 'Back up now')}
                </button>
              )
            }
          >
            <KV
              items={[
                [tr('Thư mục đích', 'Destination'), s.destination ?? tr('Chưa cấu hình', 'Not configured')],
                [
                  tr('Lần gần nhất', 'Last run'),
                  s.lastRun ? (
                    <span>
                      <Badge tone={s.lastRun.ok ? 'profit' : 'danger'}>{s.lastRun.status}</Badge> {formatDateTime(s.lastRun.at, lang)} {s.lastRun.target ?? ''} {s.lastRun.sha ? `@ ${s.lastRun.sha.slice(0, 10)}` : ''}
                    </span>
                  ) : (
                    tr('Chưa có', 'None')
                  ),
                ],
              ]}
            />
          </Panel>
        )}
      </ResourceView>
      {auth.isOwner && (
        <Panel title={tr('Cấu hình', 'Configuration')} subtitle={tr('Ví dụ Windows: E:\\_TRAN CAO DAI\\CODE\\DotoApp. Ổ không tồn tại thì backup báo BLOCKED.', 'Windows example: E:\\Backups\\DotoApp. A missing drive makes the backup report BLOCKED.')}>
          <Field label={tr('Thư mục đích (đường dẫn tuyệt đối)', 'Destination (absolute path)')}>
            <input value={dest} onChange={(e) => setDest(e.target.value)} />
          </Field>
          <button type="button" className="btn btn-secondary btn-sm" disabled={!dest || action.busy !== null} onClick={() => void action.run('cfg', () => saveBackupConfig(dest)).then(() => status.reload())}>
            {tr('Lưu', 'Save')}
          </button>
          <p className="small muted">
            {tr('Khôi phục: mở thư mục backup (là một repo Git đầy đủ) rồi chạy', 'Restore: the backup folder is a full Git repository; run')} <code>npm ci</code> {tr('và', 'and')} <code>npm run build</code>.{' '}
            {tr('Xem docs/BACKUP_RESTORE_GUIDE.md.', 'See docs/BACKUP_RESTORE_GUIDE.md.')}
          </p>
        </Panel>
      )}
    </div>
  );
}
