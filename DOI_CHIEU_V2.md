# Rà soát phiên bản 2 ngày 12/12/2026

Đối chiếu với DAC_TA_HE_THONG_HOC_BONG_FIT.docx, bản 1.0 tháng 12/2026. Các mục 1.2 và 4.6 xác định phạm vi. Các mục 5 đến 11 bổ sung cấu hình, dữ liệu, đường dẫn, thư tự động, AI và yêu cầu bảo vệ dữ liệu.

| Mục trong đặc tả | Cách kiểm tra | Kết quả cần thấy |
|---|---|---|
| 4.6, 6, 7, 11 | Chọn nhóm ở /nhan-tin và đồng ý xử lý dữ liệu, gửi POST /api/subscribe | Thư xác nhận có hiệu lực 24 giờ. Chỉ đổi nhóm sau xác nhận. Có thể hủy bằng liên kết trong thư |
| 5, 9 | Công khai học bổng rồi chỉnh sửa lại | Người theo dõi đúng nhóm nhận tên, nhóm, hạn theo giờ Việt Nam và liên kết. Sửa thông báo không gửi trùng |
| 1.2, 5, 6, 9 | Cấu hình mốc và chạy tác vụ thư từ 08 giờ theo giờ Việt Nam | Mặc định còn 60, 30, 7 ngày. Khóa duy nhất theo đợt và mốc chống xếp hàng trùng. Số thư thành công được cập nhật sau khi gửi. Mốc 0 dành cho tin mới |
| 1.2, 7, 8 | Mở /lich-hoc-bong và đổi năm, kiểm tra GET /api/calendar?year=2026 | Các đợt công khai xuất hiện ở từng tháng trong khoảng nhận hồ sơ, kể cả khi qua năm |
| 10 | Chọn Dự kiến 12 tháng tới | Gom lịch sử công khai theo quan hệ nhân bản. Ưu tiên tháng dự kiến, nếu thiếu thì chọn tháng xuất hiện nhiều nhất, ưu tiên đợt gần nhất khi hòa. Chu kỳ học kỳ tạm tính 6 tháng. Bỏ qua đợt một lần |
| 1.2, 10 | Nhập ngành, khóa, GPA và nhóm ở /goi-y | Loại đợt đóng, chưa mở, hết chỗ hoặc không đáp ứng điều kiện cấu hình. Ưu tiên nhóm quan tâm. Gemini có thể diễn giải 10 kết quả đầu. Điều kiện chỉ ghi trong văn bản cần đọc thêm |
| 1.2, 10 | Tạo học bổng trong quản trị, nhập văn bản hoặc PDF | Bản nháp có tên, nhà tài trợ, giá trị, số suất, điều kiện, hồ sơ, thời điểm mở và hạn nếu có dữ liệu. Cán bộ kiểm tra trước khi đăng. Thiếu Gemini thì đọc văn bản có nhãn và PDF có lớp chữ |
| 1.2, 11 | Tại /admin/tai-nguyen, lưu nháp, công khai rồi ẩn hồ sơ mẫu | /ho-so-mau chỉ tải được tệp đã công khai. Cán bộ xác nhận quyền công bố và tự ẩn danh. Không chuyển minh chứng riêng tư của sinh viên sang thư viện |
| 1.2 | Đăng đề tài hoặc tài trợ, kiểm tra /giang-vien | Tìm kiếm, lọc theo loại, xem đơn vị, thời hạn, liên kết đăng ký ngoài và PDF đính kèm nếu có |

## Giới hạn kiểm chứng

Kiểm thử dùng dữ liệu giả, SMTP nội bộ và phản hồi Gemini mô phỏng. Cần kiểm tra hộp thư của Trường và mô hình được cấp quyền khi triển khai. Thời gian chạy phụ thuộc dịch vụ bảo trì. Nếu máy chủ ngừng suốt ngày đến mốc, tác vụ không gửi lại thư đã sai số ngày. Thư tổng hợp hằng ngày cho Admin được mục 9 ghi là tùy chọn, không thuộc danh sách bắt buộc ở mục 1.2.

Xem hướng dẫn chạy trong [README](README.md) và [kiểm thử V2](tests/v2.mjs).
