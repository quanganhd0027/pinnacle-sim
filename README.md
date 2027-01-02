# Pinnacle Sim

Mô phỏng sân RECF Achieve: Pinnacle (theo Game Manual v4.0, 27/12/2026). Bản không chính thức, dùng để luyện tập.

**Mở trên mạng:** https://quanganhd0027.github.io/pinnacle-sim/ (trang dán code: thêm `#dan-code` vào cuối đường link)

**Chạy không cần mạng:** mở `pinnacle-sim.html` (trên GitHub là `index.html`) bằng Chrome hoặc Edge. Không cần cài gì.

**Sửa mã nguồn:** `npm install`, sau đó `npm run build` để tạo lại `pinnacle-sim.html`, `npm test` để chạy kiểm thử.

**Vẽ đường đi:** Menu → Vẽ đường đi (hoặc thêm `#duong-di` vào cuối đường link). Bấm lên sân để chấm điểm; bấm vào goal, loader đỏ, roller hoặc cup đứng riêng thì trang tự thêm đủ lệnh nâng, kẹp, xoay. Bấm lại goal hay loader đã có số để thêm lượt nữa (gắp, xếp, quay lại gắp, xếp tiếp). Trang báo trước chỗ robot sẽ đụng, tự thêm điểm vòng tránh, rồi viết ra khối lệnh, Python và C++ chỉ dùng lệnh có thật của VEXcode V5. Đường đi tính theo hình học nên robot thật sẽ lệch dần; góc `arm_motor` và `claw_motor` là của robot mô phỏng, cần đo lại trên robot thật.

**Dán code chạy tự động:** Menu → Dán code chạy tự động. Nhận mã Python, C++ viết cho VEXcode V5, tệp `.v5blocks`, `.v5python`, `.v5cpp`, hoặc khối chép từ trang này. Không hỗ trợ PROS. Cảm biến không có trong mô phỏng (Limit, Bumper, Vision, Rotation…) được thay bằng bản giả để chương trình vẫn chạy.

**Khối lệnh:** tên khối, màu và cách xếp nhóm theo VEXcode V5; chữ trên khối đổi được giữa tiếng Việt và tiếng Anh (menu Tệp). Mở và lưu được tệp `.v5blocks`; tệp lưu ra mở được trong VEXcode V5 (đã thử với bản web 4.68.1), trừ các khối nhóm "Mô phỏng" chỉ có ở đây. Dự án của VEXcode có khối mà trang chưa có sẽ tự mở ở trang Dán code dưới dạng mã.

| Thư mục | Nội dung |
|---|---|
| `src/core` | kích thước sân, vật lý, robot, luật, chấm điểm, AI |
| `src/lang` | bộ thông dịch Python và C++, API kiểu VEXcode |
| `src/path` | tính đường đi và viết ra khối, Python, C++ |
| `src/blocks` | khối lệnh kéo thả |
| `src/view` | dựng hình 3D |
| `src/ui` | giao diện, xưởng robot |
| `tests` | kiểm thử tự động |

Số đo nào lấy từ sách luật và số đo nào là ước lượng được ghi trong thẻ **Luật** của chương trình và trong `src/core/constants.js`.
