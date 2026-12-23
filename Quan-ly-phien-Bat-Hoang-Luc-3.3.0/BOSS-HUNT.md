# Tài liệu kỹ thuật: Tính năng Săn Boss

## 1. Kiến trúc và các tệp đã triển khai

- `boss-model.mjs`: Mô hình dữ liệu boss thống nhất (`normalizeBossRecord`, `bossInstanceKey`), giải mã mask khu 64-bit bằng `BigInt` (`decodeKhuMask`, `parseMask64`), định dạng sát thương Int64 (`parseInt64`, `formatInt64`, `normalizeDpsView`), ưu tiên cấp theo instance (`resolveBossRank`), đánh giá áp chế cảnh giới (`evaluateRealmSuppression`), tính trạng thái/countdown (`computeBossStatus`, `formatCountdown`), lọc/sắp xếp/thống kê (`filterBosses`, `sortBosses`, `summarizeBosses`).
- `boss-sync.mjs`: `BossTracker` quản lý đồng bộ dữ liệu runtime theo từng phiên, chống trùng lặp, tự xóa/đánh dấu cũ (`STALE`) dữ liệu cục bộ khi đổi bản đồ, đổi khu hoặc mất kết nối, và phát cảnh báo cho boss đang theo dõi khi xuất hiện, sắp kết thúc hoặc bị tiêu diệt.
- `boss-ui.mjs`: `BossPanel` điều khiển tab **Săn Boss** (thanh thống kê tổng quan, bộ lọc, danh sách boss có thanh HP và countdown, bảng chi tiết, chọn khu, dịch chuyển thủ công và theo dõi boss).
- `game-control.mjs` & `worker.mjs`: Thao tác `bossNavigate` chỉ dùng `travel` để dịch chuyển tới map/khu đã chọn và chờ game xác nhận đích. Không đọc tọa độ, không chọn mục tiêu, không tự đi bộ hay bật/tắt đánh. Đã bỏ tự săn và lệnh `bossStop` riêng của mục boss.
- `wiki-data.mjs`: Mở rộng `readWorld` để đọc thêm danh sách `bosses` từ `world.json` (nếu có) làm danh mục tham chiếu tĩnh (không dùng để kết luận boss đang sống).
- `control.html`, `interface.mjs`, `control.mjs`, `control.css`: Tích hợp tab **Săn Boss** vào bảng điều khiển hiện tại mà không làm thay đổi kiến trúc các tab cũ.
- `tests/boss.test.mjs`: Bộ kiểm thử đơn vị và tích hợp logic đồng bộ (`node --test`).

## 2. Đường dữ liệu đã triển khai

- `boss-reference.mjs`: 10 khai báo phương thức đọc/quy tắc, các trường cần thiết và enum `EventBossState`, đối chiếu metadata build công khai `a026b4ffbf72`.
- `unity-reference.mjs`, `unity-updater.mjs`: biên dịch capability boss riêng. Nếu boss thay cấu trúc, báo lỗi riêng; không chặn đăng nhập, nhiệm vụ, hành trang và các tính năng nền. ID tham chiếu đã đổi để không lấy nhầm cache binding cũ. Giữ nguyên `fetch.bind(globalThis)`.
- `native-game.mjs`, lệnh chỉ đọc `bosses`: `GameSession.EventBossRows`, `EventsWindow.BossKhus`, `GameSession.get_OnlineBossDps`, `GameSession.SuppressRankOf` và `Bosses.RealmBound/OverRealm/ThienDaoFactor`. Trường được đọc từ metadata runtime, không đoán offset đối tượng. Bảng Top là mảng struct `BossDpsRow`, layout được kiểm tra trước khi đọc.
- `boss-data.mjs`: đổi enum thành trạng thái, giây Unix thành mili giây, mask khu thành bản ghi riêng từng khu; ghép DPS bằng map + khu + Type + MonsterId. Không sao chép HP/DPS sang khu khác. Ưu tiên map hiện tại của BossInfo khi có Live.
- `game-control.mjs`: thêm lệnh đọc boss vào `readBatch` realtime kể cả khi không hiển thị minimap. Không thay đổi message contract của các thao tác game khác.
- `boss-sync.mjs`, `boss-ui.mjs`: nguồn/lỗi hiển thị theo payload thật, gộp boss minimap với dòng sự kiện cùng bản sao, vô hiệu dữ liệu cũ khi lỗi hoặc mất kết nối, giữ lựa chọn khu khi cập nhật; hiển thị cả thời điểm lượt tiếp theo.
- Danh mục wiki giữ `boss.type` làm ID, không dùng tên làm ID khi đã có mã loại.

## 3. Phạm vi và giới hạn dữ liệu

- Khu Coming chưa có Live/King: hiển thị **Chưa công bố khu**, không suy từ khu hiện tại hoặc từ `BossZonesMsg` (vùng chiêu đánh).
- Bảng đam: tối đa **top 3 + sát thương bản thân** theo dữ liệu client; không phải danh sách mọi người tham gia. Chỉ ghép cho đúng boss và khu hiện tại mà view đang phản ánh.
- Boss nhiều khu: chỉ hiển thị HP khi có nguồn xác định cho bản sao đó. Không nhân bản HP của BossInfo sang tất cả khu.
- Áp chế cho boss đang thấy: lấy cấp hiệu lực từ `SuppressRankOf`, rồi gọi quy tắc game. Boss ở xa dùng cấp công bố và ghi rõ cơ sở đó trên nhãn. Không có đủ dữ liệu thì hiển thị chưa có dữ liệu cho boss này.
- Coming hết đếm ngược chưa được tự coi là đã sống: phải chờ dữ liệu game xác nhận.
- Bốn build cũ vẫn có bộ kết nối nền hợp lệ; capability boss hiện báo không tương thích khi thiếu trường đã thay đổi. Không ép dùng offset build mới trên build cũ.

## 4. Luồng dịch chuyển thủ công

Chọn boss → chọn khu đã công bố → bấm **Dịch chuyển tới map/khu** → kiểm tra khu còn chỗ, phí theo game → chờ xác nhận đúng map/khu. Khi đã ở đích thì không gửi lại lệnh dịch chuyển. Mất kết nối hoặc boss không còn trạng thái đang/sắp xuất hiện thì khóa thao tác. Cập nhật realtime chỉ hiển thị dữ liệu, không phát lệnh game.

## 5. Kiểm tra

- `node tests/boss.test.mjs`: 12 kiểm thử model/tracker.
- `node tests/boss-travel.test.mjs`: 8 kiểm thử dịch chuyển/thủ công/realtime contract.
- `node tests/boss-data.test.mjs`: 6 kiểm thử adapter, định danh, mask, stale/reconnect và cảnh giới.
- `node tests/boss-native.test.mjs`: 5 kiểm thử nhánh bộ đọc native thực với ranh giới bộ nhớ/hàm game được giả lập.
- Tổng: 31/31 đạt. Kiểm tra cú pháp các module và bộ tương thích 5 build đạt.
- Chạy hàm WebAssembly thực của game trong module cô lập: BossKhus, ThienDaoFactor và SuppressRankOf đạt các trường hợp mask 64-bit, cấp mặc định, giới hạn hệ số và cấp đặc biệt theo phòng.
- Đã đăng nhập tài khoản thử do người dùng cấp trong trình duyệt kiểm thử riêng, mở Boss Thế Giới và quan sát chuyển từ lịch sắp ra sang đã bị hạ/lượt tiếp theo. Không dịch chuyển, đánh hay tiêu vật phẩm.
- **Chưa xác minh end-to-end bộ đọc native mới trong phiên game thật.** Trình duyệt kiểm thử hiện có hỗ trợ thao tác giao diện canvas nhưng không cung cấp môi trường nạp/debug Chrome Extension để gọi bridge mới. Việc đăng nhập và xem bảng game không được tính là kiểm thử thành công native bridge. Cần đối chiếu payload extension với một boss thật trước khi kết luận hoàn thiện toàn bộ.

## 6. Dòng chưa công bố không có Def

GameSession.EventBossRows có nhánh chủ động tạo EventBossRow với Source/State = King/Untold, Def để null và Start/End = Int64.MaxValue. EventsWindow.BossName cũng xử lý Def null. Bộ đọc hiện giữ placeholder với nhãn do BossName trả về, không tạo cấp/khu/HP hoặc thời gian giả và không cho dịch chuyển khi chưa có đích. Int64.MaxValue không được đổi thành ngày.

Từng dòng được xử lý độc lập. Một dòng hỏng làm payload complete=false và có cảnh báo nhưng không làm mất các dòng hợp lệ/DPS. Tracker giữ bản ghi cũ ở trạng thái không rõ/dữ liệu cũ thay vì xóa nhầm khi đọc thiếu; chỉ xóa bản ghi vắng mặt sau lần đọc đầy đủ. ID tham chiếu đã đổi sang v2 để không lấy binding cache thiếu BossName.
