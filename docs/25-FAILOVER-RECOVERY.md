# Ứng phó mất kết nối

Khi 01 ngừng, giữ edge hoạt động, giám sát đĩa outbox và các cảnh báo cục bộ. Không có dashboard dự phòng tự động. Khi 01 hồi phục, so thời gian mẫu, UUID và lượng tồn. Khi edge mất, không gửi lệnh, kiểm tra tại máy. Không di chuyển kết nối LAN sang 01.

Khi cần khôi phục DB trên máy khác, cô lập nguồn ghi cũ, kiểm chứng backup và xác minh đúng một primary. Chỉ chuyển origin sau khi API, session và quyền máy đúng. Không bật đồng thời hai đầu tunnel nếu một origin chưa sẵn sàng. Diễn tập trước trong lab.
