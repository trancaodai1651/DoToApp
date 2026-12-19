# Print Farm Agent

Hàm registerPrintSkills tại modules/agent/index.js nhận registry có register(name,fn), Farm và Production. Host phải cung cấp danh tính từ phiên tin cậy, không lấy vai trò từ hội thoại. Chưa có host thực tế.

Tầng 1 truy vấn trạng thái, thời gian, lỗi, lịch sử, tồn nhựa, lịch bảo trì và tổng sản xuất. Tầng 2 chỉ dùng giao thức LAN qua edge. Không dùng LLM để polling. Camera trả đường dẫn nội bộ có kiểm tra phiên. Những skill pause, resume, cancel và skip bị từ chối và ghi audit khi có máy hợp lệ. Slicing từ chối tới khi có worker đã nghiệm thu. Các tầng suy luận 3–5 để dành cho yêu cầu phân tích có chủ đích.
