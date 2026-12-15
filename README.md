# FIT Scholarship Hub
Cổng học bổng của Khoa CNTT, Trường Đại học Lạc Hồng. Dự án dùng TypeScript, Next.js App Router và PostgreSQL. Trình duyệt sinh viên và trang quản trị dùng cùng máy chủ.
## Chạy thử trên máy cá nhân
Trên Windows, nhấp đúp `Mo-website.cmd` rồi truy cập http://127.0.0.1:3000. Giữ cửa sổ máy chủ mở trong lúc dùng. Lệnh tương đương là `npm run demo`. Chế độ này dùng cơ sở dữ liệu minh họa và mặc định lưu email vào thư mục cục bộ. Khi sửa mã, dùng chế độ phát triển hoặc biên dịch lại trước khi chạy bản demo.
Dùng Node.js 22 LTS và npm. Chạy `npm ci` rồi `npm run dev` trong thư mục dự án và mở http://localhost:3000. Bản phát triển nhập thông báo LHU 2026 và sử dụng cơ sở dữ liệu PostgreSQL nhúng (PGlite) tại `.data/pg`. Bản phát triển dùng .next và bản đóng gói dùng .next-release. Chỉ chạy một tiến trình ứng dụng cho mỗi thư mục PGlite. Hãy đóng máy chủ phát triển trước khi mở demo trên cùng cổng. Dùng `npm run check` để kiểm tra kiểu và `npm run build` để biên dịch.
- Trang sinh viên ở `/`, danh sách tại `/hoc-bong`, tra cứu tại `/tra-cuu`.
- Vào `/admin` với tài khoản và mật khẩu sinh ngẫu nhiên trong `.data/admin-local.txt`. Thư mục này nằm ngoài thư mục web công khai và đã được loại khỏi Git.
- Khi chạy thử cục bộ mà chưa có SMTP, thư xác nhận, liên kết sửa và thư đổi trạng thái được ghi riêng tại `.data/mail`. Cấu hình SMTP để gửi đến hộp thư thật.
- Có thể chạy bản build một tiến trình với `FIT_LOCAL_DEMO=1` và `npm start` để trải nghiệm trên máy cá nhân. Bản dành cho Trường dùng DATABASE_URL.
## Kết nối máy chủ thật
Sao chép `.env.example` thành `.env.local`. Điền DATABASE_URL của PostgreSQL, APP_URL là địa chỉ HTTPS của website, ADMIN_EMAIL và ADMIN_PASSWORD ít nhất 12 ký tự **trước lần chạy đầu**. Cơ sở dữ liệu phải tồn tại, tài khoản kết nối có quyền tạo bảng. Ứng dụng khởi tạo bảng, danh mục và quản trị đầu tiên khi nhận yêu cầu đầu. Chế độ PostgreSQL máy chủ không tạo học bổng minh họa.
1. Điền SMTP_HOST, SMTP_PORT, SMTP_FROM và thông tin xác thực của Khoa. Email giao dịch được ghi vào hàng đợi cùng giao dịch lưu đơn. Máy chủ thử gửi sau khi tiếp nhận, yêu cầu bổ sung hoặc công bố kết quả. Admin theo dõi hàng đợi trong Cấu hình.
2. Điền TURNSTILE_SITE_KEY và TURNSTILE_SECRET. Bật CAPTCHA trong trang Cấu hình. Cấu hình reverse proxy để thay thế tiêu đề IP của khách (ví dụ X-Real-IP), chặn truy cập trực tiếp tới máy ứng dụng rồi đặt TRUST_PROXY_IP_HEADER theo tên tiêu đề đó. Khi thiếu địa chỉ IP tin cậy, hệ thống giới hạn dự phòng theo MSSV và học bổng, kèm ngưỡng chung cho lượt tải lên. Phải cấu hình proxy trước khi triển khai để áp dụng đúng 5 lần mỗi IP trong 10 phút.
3. Chạy `npm ci`, `npm run build`, `npm start`. Đặt máy chủ sau HTTPS. Thiết lập giới hạn kích thước yêu cầu tại reverse proxy đủ cho 5 tệp 5 MB và phần dữ liệu form.
4. Để tự động sao lưu và gửi lại thư đang chờ, đặt MAIL_JOB_SECRET thành chuỗi ngẫu nhiên dài, cài pg_dump tương thích với PostgreSQL rồi chạy `node --env-file=.env.local scripts/maintenance.mjs` như dịch vụ chạy liên tục. Tác vụ sao lưu hằng ngày, giữ 30 bản thành công tại BACKUP_DIR, và kiểm tra hàng đợi email mỗi phút. File minh chứng được lưu riêng bằng bytea trong PostgreSQL nên nằm trong bản sao lưu. Hạn chế quyền đọc thư mục backup. Phục hồi vào cơ sở dữ liệu trống bằng pg_restore.
5. Khi Khoa chốt thời gian lưu giữ, có thể đặt RETENTION_DAYS cho dịch vụ trên. Giá trị dương bật xóa vĩnh viễn đơn quá hạn lưu kể từ lần cập nhật cuối, kèm câu trả lời, file, lịch sử trạng thái và email quá hạn. Xuất báo cáo nghiệm thu trước khi áp dụng. Mặc định chức năng xóa tự động tắt.
## Đối chiếu và báo cáo

- Xem [Bảng đối chiếu đặc tả FIT](DOI_CHIEU_DAC_TA_FIT.md) để kiểm tra phạm vi, kết quả thử và các bước triển khai còn phụ thuộc hạ tầng.
- Trong Cấu hình, có thể bật tổng hợp hằng ngày để gửi số đơn của ngày hôm trước theo từng học bổng đến tài khoản Admin đang hoạt động. Dịch vụ bảo trì xử lý từ 08:00 giờ Việt Nam, mỗi ngày một lần. Mặc định tắt.
- Thống kê xét duyệt phản ánh quyết định nội bộ. Giá trị và số người đạt trên báo cáo năm học dựa trên kết quả đã công bố. Đơn không có hạn hoặc có hạn trước ngày nộp được thống kê riêng.

## Tiếp nhận và xét duyệt hồ sơ

1. Vào `/admin`, chọn năm học. Nhấn vào một trạng thái để mở danh sách tương ứng hoặc chọn **Xét duyệt** ở một trong năm hồ sơ mới nhất. Số trên thanh bên đếm đơn **Đã nhận** của mọi năm học. Hai số sinh viên đạt và không đạt được đếm riêng theo MSSV trong từng nhóm kết quả. Một sinh viên có thể thuộc cả hai nhóm khi đăng ký nhiều học bổng.
2. Vào **Quản lý hồ sơ → Tất cả hồ sơ** (`/admin/ho-so`) để tìm theo mã đơn, MSSV, tên hoặc email, kết hợp năm học, học bổng, lớp và trạng thái. Mỗi trang có tối đa 20 hồ sơ. Khi chuyển tab, hệ thống giữ năm học và học bổng đã chọn. Admin chọn một học bổng để xuất Excel hoặc ZIP. Các tệp xuất bao gồm toàn bộ đơn của học bổng đó, kể cả các đơn ngoài bộ lọc hiện tại.
3. Vào **Quản lý hồ sơ → Xét duyệt** (`/admin/xet-duyet`) để xử lý đơn đã nhận và đang xét, mặc định cũ nhất trước. Chọn **Xét duyệt** để xem minh chứng, ghi chú và lịch sử. Với đơn cần bổ sung, ghi rõ tài liệu cần nộp vào **Ghi chú gửi sinh viên**. Nội dung ở **Ghi chú nội bộ** chỉ dành cho cán bộ.
4. Khi nhiều hồ sơ có cùng kết quả, chọn từng dòng hoặc chọn cả trang (tối đa 20 đơn), kiểm tra ghi chú dùng chung, lựa chọn gửi email và xác nhận cập nhật. Đổi bộ lọc hoặc trang sẽ bỏ lựa chọn. Nếu một hồ sơ vừa thay đổi, hệ thống hủy cả lượt cập nhật. Nhấn **Làm mới** và kiểm tra lại trước khi duyệt.

## Công bố kết quả và thông báo cho sinh viên

1. Cán bộ chọn **Đạt** hoặc **Không đạt**, ghi lý do, chọn gửi email và lưu. Kết quả này chỉ dùng nội bộ đến khi Admin công bố. **Cần bổ sung** hiện ngay sau khi lưu để sinh viên kịp nộp minh chứng.
2. Admin vào **Quản lý hồ sơ → Chờ công bố** rồi chọn học bổng. Đối chiếu số đơn đạt, không đạt, số hồ sơ còn chờ và số thư. Nhấn **Công bố kết quả** và xác nhận. Tất cả kết quả đang chờ công bố của học bổng trên mọi trang sẽ được công khai cho từng sinh viên. Đơn chưa có quyết định vẫn chờ xét.
3. Sinh viên vào `/tra-cuu`, nhập MSSV và email rồi mở **Lịch sử xử lý hồ sơ**. Khi thay đổi giữa hai kết quả Đạt và Không đạt, sinh viên thấy quyết định công bố gần nhất cho đến lần công bố tiếp theo. Hồ sơ có trước nâng cấp giữ nguyên trạng thái đã hiển thị. Không tự gửi lại thư cũ.
4. Điền SMTP_HOST, SMTP_PORT (587 STARTTLS hoặc 465 TLS theo máy chủ), SMTP_USER, SMTP_PASS, SMTP_FROM và APP_URL trong `.env.local`. Dùng tài khoản SMTP của đơn vị. Không chia sẻ mật khẩu trong chat hay đưa tệp này lên Git. APP_URL phải là địa chỉ sinh viên truy cập được. Với `Mo-website.cmd`, thêm FIT_ENABLE_SMTP=1. Khi chạy Next.js trực tiếp, SMTP_HOST bật chế độ gửi thật. Khởi động lại máy chủ sau khi thay đổi.
5. Vào **Cấu hình**, kiểm tra địa chỉ gửi, mẫu thư và bật **Gửi email đổi trạng thái**. Nhấn **Kiểm tra kết nối SMTP** để kiểm tra kết nối và xác thực mà không gửi email. Nên thử công bố với hồ sơ của chính cán bộ trước khi áp dụng cho sinh viên. Duy trì dịch vụ maintenance đã nêu ở trên để xử lý hàng đợi theo phút.
6. Trong **Cấu hình → Email giao dịch**, chọn **Làm mới**. Thư lỗi được thử lại sau ít nhất 5 phút. Chọn **Gửi lại** để thử sớm hoặc gửi lại thông báo kết quả còn hiệu lực. Admin cũng có thể mở hồ sơ, chọn **Gửi lại kết quả đã công bố** cho quyết định cũ. SMTP tiếp nhận chưa bảo đảm thư vào hộp thư chính. Bản thử lưu tệp TXT và HTML kết quả ở `.data/mail`.

## Sử dụng phiên bản 2

- Tại `/nhan-tin`, chọn nhóm rồi xác nhận qua email trong 24 giờ. Đăng ký lại và xác nhận để đổi nhóm. Mỗi thư thông báo có liên kết hủy. Khi chạy demo, mở tệp mới nhất trong `.data/mail` và sao chép cả phần sau dấu # của liên kết vào trình duyệt.
- Duy trì dịch vụ ở bước 4 để xử lý thông báo mới và nhắc hạn từ 08 giờ sáng theo giờ Việt Nam. Mốc mặc định là 60, 30 và 7 ngày trước hạn. Tác vụ có thể chạy bù trong cùng ngày. Hệ thống ghi nhận mỗi đợt và mốc một lần khi xếp hàng, sau đó theo dõi kết quả chuyển thư. Chế độ demo tự chạy tác vụ thư khi máy chủ mở.
- `/lich-hoc-bong` hiển thị lịch chính thức theo năm và dự báo riêng cho 12 tháng tiếp theo. Ưu tiên tháng dự kiến của đợt mới nhất, nếu thiếu thì dùng tháng mở thường gặp nhất trong chuỗi nhân bản. Tạm tính mỗi học kỳ cách nhau 6 tháng. Đợt một lần không được dự báo.
- Tại `/goi-y`, sinh viên khai khóa, ngành, GPA và nhóm quan tâm. Bộ lọc và xếp hạng chạy tại máy chủ. Kết quả chỉ hỗ trợ lựa chọn, sinh viên cần đọc điều kiện trong từng thông báo.
- Để bật Gemini, đặt `GEMINI_API_KEY` và `GEMINI_MODEL` theo mô hình được cấp quyền trong `.env.local` rồi khởi động lại. Gemini nhận lý do xếp hạng khi sinh viên chọn giải thích và nhận nội dung thông báo khi cán bộ yêu cầu trích xuất. Chỉ gửi thông báo được phép chia sẻ. Khi thiếu khóa hoặc dịch vụ lỗi, hệ thống dùng lý do theo luật và đọc văn bản có nhãn, kể cả PDF có lớp chữ. Với bản quét, hãy nhập nội dung nếu không có Gemini.
- Mở `/admin/hoc-bong/tao-moi` và chọn **Điền từ thông báo gốc hoặc PDF**. Kiểm tra tên, nhà tài trợ, giá trị, số suất, điều kiện, hồ sơ, thời gian mở và hạn nộp trước khi công khai. PDF tối đa 5 MB.
- Tại `/admin/tai-nguyen`, lưu nháp, công khai hoặc ẩn nội dung. Chỉ đăng PDF hồ sơ đạt học bổng sau khi được phép và đã ẩn thông tin cá nhân, kể cả siêu dữ liệu. Thư viện `/ho-so-mau` tách biệt với tệp sinh viên nộp. Trang `/giang-vien` giới thiệu đề tài và tài trợ, dẫn đến nơi đăng ký do cán bộ khai báo.

### Kiểm tra lại V2

Chạy `npm ci --prefix tests` rồi `npm run build` và `node tests/v2.mjs` từ thư mục gốc. Bộ kiểm thử dùng PostgreSQL tạm, SMTP nội bộ và máy chủ riêng trên các cổng 15582, 15483 và 3421. Chạy sau 08 giờ sáng theo giờ Việt Nam để kiểm tra cả ba mốc trong ngày. Không dùng dữ liệu đang vận hành. Các thư gửi lỗi được xếp lịch thử lại sau 5 phút. Mỗi lần gửi tin học bổng, máy chủ đối chiếu lại nhóm đăng ký, trạng thái và hạn nộp.

Đăng ký mới qua `POST /api/subscribe` cần có `email`, `category_codes` và `consent: true`. Người dùng xác nhận bằng liên kết trong thư. Yêu cầu chưa xác nhận hết hạn sau 24 giờ và được dọn trong lần chạy nhắc hạn tiếp theo. Nếu người dùng đổi nhóm mà chưa xác nhận, hệ thống vẫn giữ nhóm đã xác nhận trước đó.

## Quy ước nghiệp vụ cần Khoa xác nhận
- Ngày giờ trên form quản trị và trang chi tiết đều dùng giờ Việt Nam (UTC+7).
- Một MSSV chỉ có một đơn cho mỗi đợt. Tra cứu bằng MSSV và email. Sửa bằng token trong email đến hạn. Khi Khoa yêu cầu bổ sung, sinh viên dùng trang tra cứu hoặc liên kết email để thêm minh chứng cả sau hạn nếu đợt vẫn công khai. Mỗi yêu cầu bổ sung nhận tối đa 5 tệp, từng tệp tối đa 5 MB, tách khỏi hạn mức hồ sơ nộp ban đầu. Khi nhận tệp, hệ thống ghi lịch sử và chuyển hồ sơ về Đang xét. Khoa có thể yêu cầu thêm một đợt bổ sung.
- Các nhóm mặc định có thể ẩn hoặc chỉnh tên. Bộ lọc ngành và khóa áp dụng cho đợt có giới hạn tương ứng hoặc mở cho tất cả.
- Chỉ số tiếp cận học bổng hoàn cảnh khó khăn được tính theo MSSV đã nộp vào nhóm KHO_KHAN. Tổng tiền tính theo giá trị mỗi suất của hồ sơ Đạt. Suất chưa quy đổi tiền xuất riêng. Thời gian xử lý tính đến thời điểm thực tế công bố do cán bộ ghi nhận.
- Editor quản lý học bổng và xét hồ sơ. Chỉ Admin xuất Excel, tải ZIP, xuất báo cáo, quản lý tài khoản, danh mục và cấu hình. Chọn đăng nhập email/mật khẩu và session hết hạn sau 8 giờ.
- Danh mục ngành, lớp và khóa ban đầu dùng để khởi động. Khoa thay bằng danh mục chính thức trong trang quản trị.


Logo tiếng Việt được lấy từ [bộ nhận diện chính thức của Đại học Lạc Hồng](https://lhu.edu.vn/446/29804/Nhan-dien-thuong-hieu.html). Admin có thể thay URL logo tại Cấu hình.

## Đối chiếu MVP với đặc tả 1.0 tháng 12/2026

Các số trang dưới đây theo bản Word 13 trang. Cột kiểm tra là cách Khoa có thể nghiệm thu trên dữ liệu thử.

| Trang và mục | Chức năng và cách kiểm tra |
|---|---|
| 1–2, mục 1–3 | Truy cập không đăng nhập để xem và nộp. Dùng Editor để tạo, sửa học bổng và xét hồ sơ. Dùng Admin để xuất dữ liệu, thêm hoặc khóa tài khoản và sửa danh mục. Bốn nhóm gốc dùng mã NOI_BO, KHO_KHAN, THANH_TICH, QUOC_TE. |
| 2, mục 4.1–4.2 | Trang chủ có ô tìm kiếm, nhóm, đợt mới và hạn trong 14 ngày. Dùng 13 học bổng công khai để kiểm tra trang đầu 12 thẻ, trang sau 1 thẻ. Kết hợp nhóm, trạng thái, ngành, khóa và ba kiểu sắp xếp. |
| 2–3, mục 4.3 | Xem giá trị, số suất, nhà tài trợ, điều kiện, hồ sơ, thời gian xét, dự kiến hoặc thực tế công bố, chu kỳ, đếm ngược và tệp. Đủ trần hồ sơ thì ẩn nút nộp dù còn hạn. |
| 3–4, mục 4.4 | Form có 9 trường chung bắt buộc, 2 trường tự chọn, 4 trường theo cấu hình, câu hỏi riêng. Kiểm tra MSSV 9 số, điện thoại Việt Nam, email, tên 2–100 ký tự, GPA 0–4, rèn luyện 0–100, hoàn cảnh 2.000 ký tự, đồng ý xử lý dữ liệu. Thử nộp lại cùng MSSV bằng email khác. |
| 4, mục 4.5 | Dùng MSSV và email để tra cứu 5 trạng thái. Kiểm tra ghi chú nội bộ chỉ hiện cho cán bộ. Yêu cầu bổ sung rồi tải tệp từ trang tra cứu. |
| 4–5, mục 5.1–5.2 | Kiểm tra 4 thẻ thống kê, biểu đồ 30 ngày và theo nhóm, danh sách gần hạn, báo cáo theo năm. Tạo nháp, xem trước, đăng, ẩn, đóng sớm, đổi cấu hình form, gỡ tệp, nhân bản sang năm mới. Đơn đã nộp giữ cấu hình lúc nộp. |
| 5, mục 5.3–5.6 | Tìm theo MSSV hoặc tên, lọc lớp và trạng thái, xem cảnh báo khác email, xét từng đơn hoặc hàng loạt, ghi chú và gửi thư. Kiểm tra Excel, ZIP, nhập lớp ở cột A, nhật ký, thông tin Khoa, logo, mẫu thư, địa chỉ gửi, CAPTCHA và cấu hình mốc nhắc. Thông tin kết nối SMTP và khóa bí mật đặt trên máy chủ. |
| 5–10, mục 6–8 | PostgreSQL lưu cấu hình và câu trả lời bằng JSONB, tệp bằng bytea. REST công khai và quản trị nằm trong app/api. Session có hạn 8 giờ. Giao diện 3 bước lưu nháp trong phiên trình duyệt. Khi tải lại cần chọn lại tệp. |
| 10–11, mục 9–11 | Email xác nhận có mã, tên, liên kết sửa và tra cứu. Đạt và Không đạt kích hoạt thư khi công bố. Cần bổ sung kích hoạt thư ngay khi lưu, theo cấu hình. Kiểm tra HTTPS, IP qua proxy, Turnstile, SMTP của Khoa, sao lưu và phục hồi trên máy chủ đích trước khi vận hành. Thư tổng hợp ngày là tùy chọn. |
| 12, mục 12–13 | Dùng TypeScript, Next.js và PostgreSQL. Giữ chức năng gửi nhắc tự động, lịch dự báo, đăng ký nhận tin, AI, thư viện mẫu và mở rộng giảng viên trong phạm vi v2 theo mục 1.2. Lộ trình của Khoa dự kiến thử nhắc hạn vào tháng 03/2027. |
| 12–13, mục 14 | Xuất báo cáo năm để đối chiếu số đợt đã đăng theo nhóm, lượt xem, MSSV duy nhất và số đơn, nộp sớm và 7 ngày cuối, người đạt và giá trị, nhóm khó khăn, số ngày xử lý từng đợt. Các quy ước tính nêu ở phần trên. |
| 13, mục 15 | Kiểm tra đủ 8 tiêu chí bằng hai vai trò trên máy tính và điện thoại. Bốn ca từ chối cần lặp lại sau mỗi lần thay đổi quy tắc tiếp nhận gồm đơn trùng, quá hạn, sai tệp và vượt 5 lượt trong 10 phút từ cùng IP. |


### Danh mục LHU 2026–2027
Ngày 14/12/2026, danh mục gồm 10 diện tuyển sinh chính quy và một thông báo QHQT đã hết hạn. Nội dung và liên kết gốc trong lib/lhu2026.ts được đối chiếu thủ công. Các thông báo không tự cập nhật theo nguồn. Không nhận hồ sơ hay gửi thư nhắc hạn cho các bản ghi này.

Cơ sở dữ liệu cục bộ mặc định tự nhập một lần. Đối với PostgreSQL máy chủ hoặc thư mục thử riêng, đặt FIT_LHU_2026=1 để nhập khi khởi tạo kết nối. Giao dịch ghi mốc lhu-2026-v1 trong bảng scholarship_imports. Các mẫu mặc định được chuyển sang bộ lọc Ẩn, giữ nguyên ID và hồ sơ liên quan.

Quản trị có thể ẩn hoặc công khai tại Học bổng → Thông tin LHU. Khi Khoa có thông báo tiếp nhận qua FIT, tạo đợt riêng với thời hạn và biểu mẫu đã được phê duyệt.
