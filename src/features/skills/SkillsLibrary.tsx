import { fetchAgents } from '../../api/runtime';
import { useTr } from '../../i18n/context';
import { useResource } from '../../lib/hooks';
import { Badge, PageHeader, Panel, ResourceView } from '../../ui/primitives';

/**
 * Thư viện Skills — PARTIAL: hiện chỉ hiển thị skill/tool được gán cho từng agent.
 * Import skill từ thư mục, ZIP hay GitHub chưa được triển khai (không có nút giả).
 */
export function SkillsLibrary() {
  const tr = useTr();
  const agents = useResource(fetchAgents, []);
  return (
    <div className="page-stack">
      <PageHeader
        title={tr('Thư viện Skills', 'Skills Library')}
        lead={tr(
          'Đang phát triển: import skill từ thư mục, ZIP hoặc GitHub chưa có trong bản này. Skill không bao giờ được tự chạy mã. Dưới đây là skill/công cụ đang gán cho từng agent.',
          'In development: importing skills from folders, ZIP or GitHub is not in this build. Skills never execute code automatically. Below are the skills/tools assigned to each agent.'
        )}
      />
      <Panel>
        <ResourceView resource={agents}>
          {(list) => (
            <div className="table-scroll">
              <table className="clean-table compact">
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Skills</th>
                    <th>Tools</th>
                    <th>{tr('Năng lực', 'Capabilities')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.manifest.id}>
                      <td>{tr(a.manifest.name, a.manifest.nameEn)}</td>
                      <td>{a.manifest.allowedSkills.length ? a.manifest.allowedSkills.map((s) => <Badge key={s}>{s}</Badge>) : '—'}</td>
                      <td className="small">{a.manifest.allowedTools.join(', ') || tr('mặc định của provider', 'provider default')}</td>
                      <td className="small">{a.manifest.capabilities.join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ResourceView>
      </Panel>
    </div>
  );
}
