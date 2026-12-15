# Đối chiếu FIT Scholarship Hub với đặc tả 1.0

Ngày 15/12/2026 · Khoa Công nghệ thông tin, Trường Đại học Lạc Hồng

Nguồn đối chiếu là DAC_TA_HE_THONG_HOC_BONG_FIT.docx trong thư mục Downloads. Bảng dưới bám theo số mục trong tài liệu. Kiểm thử dùng bản Next.js production cục bộ, PostgreSQL tạm và PGlite riêng, không gửi thư tới sinh viên. “Đọc mã” chỉ xác nhận có luồng xử lý, chưa xác nhận dịch vụ bên ngoài.

| Mục | Yêu cầu và kết quả | Nơi đối chiếu |
|---|---|---|
| 1, 1.1, 1.2 | Có luồng tra cứu không tài khoản, nộp, duyệt, công bố, xuất báo cáo. Có lịch, gợi ý, thư viện, thông báo và cơ hội giảng viên. | tests/lhu-intake.cjs, tests/v2.mjs |
| 2 | Kiểm thử riêng sinh viên, Editor và Admin. Editor tải từng minh chứng, không có quyền xuất Excel toàn đợt. API yêu cầu phiên đăng nhập khi xem đơn. | ui/Admin.tsx, lib/manage.ts |
| 3 | Danh mục NOI_BO, KHO_KHAN, THANH_TICH, QUOC_TE và nhóm tự tạo. Admin thêm, sửa, ẩn. Lịch sử giữ nguyên sau khi ẩn. | lib/db.ts, ui/Controls.tsx |
| 4.1 | Giới thiệu ngắn, sắp hết hạn trong 14 ngày, mới đăng, tìm, chọn nhóm. Theo yêu cầu giao diện sau đặc tả, dùng bảng 9 ghim, lối tắt theo nhóm trong hộp thoại, không khôi phục khối thông tin trùng bên dưới. | ui/Board.tsx, tests/board.cjs |
| 4.2 | Danh sách 12 thẻ, nhóm, giá trị, suất, hạn, trạng thái, tìm kiếm, khóa, ngành và ba cách sắp xếp. Ưu tiên hạn sắp đến trước đợt đóng. Mã trạng thái API và nhãn tiếng Việt cùng hoạt động. | ui/Site.tsx, app/api/[...path]/route.ts |
| 4.3 | Mở tờ thông báo trước rồi đến chi tiết, có nút về trang chủ. Đối tượng, hồ sơ, nhà tài trợ, giá trị, suất, ngày mở và hạn, thời gian xét, công bố, chu kỳ, tài liệu, đếm ngược theo hạn và nút đăng ký. Trường thiếu dữ liệu không được tự suy diễn. | ui/ScholarshipBody.tsx, ui/Site.tsx |
| 4.4 thông tin | MSSV 9 số, họ tên 2–100 và viết hoa đầu từ, ngày sinh, giới tính, SĐT, email, lớp, khoa, ngành, khóa. GPA, điểm rèn luyện, hoàn cảnh và câu hỏi riêng theo cấu hình. Đồng ý xử lý dữ liệu bắt buộc. | ui/Application.tsx, lib/service.ts |
| 4.4 tệp | PDF, PNG, JPEG, giới hạn 5 tệp ban đầu, tối đa 5 MB mỗi tệp. Kiểm tra đuôi, chữ ký định dạng và kích thước. Đã thử tệp sai và quá cỡ. Mỗi đợt bổ sung lưu riêng. | tests/v2.mjs, tests/lhu-intake.cjs |
| 4.4 nghiệp vụ | Kiểm tra trùng mã, đầy, quá hạn, thư xác nhận, mã đơn, sửa qua liên kết trước hạn và chặn sửa sau hạn. Đã thử giới hạn 5 lần/10 phút theo IP proxy. Turnstile cần khóa thật. | lib/service.ts, tests/v2.mjs |
| 4.5 | Tra cứu MSSV và email, lịch sử, năm trạng thái, bổ sung tệp. Đạt và không đạt chỉ hiện sau khi Admin công bố theo yêu cầu bổ sung. | ui/Review.tsx, lib/results.ts |
| 4.6 | Đăng ký theo nhóm, xác nhận qua email, hủy nhận, thông báo mới và nhắc hạn. | lib/opportunities.ts, tests/v2.mjs |
| 5.1 | Dashboard theo năm, bốn chỉ số, biểu đồ 30 ngày, nhóm, sắp hết hạn, hàng chờ và 5 hồ sơ mới. Nội bộ đếm theo trạng thái xét. Thống kê đã công bố tính theo kết quả sinh viên đang thấy. | ui/AdminDashboard.tsx, lib/manage.ts |
| 5.2 | Tạo, sửa, tìm, lọc, đóng, ẩn, nháp, công khai, xóa mềm, nhân bản, ảnh, mô tả, tệp, chu kỳ, giới hạn đơn, cấu hình trường, câu hỏi riêng và xem trước. Đã kiểm tra thao tác lưu và đồng bộ nội dung. | ui/Editor.tsx, lib/manage.ts |
| 5.3 | Bảng theo đợt, tìm và lọc, cảnh báo nhiều email trên một MSSV, xem chi tiết, tải tệp, duyệt lẻ/hàng loạt, ghi chú riêng/công khai, gửi thư tùy chọn. Kiểm thử đọc lại XLSX và đối chiếu nội dung ZIP. | ui/Admin.tsx, ui/ApplicationQueue.tsx, tests/lhu-intake.cjs |
| 5.4–5.6 | Danh mục, nhập lớp Excel, tài khoản, phân vai, khóa, nhật ký, thông tin khoa, logo, mẫu thư, địa chỉ gửi, CAPTCHA và mốc nhắc. Thông tin đăng nhập SMTP chỉ cấu hình ở môi trường máy chủ. | ui/Controls.tsx, lib/manage.ts |
| 6 | PostgreSQL. Dùng bảng danh mục chung, JSONB cho cấu hình, câu hỏi và câu trả lời, bytea cho tệp riêng tư. Lưu lịch sử, phiên, email, đăng ký nhận tin, nhật ký nhắc và nhật ký thao tác. Tên bảng và cấu trúc vật lý khác mẫu SQL. Các mốc chưa có nguồn để trống và chỉ mở khi có cờ tiếp nhận FIT. | lib/schema.sql, lib/db.ts |
| 7.1 | Kiểm tra đường dẫn nhóm, danh sách, chi tiết, nộp multipart, tra cứu, sửa GET/PUT, đăng ký tin và lịch. Lỗi có mã và thông báo, trùng đơn trả DUPLICATE_APPLICATION. | app/api/[...path]/route.ts |
| 7.2 | Đăng nhập, Dashboard, CRUD học bổng, clone, danh sách và chi tiết đơn, PATCH cá nhân và hàng loạt, Excel, ZIP, danh mục và tài khoản. Phiên đăng nhập được kiểm tra phía máy chủ. | lib/manage.ts, tests/v2.mjs |
| 8 | Các đường dẫn sinh viên và admin có trong bộ định tuyến. Bảng, hộp thoại, điều hướng, biểu mẫu 3 bước, lưu tạm dữ liệu chữ trong sessionStorage. Sau tải lại phải chọn tệp và xác nhận đồng ý lại. | ui/Site.tsx, ui/Admin.tsx, ui/Application.tsx |
| 9 | Thư nộp, kết quả, bổ sung, học bổng mới, nhắc 60/30/7 và tổng hợp tùy chọn. Từ 08 giờ Việt Nam, tổng hợp ngày trước cho Admin đang hoạt động. Cần dịch vụ maintenance để tự chạy trên máy chủ. | scripts/maintenance.mjs, lib/opportunities.ts |
| 10 | Trích 8 trường thông báo, dán văn bản hoặc nhập PDF. Lọc theo khóa, ngành, GPA, nhóm, dự báo 12 tháng theo chuỗi nhân bản, chu kỳ và tháng dự kiến. Kiểm thử luật và trích theo nhãn, chưa gọi Gemini thật. | lib/assistant.ts, lib/opportunities.ts |
| 11 | bcrypt và phiên máy chủ 8 giờ thay JWT theo lựa chọn ở mục 7. Liên kết ký có thời hạn, thông báo mục đích, đồng ý, giới hạn vai trò, xóa theo thời hạn cấu hình. Sao lưu mỗi ngày, giữ 30 bản theo mã nguồn. Chưa xác nhận HTTPS, máy chủ lưu trữ và khôi phục bản sao của trường. | lib/service.ts, scripts/backup.mjs, scripts/maintenance.mjs |
| 12 | Next.js App Router, TypeScript, PostgreSQL, CSS, truy vấn SQL tham số hóa, ExcelJS, SMTP, Turnstile và Gemini tùy chọn. Công nghệ đề xuất trong tài liệu là lựa chọn, không triển khai đồng thời mọi phương án. | package.json, .env.example |
| 13 | Bản thử nội bộ có chức năng mở rộng. Lịch triển khai thực tế, thu số liệu thật và hồ sơ Mẫu 3 thuộc giai đoạn nghiệm thu của Khoa. Không dùng số liệu thử làm minh chứng triển khai. | README.md |
| 14 | Báo cáo năm học có đợt theo nhóm, lượt xem, MSSV duy nhất và tổng đơn, thời điểm nộp, số sinh viên đạt, giá trị, suất chưa quy đổi, nhóm khó khăn và số ngày xử lý. Đơn không có hạn phù hợp được tách khỏi nộp sớm và 7 ngày cuối. | lib/manage.ts, tests/lhu-intake.cjs |

## Mục 15 · Kiểm tra nghiệm thu MVP

1. Danh sách, lọc, chi tiết và bảng trên điện thoại, máy tính. Bảng đã kiểm tra các chiều rộng 320, 390, 768, 1024, 1366 và 1850 px.
2. Đã nộp thành công, thấy mã, nhận thư trên máy chủ SMTP giả lập, thử trùng và sửa đơn.
3. Đã tra cứu, đối chiếu trạng thái riêng và bổ sung minh chứng.
4. Đã thử tài khoản quản trị, tạo đợt, sửa, ẩn và cấu hình.
5. Đã thử duyệt, yêu cầu bổ sung, công bố, sửa kết quả và gửi lại thông báo bằng SMTP nội bộ.
6. Đã mở tệp Excel và giải nén ZIP để đối chiếu dữ liệu.
7. Đã kiểm tra số liệu năm học, phân biệt đã công bố và nội bộ.
8. Đã thử đơn trùng, quá hạn, đủ số lượng, tệp sai, quá 5 MB, thiếu đồng ý và giới hạn IP.

## Kết quả đo tại máy phát triển

- Danh sách học bổng từ lúc điều hướng đến lúc thẻ đầu hiển thị trên Chrome mất 165 ms ở chiều rộng 390 px và 144 ms ở 1440 px trong một lượt đo sau khi máy chủ đã khởi động. Trang đầu có 12 thẻ, trang sau có 2.
- PostgreSQL đã nhận 500 đơn từ 500 MSSV trong 20,194 giây ở bài thử 6 luồng. Kiểm tra lại tổng đơn và số người trên Dashboard. Có thể chạy lại với biến FIT_BENCHMARK=1 khi chạy tests/v2.mjs.
- 13 hồ sơ qua trình duyệt, 26 tệp ban đầu và 4 tệp bổ sung được tải lại và so sánh từng byte. Học bổng còn lại bị chặn ở giao diện và API do đã hết hạn.

## Điều kiện vận hành

- 13 chính sách nhận hồ sơ nội bộ và 1 thông báo đã đóng là cấu hình cục bộ. Khoa cần duyệt các đợt, thời hạn và danh mục minh chứng trước khi công khai. Không coi giao dịch nội bộ là xác nhận cấp học bổng của LHU.
- Thiết lập proxy tin cậy ghi đè IP, khóa CAPTCHA, HTTPS, SMTP và dịch vụ bảo trì theo README. Không dùng tiêu đề IP do trình duyệt tự đặt. Khi thiếu proxy, giới hạn dự phòng theo MSSV và học bổng không thay thế kiểm soát IP.
- Mốc tải thử 500 đơn là bài kiểm tra cục bộ qua API, 6 luồng, PDF nhỏ và SMTP giả lập. Không tương đương 500 người cùng lúc hay 500 bộ hồ sơ 25 MB.
- Chỉ bật xóa theo thời hạn khi đã chốt chính sách và thử khôi phục. Chưa xác nhận hạ tầng ngoài máy phát triển hoặc kết luận tuân thủ pháp lý.
