import { useState } from 'react';
import {
  Check,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  ExecutionMode,
  ProductItem,
  SocialInteractionItem,
  SocialPlatform,
  SocialPostItem,
} from '../../shared/types';

interface SocialOmnichannelHubProps {
  products: ProductItem[];
  posts: SocialPostItem[];
  interactions: SocialInteractionItem[];
  onCreatePost: (
    payload: Omit<SocialPostItem, 'id' | 'stats'>
  ) => Promise<string[]>;
  onDeletePost: (postId: string) => Promise<void>;
  onReplyInteraction: (
    interactionId: string,
    replyText: string,
    mode: ExecutionMode
  ) => Promise<void>;
}

const ALL_SOCIAL_CHANNELS: Array<{ id: SocialPlatform; label: string }> = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'threads', label: 'Threads' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
];

export function SocialOmnichannelHub({
  products,
  posts,
  interactions,
  onCreatePost,
  onDeletePost,
  onReplyInteraction,
}: SocialOmnichannelHubProps) {
  const [subView, setSubView] = useState<'publisher' | 'inbox'>('publisher');

  // Post Composer State
  const [productId, setProductId] = useState<string>(products[0]?.id || '');
  const [title, setTitle] = useState<string>(
    'Trải nghiệm thực tế sản phẩm chủ lực tuần này — Ưu đãi trực tiếp tại kênh'
  );
  const [caption, setCaption] = useState<string>(
    'Thiết kế chỉn chu, chất lượng kiểm định kỹ lưỡng từng lô. Đặt ngay hôm nay để hưởng mức giá tối ưu đã trợ phí vận chuyển!'
  );
  const [selectedChannels, setSelectedChannels] = useState<SocialPlatform[]>([
    'facebook',
    'youtube',
    'threads',
    'instagram',
    'tiktok',
  ]);
  const [execMode, setExecMode] = useState<ExecutionMode>('browser_session');
  const [hashtagsRaw, setHashtagsRaw] = useState<string>(
    '#DoToApp #ReviewThucTe #UuDaiHomNay'
  );
  const [publishLogs, setPublishLogs] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);

  // Unified Comment & DM Inbox State
  const [channelFilter, setChannelFilter] = useState<SocialPlatform | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'comment' | 'message'>('all');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    interactions[0]?.id || ''
  );
  const [replyDraft, setReplyDraft] = useState<string>(
    interactions[0]?.aiSuggestedReply || ''
  );
  const [sendingReply, setSendingReply] = useState(false);

  const activeProduct = products.find((p) => p.id === productId) || products[0];

  const filteredInteractions = interactions.filter((item) => {
    if (channelFilter !== 'all' && item.channel !== channelFilter) return false;
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    return true;
  });

  const selectedThread =
    filteredInteractions.find((t) => t.id === selectedThreadId) ||
    filteredInteractions[0] ||
    null;

  const toggleSocialChannel = (ch: SocialPlatform) => {
    setSelectedChannels((prev) =>
      prev.includes(ch)
        ? prev.length > 1
          ? prev.filter((x) => x !== ch)
          : prev
        : [...prev, ch]
    );
  };

  const handleGenerateSmartCopy = () => {
    if (!activeProduct) return;
    setTitle(
      `Góc bóc hộp ${activeProduct.name} — Giá ưu đãi ${activeProduct.recommendedPriceVnd.toLocaleString('vi-VN')}đ`
    );
    setCaption(
      `${activeProduct.USP}\n\nHiện shop đang áp dụng mức giá ưu đãi tối ưu chỉ ${activeProduct.recommendedPriceVnd.toLocaleString('vi-VN')}đ (số lượng giới hạn trong tuần). Để lại "." dưới phần bình luận hoặc nhắn tin trực tiếp để đội ngũ gửi thông tin chi tiết ngay nhé!`
    );
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    setPublishing(true);
    try {
      const logs = await onCreatePost({
        title,
        caption,
        productId: activeProduct.id,
        platforms: selectedChannels,
        executionMode: execMode,
        status: 'published',
        scheduledAt: new Date().toISOString(),
        mediaUrl: activeProduct.imageUrl,
        hashtags: hashtagsRaw
          .split(/\s+/)
          .map((t) => t.trim())
          .filter(Boolean),
        managedByAgent: 'user',
      });
      setPublishLogs(logs);
    } finally {
      setPublishing(false);
    }
  };

  const handleSelectThread = (item: SocialInteractionItem) => {
    setSelectedThreadId(item.id);
    setReplyDraft(item.finalReply || item.aiSuggestedReply);
  };

  const handleSendReply = async () => {
    if (!selectedThread || !replyDraft.trim()) return;
    setSendingReply(true);
    try {
      await onReplyInteraction(selectedThread.id, replyDraft.trim(), execMode);
    } finally {
      setSendingReply(false);
    }
  };

  const handleBatchAutoReplyUnanswered = async () => {
    const unanswered = interactions.filter((i) => i.status !== 'replied');
    setSendingReply(true);
    try {
      for (const item of unanswered) {
        await onReplyInteraction(item.id, item.aiSuggestedReply, execMode);
      }
    } finally {
      setSendingReply(false);
    }
  };

  const unrepliedTotal = interactions.filter((i) => i.status !== 'replied').length;

  return (
    <div>
      <div className="page-header-row" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-h1">
            Đăng Bài, Quản Lý Bài & Hộp Thư 5 Nền Tảng Mạng Xã Hội
          </h1>
          <p className="page-lead">
            Đồng bộ xuyên suốt <strong>Facebook · YouTube · Threads · Instagram · TikTok</strong>. Đăng bài hàng loạt, quản lý bài viết, trả lời Comment & Tin nhắn (DM) không cần API chính thống, chừa sẵn cổng Webhook/Graph API tương lai.
          </p>
        </div>

        <div className="chip-row">
          <button
            id="subtab-social-publisher"
            type="button"
            className={`btn ${subView === 'publisher' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubView('publisher')}
          >
            <UploadCloud size={15} /> Đăng Bài & Quản Lý ({posts.length})
          </button>
          <button
            id="subtab-social-inbox"
            type="button"
            className={`btn ${subView === 'inbox' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubView('inbox')}
          >
            <MessageCircle size={15} /> Trả Lời Comment & Tin Nhắn ({unrepliedTotal} mới)
          </button>
        </div>
      </div>

      {subView === 'publisher' ? (
        <div className="grid-2-col">
          {/* Post Composer */}
          <form onSubmit={handlePublishSubmit} className="surface-panel">
            <div className="surface-header">
              <div>
                <h2 className="surface-title">Soạn & Đăng Bài Đa Nền Tảng</h2>
                <p className="surface-subtitle">
                  Tự động điều chỉnh định dạng cho Reels, Shorts, TikTok, Threads & Facebook Page
                </p>
              </div>
              <button
                id="btn-ai-compose-caption"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleGenerateSmartCopy}
              >
                <Sparkles size={13} /> AI Viết Theo Giá Đã Tối Ưu
              </button>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="social-prod-select">
                Sản phẩm gắn kèm bài viết
              </label>
              <select
                id="social-prod-select"
                className="select-box"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.recommendedPriceVnd.toLocaleString('vi-VN')}đ)
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <span className="field-label">Chọn các nền tảng MXH xuất bản</span>
              <div className="chip-row">
                {ALL_SOCIAL_CHANNELS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={`choice-chip ${
                      selectedChannels.includes(ch.id) ? 'selected-accent' : ''
                    }`}
                    onClick={() => toggleSocialChannel(ch.id)}
                  >
                    {selectedChannels.includes(ch.id) && <Check size={13} />}
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="social-post-title">
                Tiêu đề bài đăng / Tiêu đề Shorts & YouTube
              </label>
              <input
                id="social-post-title"
                className="input-box"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="social-post-caption">
                Nội dung bài viết (Caption)
              </label>
              <textarea
                id="social-post-caption"
                className="textarea-box"
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                required
              />
            </div>

            <div className="grid-equal-2">
              <div className="field-group">
                <label className="field-label" htmlFor="social-hashtags">
                  Bộ Hashtags
                </label>
                <input
                  id="social-hashtags"
                  className="input-box mono"
                  value={hashtagsRaw}
                  onChange={(e) => setHashtagsRaw(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="social-exec-mode">
                  Chế độ thực thi Adapter
                </label>
                <select
                  id="social-exec-mode"
                  className="select-box"
                  value={execMode}
                  onChange={(e) => setExecMode(e.target.value as ExecutionMode)}
                >
                  <option value="browser_session">
                    Browser Session (Không cần API chính thống)
                  </option>
                  <option value="official_api_slot">
                    Official API Slot (Lưu vào hàng đợi cổng API)
                  </option>
                </select>
              </div>
            </div>

            <button
              id="btn-publish-social-post"
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={publishing}
            >
              <UploadCloud size={16} />
              {publishing
                ? 'Đang tự động đăng lên các kênh...'
                : `Đăng Ngay Lên ${selectedChannels.length} Kênh MXH`}
            </button>

            {publishLogs.length > 0 && (
              <div className="markdown-viewer" style={{ marginTop: 14, maxHeight: 140 }}>
                {publishLogs.join('\n')}
              </div>
            )}
          </form>

          {/* Post Management List */}
          <div className="surface-panel">
            <div className="surface-header">
              <div>
                <h2 className="surface-title">Quản Lý Bài Đăng Đa Kênh ({posts.length})</h2>
                <p className="surface-subtitle">
                  Theo dõi lượt xem, bình luận, chia sẻ và trạng thái phân phối
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {posts.map((post) => (
                <div
                  key={post.id}
                  style={{
                    display: 'flex',
                    gap: 14,
                    padding: 14,
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-hairline)',
                    background: 'var(--bg-surface-muted)',
                  }}
                >
                  <img
                    src={post.mediaUrl}
                    alt={post.title}
                    className="product-thumb"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{post.title}</div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        title="Xóa bài đăng"
                        onClick={() => onDeletePost(post.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <p
                      style={{
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                        marginTop: 4,
                      }}
                    >
                      {post.caption.slice(0, 120)}...
                    </p>
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        marginTop: 8,
                        alignItems: 'center',
                      }}
                    >
                      {post.platforms.map((ch) => (
                        <span key={ch} className="badge badge-info">
                          {ch}
                        </span>
                      ))}
                      <span className="badge badge-profit">
                        {post.status === 'published' ? 'Đã đăng' : 'Đã hẹn giờ'}
                      </span>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11.5,
                          color: 'var(--text-tertiary)',
                          marginLeft: 'auto',
                        }}
                      >
                        {post.stats.views.toLocaleString('vi-VN')} xem ·{' '}
                        {post.stats.comments} bình luận
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Unified Comment & Direct Message Inbox */
        <div className="surface-panel">
          <div className="surface-header">
            <div>
              <h2 className="surface-title">
                Trung Tâm Trả Lời Comment & Tin Nhắn Hợp Nhất (5 MXH)
              </h2>
              <p className="surface-subtitle">
                Gom toàn bộ bình luận bài viết & tin nhắn khách hỏi từ Facebook, YouTube, Threads, Instagram, TikTok về một màn hình duy nhất
              </p>
            </div>
            {unrepliedTotal > 0 && (
              <button
                id="btn-batch-autoreply-all"
                type="button"
                className="btn btn-profit"
                disabled={sendingReply}
                onClick={handleBatchAutoReplyUnanswered}
              >
                <Sparkles size={14} /> AI Tự Trả Lời Toàn Bộ ({unrepliedTotal} hội thoại)
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 16,
            }}
          >
            <div className="chip-row">
              <button
                type="button"
                className={`choice-chip ${channelFilter === 'all' ? 'selected' : ''}`}
                onClick={() => setChannelFilter('all')}
              >
                Tất cả 5 kênh
              </button>
              {ALL_SOCIAL_CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={`choice-chip ${channelFilter === ch.id ? 'selected' : ''}`}
                  onClick={() => setChannelFilter(ch.id)}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <div className="chip-row">
              {(
                [
                  { id: 'all', label: 'Mọi loại tương tác' },
                  { id: 'comment', label: 'Chỉ Comment bài đăng' },
                  { id: 'message', label: 'Chỉ Tin nhắn (DM/Inbox)' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`choice-chip ${kindFilter === k.id ? 'selected-accent' : ''}`}
                  onClick={() => setKindFilter(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2-col">
            {/* Thread List */}
            <div
              style={{
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
                overflow: 'hidden',
              }}
            >
              {filteredInteractions.map((item) => {
                const isSelected = selectedThread?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`inbox-thread ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectThread(item)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 4,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="badge badge-info" style={{ textTransform: 'uppercase' }}>
                          {item.channel}
                        </span>
                        <span className="badge badge-neutral">
                          {item.kind === 'comment' ? 'Bình luận' : 'Tin nhắn'}
                        </span>
                        {item.intent === 'hot_lead_price' && (
                          <span className="badge badge-terracotta">Khách nét hỏi mua</span>
                        )}
                      </div>
                      <span
                        className={`badge ${
                          item.status === 'replied' ? 'badge-profit' : 'badge-amber'
                        }`}
                      >
                        {item.status === 'replied' ? 'Đã phản hồi' : 'Chờ trả lời'}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                      {item.customerName}{' '}
                      <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>
                        ({item.customerHandle})
                      </span>
                    </div>
                    <p
                      style={{
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                        marginTop: 4,
                      }}
                    >
                      {item.content}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Reply Composer Pane */}
            {selectedThread && (
              <div
                style={{
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 18,
                  background: 'var(--bg-surface-muted)',
                }}
              >
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    Đang xem {selectedThread.kind === 'comment' ? 'Bình luận' : 'Tin nhắn'} trên{' '}
                    <strong style={{ textTransform: 'uppercase' }}>
                      {selectedThread.channel}
                    </strong>{' '}
                    · {selectedThread.receivedAt}
                  </div>
                  <h3 style={{ fontSize: 16, marginTop: 4 }}>
                    {selectedThread.customerName} ({selectedThread.customerHandle})
                  </h3>
                  {selectedThread.postTitle && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Bài viết: <em>{selectedThread.postTitle}</em>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    padding: 13,
                    background: '#ffffff',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-hairline)',
                    marginBottom: 14,
                    fontSize: 13.5,
                  }}
                >
                  “{selectedThread.content}”
                </div>

                <div className="field-group">
                  <div className="field-label">
                    <span>Nội dung phản hồi (AI đã gợi ý sẵn theo giá tối ưu)</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setReplyDraft(selectedThread.aiSuggestedReply)}
                    >
                      Khôi phục gợi ý AI
                    </button>
                  </div>
                  <textarea
                    id="inbox-reply-textarea"
                    className="textarea-box"
                    rows={4}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                  />
                </div>

                <button
                  id="btn-send-inbox-reply"
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={sendingReply}
                  onClick={handleSendReply}
                >
                  <Send size={15} />
                  {sendingReply
                    ? 'Đang gửi qua Browser Session...'
                    : `Gửi Phản Hồi Qua Browser Session`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
