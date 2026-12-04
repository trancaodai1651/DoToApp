import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  FileCheck2,
  Play,
  Terminal,
} from 'lucide-react';
import type {
  AgentProviderId,
  AgentProviderProfile,
  AgentTaskRun,
  ProductItem,
} from '../../shared/types';

interface AiAgentWorkspaceProps {
  agents: AgentProviderProfile[];
  products: ProductItem[];
  agentRuns: AgentTaskRun[];
  onExecuteAgentTask: (
    agentId: AgentProviderId,
    prompt: string,
    productId: string
  ) => Promise<void>;
}

const PRESET_PROMPTS = [
  'Chạy chiến dịch Ads trên Facebook, Shopee, TikTok cho nữ 22-35 tuổi bán kính 10km quanh Quận 1, tự tối ưu giá bán có lãi và đăng bài lên cả 5 kênh MXH kèm trả lời comment đang chờ.',
  'Tối ưu giá bán hút traffic cho sản phẩm đang chọn, tạo chiến dịch TikTok & Shopee bán kính 15km tại Hà Nội cho độ tuổi 20-32.',
  'Đăng bài giới thiệu sản phẩm mới lên Facebook, YouTube, Threads, Instagram, TikTok và trả lời toàn bộ tin nhắn khách hỏi giá.',
];

export function AiAgentWorkspace({
  agents,
  products,
  agentRuns,
  onExecuteAgentTask,
}: AiAgentWorkspaceProps) {
  const [selectedAgent, setSelectedAgent] =
    useState<AgentProviderId>('antigravity');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id || ''
  );
  const [prompt, setPrompt] = useState<string>(PRESET_PROMPTS[0]);
  const [running, setRunning] = useState(false);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setRunning(true);
    try {
      await onExecuteAgentTask(selectedAgent, prompt.trim(), selectedProductId);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Trung Tâm Điều Phối Đa AI Agent (Antigravity · Claude · Codex)
          </h1>
          <p className="page-lead">
            Chọn bất kỳ AI Agent nào để tự động thực thi các chức năng Marketing bạn yêu cầu. Mọi Agent đều tuân thủ giao thức cứng:{' '}
            <strong>Đọc HANDOFF.md đầu phiên → Thực thi nghiệp vụ → Ghi HANDOFF.md cuối phiên</strong> để chuyển đổi liền mạch không bao giờ mất ngữ cảnh.
          </p>
        </div>
      </div>

      {/* 3 AI Agent Cards */}
      <div className="grid-3-col" style={{ marginBottom: 24 }}>
        {agents.map((ag) => {
          const isSelected = selectedAgent === ag.id;
          return (
            <div
              key={ag.id}
              className={`pricing-tier-row ${isSelected ? 'recommended' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => setSelectedAgent(ag.id)}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className="badge badge-profit">
                  <Bot size={12} /> Sẵn sàng nhận lệnh
                </span>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                  {ag.instructionFile}
                </span>
              </div>

              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>{ag.name}</h3>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                  {ag.vendor}
                </div>
                <p
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                    marginTop: 6,
                    fontWeight: 500,
                  }}
                >
                  {ag.roleTitle}
                </p>
              </div>

              <ul
                style={{
                  margin: 0,
                  paddingLeft: 17,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                {ag.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>

              <div
                className="mono"
                style={{
                  marginTop: 'auto',
                  fontSize: 11,
                  padding: '7px 9px',
                  borderRadius: 6,
                  background: 'var(--bg-surface-muted)',
                  color: 'var(--text-secondary)',
                }}
              >
                $ {ag.cliCommand}
              </div>
            </div>
          );
        })}
      </div>

      {/* Command Dispatch Panel */}
      <form onSubmit={handleRun} className="surface-panel" style={{ marginBottom: 24 }}>
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Giao Yêu Cầu Cho {selectedAgent.toUpperCase()} Tự Động Thực Hiện
            </h2>
            <p className="surface-subtitle">
              Agent sẽ tự đọc file bàn giao trước đó, tính giá bán có lãi, tạo chiến dịch Ads, đăng bài 5 MXH, trả lời comment/inbox và xuất biên bản bàn giao mới
            </p>
          </div>
          <span className="badge badge-terracotta">
            <FileCheck2 size={13} /> Tự động Bàn giao Đầu & Cuối phiên
          </span>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="agent-target-product">
            Sản phẩm trọng tâm áp dụng
          </label>
          <select
            id="agent-target-product"
            className="select-box"
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.sku}] {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <span className="field-label">Mẫu lệnh nhanh (Bấm để điền)</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {PRESET_PROMPTS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                className="choice-chip"
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => setPrompt(sample)}
              >
                <Terminal size={13} style={{ flexShrink: 0 }} />
                <span>{sample}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="agent-prompt-input">
            Nội dung yêu cầu của bạn cho {selectedAgent.toUpperCase()}
          </label>
          <textarea
            id="agent-prompt-input"
            className="textarea-box"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            required
          />
        </div>

        <button
          id="btn-execute-agent-task"
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%', padding: '12px 18px' }}
          disabled={running}
        >
          <Play size={16} />
          {running
            ? `${selectedAgent.toUpperCase()} đang đọc HANDOFF.md & thực thi chuỗi tác vụ...`
            : `Ra Lệnh Cho ${selectedAgent.toUpperCase()} Thực Thi & Ghi File Bàn Giao`}
        </button>
      </form>

      {/* Execution & Handoff Audit Trail */}
      <section className="surface-panel">
        <div className="surface-header">
          <div>
            <h2 className="surface-title">
              Nhật Ký Thực Thi & Kiểm Chứng Quy Trình Bàn Giao ({agentRuns.length} phiên)
            </h2>
            <p className="surface-subtitle">
              Xác thực mỗi lần chạy đều đọc file bàn giao trước khi làm và ghi file bàn giao trước khi kết thúc
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {agentRuns.map((run) => (
            <div
              key={run.id}
              style={{
                padding: 16,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-hairline)',
                background: 'var(--bg-surface-muted)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="badge badge-terracotta">
                    {run.agentId.toUpperCase()}
                  </span>
                  {run.preRunHandoffRead && (
                    <span className="badge badge-profit">
                      <CheckCircle2 size={11} /> Đã đọc HANDOFF đầu phiên
                    </span>
                  )}
                  {run.postRunHandoffWritten && (
                    <span className="badge badge-info">
                      <CheckCircle2 size={11} /> Đã xuất HANDOFF cuối phiên
                    </span>
                  )}
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                  File lưu: {run.handoffLogFile}
                </span>
              </div>

              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                Yêu cầu: “{run.prompt}”
              </div>

              <div className="markdown-viewer" style={{ maxHeight: 170, padding: 12 }}>
                {run.actionsExecuted.join('\n')}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
