import { fetchGithubActions, fetchGithubReleases, fetchGithubStatus } from '../../api/runtime';
import { useLang, useTr } from '../../i18n/context';
import { formatBytes, formatDateTime } from '../../lib/format';
import { useResource } from '../../lib/hooks';
import { Badge, KV, PageHeader, Panel, ResourceView } from '../../ui/primitives';

export function GithubScreen() {
  const tr = useTr();
  const { lang } = useLang();
  const status = useResource(fetchGithubStatus, [], { intervalMs: 60_000 });
  const actions = useResource(fetchGithubActions, [], { intervalMs: 120_000 });
  const releases = useResource(fetchGithubReleases, []);
  return (
    <div className="page-stack">
      <PageHeader
        title="GitHub & Build/Release"
        lead={tr(
          'Trạng thái repo cục bộ, GitHub Actions và Releases. Push, merge và phát hành luôn đi qua Phê duyệt.',
          'Local repository status, GitHub Actions and Releases. Pushes, merges and releases always go through Approvals.'
        )}
      />
      <Panel title="Repository">
        <ResourceView resource={status}>
          {(s) => (
            <KV
              items={[
                [tr('Thư mục', 'Path'), s.repoPath],
                ['Branch', s.branch ?? '—'],
                [tr('Trước/sau remote', 'Ahead/behind'), s.ahead === null || s.ahead === undefined ? '—' : `↑${s.ahead} ↓${s.behind}`],
                [tr('File thay đổi', 'Changed files'), String(s.changedFiles ?? 0)],
                [tr('Commit cuối', 'Last commit'), s.lastCommit ? `${s.lastCommit.sha.slice(0, 10)} · ${s.lastCommit.message} · ${formatDateTime(s.lastCommit.at, lang)}` : '—'],
                ['Remote', s.remote ?? '—'],
              ]}
            />
          )}
        </ResourceView>
      </Panel>
      <Panel title="GitHub Actions">
        <ResourceView resource={actions}>
          {(a) =>
            a.state !== 'supported' ? (
              <p className="muted small">{a.detail}</p>
            ) : (
              <div className="table-scroll">
                <table className="clean-table compact">
                  <thead>
                    <tr>
                      <th>Workflow</th>
                      <th>Branch</th>
                      <th>{tr('Sự kiện', 'Event')}</th>
                      <th>{tr('Kết quả', 'Result')}</th>
                      <th>{tr('Lúc', 'At')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.runs.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <a href={r.url} target="_blank" rel="noreferrer">
                            {r.name}
                          </a>
                        </td>
                        <td>{r.branch}</td>
                        <td>{r.event}</td>
                        <td>
                          <Badge tone={r.conclusion === 'success' ? 'profit' : r.conclusion === 'failure' ? 'danger' : 'info'}>{r.conclusion ?? r.status}</Badge>
                        </td>
                        <td>{formatDateTime(r.createdAt, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </ResourceView>
      </Panel>
      <Panel title="Releases">
        <ResourceView resource={releases}>
          {(r) =>
            r.state !== 'supported' ? (
              <p className="muted small">{r.detail}</p>
            ) : r.releases.length ? (
              r.releases.map((rel) => (
                <div key={rel.tag} className="list-row">
                  <div className="row-between">
                    <a href={rel.url} target="_blank" rel="noreferrer">
                      <strong>{rel.name || rel.tag}</strong>
                    </a>
                    <span>
                      {rel.prerelease && <Badge tone="amber">prerelease</Badge>} {rel.draft && <Badge>draft</Badge>} <span className="small">{formatDateTime(rel.publishedAt, lang)}</span>
                    </span>
                  </div>
                  <ul className="plain-list small">
                    {rel.assets.map((a) => (
                      <li key={a.name}>
                        <a href={a.url}>{a.name}</a> · {formatBytes(a.size)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <p className="muted small">{tr('Chưa có release.', 'No releases yet.')}</p>
            )
          }
        </ResourceView>
      </Panel>
    </div>
  );
}
