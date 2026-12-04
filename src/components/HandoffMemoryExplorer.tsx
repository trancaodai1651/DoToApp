import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileText,
  FolderTree,
  Save,
  Search,
} from 'lucide-react';
import type {
  AgentProviderId,
  HandoffSnapshot,
} from '../../shared/types';

interface HandoffMemoryExplorerProps {
  handoff: HandoffSnapshot;
  onSaveCheckpoint: (payload: {
    agentId: AgentProviderId;
    sessionTitle: string;
    completedNote: string;
    nextStepNote: string;
  }) => Promise<void>;
}

export function HandoffMemoryExplorer({
  handoff,
  onSaveCheckpoint,
}: HandoffMemoryExplorerProps) {
  const [docTab, setDocTab] = useState<
    'directory_tree' | 'handoff_md' | 'project_memory'
  >('directory_tree');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Manual Handoff Checkpoint Form
  const [agentId, setAgentId] = useState<AgentProviderId>(handoff.lastAgent);
  const [sessionTitle, setSessionTitle] = useState<string>(
    'Cập nhật bàn giao chuẩn bị chuyển phiên làm việc giữa các AI Agent'
  );
  const [completedNote, setCompletedNote] = useState<string>('');
  const [nextStepNote, setNextStepNote] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string>('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return handoff.directoryEntries;
    return handoff.directoryEntries.filter(
      (e) =>
        e.path.toLowerCase().includes(q) ||
        e.responsibility.toLowerCase().includes(q) ||
        e.branchGroup.toLowerCase().includes(q)
    );
  }, [handoff.directoryEntries, searchQuery]);

  const handleCheckpointSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveCheckpoint({
      agentId,
      sessionTitle,
      completedNote,
      nextStepNote,
    });
    setCompletedNote('');
    setNextStepNote('');
    setSavedNotice(
      `Đã ghi cập nhật vào .agent-memory/HANDOFF.md và tạo bản lưu lịch sử cho ${agentId.toUpperCase()}!`
    );
  };

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Bộ Nhớ Chung Dự Án, Sơ Đồ Từng File & Biên Bản Bàn Giao AI
          </h1>
          <p className="page-lead">
            Đảm bảo khi bạn chuyển đổi qua lại giữa <strong>Antigravity</strong>,{' '}
            <strong>Claude</strong> hay <strong>Codex</strong>, bất kỳ Agent nào vào sau cũng đọc hiểu ngay 100% cấu trúc từng nhánh thư mục, chức năng từng file và tiến độ đang làm dở.
          </p>
        </div>

        <div className="chip-row">
          <button
            id="tab-doc-directory"
            type="button"
            className={`btn ${docTab === 'directory_tree' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDocTab('directory_tree')}
          >
            <FolderTree size={15} /> Cấu Trúc Từng Nhánh & Chức Năng File
          </button>
          <button
            id="tab-doc-handoff"
            type="button"
            className={`btn ${docTab === 'handoff_md' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDocTab('handoff_md')}
          >
            <FileText size={15} /> File Bàn Giao (HANDOFF.md)
          </button>
          <button
            id="tab-doc-memory"
            type="button"
            className={`btn ${docTab === 'project_memory' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDocTab('project_memory')}
          >
            <BookOpen size={15} /> Bộ Nhớ Chung (PROJECT_MEMORY.md)
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="toast-banner" style={{ marginBottom: 18 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} /> {savedNotice}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSavedNotice('')}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Protocol Summary Banner */}
      <div className="grid-3-col" style={{ marginBottom: 22 }}>
        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Cổng vào cho OpenAI Codex</span>
            <span className="badge badge-info">Chuẩn gốc</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 14.5 }}>
            AGENTS.md
          </div>
          <div className="kpi-footnote">
            Bắt buộc Codex chạy npm run agent:start đầu phiên & agent:finish cuối phiên
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Cổng vào cho Claude Code</span>
            <span className="badge badge-terracotta">Tự động nạp</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 14.5 }}>
            CLAUDE.md
          </div>
          <div className="kpi-footnote">
            Liên kết trực tiếp tới HANDOFF.md, DIRECTORY_MAP.md & PROJECT_MEMORY.md
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-label">
            <span>Cổng vào cho Antigravity</span>
            <span className="badge badge-profit">Workspace Native</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 14.5 }}>
            .antigravity/instructions.md
          </div>
          <div className="kpi-footnote">
            Đồng bộ tức thời trạng thái dự án giữa Web, Desktop & Terminal
          </div>
        </div>
      </div>

      {docTab === 'directory_tree' && (
        <section className="surface-panel" style={{ marginBottom: 24 }}>
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Bản Đồ Chi Tiết Từng Nhánh Thư Mục & Chức Năng Từng File (.agent-memory/DIRECTORY_MAP.md)
              </h2>
              <p className="surface-subtitle">
                Tổng cộng {handoff.directoryEntries.length} nhánh thư mục & tệp cốt lõi được định danh rõ nhiệm vụ
              </p>
            </div>
            <div style={{ position: 'relative', minWidth: 270 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-tertiary)',
                }}
              />
              <input
                id="search-directory-map"
                className="input-box"
                style={{ paddingLeft: 32 }}
                placeholder="Tìm tên file hoặc chức năng..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Nhánh thư mục</th>
                  <th>Đường dẫn File / Thư mục</th>
                  <th>Chức năng & Trách nhiệm cụ thể</th>
                  <th>AI Agent Đọc</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={entry.path}>
                    <td style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {entry.branchGroup}
                    </td>
                    <td>
                      <span className="mono" style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>
                        {entry.path}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                      {entry.responsibility}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          entry.usedByAgents ? 'badge-profit' : 'badge-neutral'
                        }`}
                      >
                        {entry.usedByAgents ? 'Trọng yếu' : 'UI / Runtime'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {docTab === 'handoff_md' && (
        <section className="surface-panel" style={{ marginBottom: 24 }}>
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Nội Dung File Bàn Giao Hiện Hành (.agent-memory/HANDOFF.md)
              </h2>
              <p className="surface-subtitle">
                Cập nhật lần cuối lúc {handoff.lastUpdatedAt} bởi {handoff.lastAgent.toUpperCase()}
              </p>
            </div>
          </div>
          <pre className="markdown-viewer">{handoff.handoffMarkdown}</pre>
        </section>
      )}

      {docTab === 'project_memory' && (
        <section className="surface-panel" style={{ marginBottom: 24 }}>
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Bộ Nhớ Chung Kiến Trúc Dự Án (.agent-memory/PROJECT_MEMORY.md)
              </h2>
              <p className="surface-subtitle">
                Lưu giữ toàn bộ nguyên tắc thiết kế, quyết định kỹ thuật và chuẩn giao tiếp giữa Antigravity, Claude và Codex
              </p>
            </div>
          </div>
          <pre className="markdown-viewer">{handoff.projectMemoryMarkdown}</pre>
        </section>
      )}

      {/* Manual Handoff Writer */}
      <form onSubmit={handleCheckpointSubmit} className="surface-panel">
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Ghi Biên Bản Bàn Giao Cuối Phiên Mới (Xuất Trực Tiếp Ra .agent-memory/HANDOFF.md)
            </h2>
            <p className="surface-subtitle">
              Dùng khi bạn hoặc AI Agent muốn chốt lại trạng thái hiện tại trước khi chuyển sang công cụ AI khác
            </p>
          </div>
        </div>

        <div className="grid-equal-2">
          <div className="field-group">
            <label className="field-label" htmlFor="handoff-agent-select">
              Agent vừa thực hiện phiên này
            </label>
            <select
              id="handoff-agent-select"
              className="select-box"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value as AgentProviderId)}
            >
              <option value="antigravity">Antigravity</option>
              <option value="claude">Claude (Claude Code)</option>
              <option value="codex">Codex (OpenAI)</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="handoff-session-title">
              Tóm tắt tiêu đề phiên bàn giao
            </label>
            <input
              id="handoff-session-title"
              className="input-box"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="handoff-completed-note">
              Việc vừa hoàn thành thêm trong phiên
            </label>
            <input
              id="handoff-completed-note"
              className="input-box"
              placeholder="Ví dụ: Đã tinh chỉnh bán kính Ads 8km tại TP.HCM và trả lời 5 khách trên Threads"
              value={completedNote}
              onChange={(e) => setCompletedNote(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="handoff-next-note">
              Chỉ dẫn cụ thể cho Agent kế tiếp (Claude / Codex / Antigravity)
            </label>
            <input
              id="handoff-next-note"
              className="input-box"
              placeholder="Ví dụ: Tiếp tục viết bộ selector Shopee Flash Sale trong browserSessionAdapter.ts"
              value={nextStepNote}
              onChange={(e) => setNextStepNote(e.target.value)}
            />
          </div>
        </div>

        <button
          id="btn-save-handoff-checkpoint"
          type="submit"
          className="btn btn-primary"
        >
          <Save size={15} /> Ghi File Bàn Giao & Lưu Lịch Sử Phiên
        </button>
      </form>
    </div>
  );
}
