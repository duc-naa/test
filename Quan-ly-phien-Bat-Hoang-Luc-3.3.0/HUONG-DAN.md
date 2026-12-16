# Quản lý phiên 3.4.0

Bảng điều khiển đọc trạng thái và gọi các hàm có sẵn trong Unity. Các chức năng vị trí, chỉ số, nhiệm vụ, NPC, tìm đường, đổi khu và dịch chuyển đều hoạt động qua dữ liệu. Bản này không chứa Tesseract hoặc bộ OCR.

Vị trí gồm bản đồ, khu và tọa độ hiện tại. Chỉ số gồm cảnh giới, tu vi, linh thạch, sinh lực, linh lực và các dòng chỉ số chiến đấu do game tự tính. Nhiệm vụ dùng trạng thái và điều kiện của client, kể cả mục tiêu lựa chọn hoặc điều kiện không thể suy ra bằng cách cộng số đếm.

Danh sách NPC lấy từ phiên đang chơi. Quét nhiệm vụ cho biết nhiệm vụ có thể nhận, đang làm, đã xong và lý do chưa nhận được. Đến gặp NPC dùng bộ tìm đường của game. Nhận và trả nhiệm vụ chờ trạng thái xác nhận trước khi báo thành công.

Trả nhiệm vụ ở bản đồ khác ưu tiên phép dịch chuyển miễn phí về trả nhiệm vụ của game. Khi game không cho dùng phép này, tiện ích kiểm tra phí truyền tống thường với giới hạn linh thạch đã đặt, rồi mới gửi lệnh. Đến bản đồ đích, nhân vật đi đến NPC và trả nhiệm vụ.

Bản 3.4.0 được cập nhật ngay trong thư mục 3.3.0 hiện có. Mở chrome://extensions, tìm Quản lý phiên và bấm nút Tải lại (mũi tên vòng tròn), rồi mở lại bảng điều khiển. Nếu chưa cài, bật chế độ dành cho nhà phát triển, chọn Tải tiện ích đã giải nén và chọn thư mục này. Có thể thêm tab game đang mở vào danh sách quản lý. Bộ kết nối Unity không yêu cầu đăng nhập lại để đọc trạng thái.

Kích thước khung game không quyết định khả năng đọc và điều khiển sau khi vào nhân vật. Tab cần tiếp tục chạy và kết nối máy chủ. Lần kết nối đầu tiên cần thêm thời gian để tìm đối tượng game trong Unity. Chrome có thể hiện thông báo gỡ lỗi trong lúc thực hiện lệnh, rồi tiện ích ngắt kết nối gỡ lỗi khi lệnh kết thúc.

Đăng nhập vẫn điền bàn phím và xác nhận đúng ô bằng điểm ảnh. Tiện ích đặt riêng khung logic 1280 × 800 cho tab trong bước này, rồi khôi phục lại sau khi vào nhân vật. Bước này không dùng OCR.

Bộ kết nối hỗ trợ build 87e24c388994 và cbea82dac07c bằng bảng hàm riêng cho từng build. Nếu build thay đổi, tiện ích dừng và báo cần cập nhật bộ kết nối. Bản phát hành không chứa tài khoản, mật khẩu hoặc bản ghi của phiên thử.

Đã kiểm tra các đường điều khiển ở khung 360 × 240, có chặn yêu cầu chụp ảnh và thao tác chuột trong bài thử. Hai nhân vật khách đã được dùng để thử nhận nhiệm vụ, đến NPC, tìm đường sang bản đồ khác, truyền tống đến khu đã chọn và dịch chuyển miễn phí về trả nhiệm vụ từ bản đồ khác.

## Điều khiển đánh

Chọn phiên rồi xem mục Điều khiển đánh ở đầu bảng. Dùng Bật đánh hoặc Tắt đánh để đặt trạng thái cụ thể. Chọn chế độ rồi bấm Áp dụng chế độ; tên và khả năng sử dụng lấy từ game. Đổi chế độ giữ nguyên trạng thái bật/tắt. Game phải xác nhận lại trước khi báo thành công.

Trạng thái đọc từ Unity, gồm bật/tắt, hoạt động của bộ tự đánh, mục tiêu, tránh nguy hiểm, hoàn tất mục tiêu đơn, chết hoặc đổi bản đồ. Tự cập nhật cho phiên đang xem khoảng 6 giây khi hiện chi tiết; có nút Đọc trạng thái để cập nhật ngay. Bộ tự đánh hoạt động không bảo đảm mỗi thời điểm đều phát sinh đòn trúng; khoảng cách, hồi chiêu và đường đi do game xử lý. Mất kết nối hoặc dữ liệu quá 20 giây sẽ báo chưa xác nhận/dữ liệu cũ.

Kiểm tra bản cập nhật: cú pháp toàn bộ module, đối chiếu chữ ký hàm với metadata hai build, kiểm thử mô phỏng bộ nhớ Unity và luồng giao diện (bật/tắt, đổi chế độ khi bật/tắt, cô lập phiên, lỗi kết nối và xác nhận thất bại). Chưa kiểm thử các nút mới trên phiên game đang chạy thực tế.

## Mini map 3.4.0

Cập nhật ngay trong thư mục extension 3.3.0 đang có; giữ nguyên tên và danh sách phiên. Mở chrome://extensions, bấm Tải lại ở Quản lý phiên, đóng bảng điều khiển cũ rồi mở lại. Không cần cài tiện ích khác.

Mini map là sơ đồ địa hình theo lưới đi được của game, không chụp hình game. Nền sáng là ô có thể đứng, nền tối là ô bị chặn. Một ô đi được vẫn có thể không có đường đi từ chỗ nhân vật; nút Đi đến dùng bộ tìm đường thật và báo nếu game từ chối. Vật cản có thể thay đổi giữa các lần đọc.

Dấu chấm: xanh dương là nhân vật, đỏ là quái, tím là người chơi khác, vàng là NPC, xanh ngọc là vật phẩm rơi, xanh lá là tài nguyên, cam là lối ra, trắng là điểm tương tác. Các lớp gồm quái còn sống, người chơi game đang gửi về, NPC, vật phẩm, thảo dược, khoáng sản, cửa ra, trận dịch chuyển và đền nếu đọc được. Mỗi lớp có công tắc; lớp gặp lỗi sẽ có thông báo riêng. Không bảo đảm hiện đối tượng chưa được game cung cấp cho phiên hiện tại.

Bấm dấu chấm hoặc tên trong danh sách để xem tọa độ, tên, cấp/HP khi có. Dấu chấm chồng nhau có các nút chọn riêng. Kéo để xem quanh, dùng +/− để phóng to, Toàn bản đồ để thu về, Về nhân vật để đặt nhân vật vào giữa. Có thể dùng phím mũi tên trên bản đồ hoặc nhập Ô X/Y. Tọa độ Ô X/Y là số ô; tọa độ nhân vật và mục tiêu là tọa độ game.

Bấm một ô rồi bấm Đi đến vị trí. Ô bị chặn không cho đi; với mục tiêu nằm ở ô bị chặn, nút sẽ chọn một ô trống gần đó. Mặc định tắt tự đánh khi đi theo lệnh này; có thể bỏ chọn trước khi đi. Nếu không tìm được đường, khôi phục trạng thái tự đánh trước lệnh. Thông báo nhận đường đi không có nghĩa đã tới nơi. Bấm Dừng đi và tắt đánh để dừng chủ động. Đi vào lối ra có thể chuyển bản đồ.

Quái: dùng Chọn quái làm mục tiêu, sau đó Bật đánh nếu cần. NPC: bấm Tương tác NPC để đi tới; khi đã tới gần, bấm lần nữa để mở hội thoại trong game. Người chơi khác hỗ trợ xem thông tin, không có nút tấn công người chơi. Các vật phẩm, tài nguyên, đền và trận dịch chuyển hỗ trợ định vị/đi tới; chưa thêm thao tác thu nhặt, khai thác hay kích hoạt từ mini map.

Tự cập nhật khoảng 6 giây cho phiên đang xem; có thể tắt hoặc bấm Cập nhật bản đồ. Dữ liệu quá 20 giây hoặc lỗi sẽ khóa nút di chuyển/tương tác đến khi đọc mới thành công. Khi đổi map/khu hay vật cản, cần chọn lại vị trí. Khi ẩn chi tiết, mini map ngừng đọc và được ẩn cùng bảng điều khiển.

Kiểm tra: đối chiếu chữ ký hàm cho hai build hỗ trợ; kiểm thử mô phỏng bộ nhớ Unity và luồng giao diện với lưới địa hình, thực thể, tọa độ theo các mức phóng, ô bị chặn, không tìm được đường, bản đồ/khu cũ, đổi phiên, mất kết nối, NPC, chọn quái, dừng và hồi quy bật/tắt đánh. Trình duyệt headless bị môi trường chạy chặn khởi động, nên chưa xác minh hình ảnh bằng Chrome hoặc thử điều khiển trong phiên game thực tế.
