# Quản lý phiên 3.10.1

## Tương thích bộ chứa quái mới

Bản này xử lý thay đổi đã kiểm chứng ở build a026b4ffbf72: tọa độ quái chuyển từ trường X/Y sang getter, và danh sách quái dùng MonsterMap kế thừa Dictionary. Bộ cập nhật tự nhận diện trường/getter theo metadata từng build, kiểm tra chữ ký hàm trước khi dùng; không đọc đoán vị trí bộ nhớ và không bỏ kiểm tra tương thích. Các build cũ vẫn dùng nhánh trường X/Y đã xác minh. Bộ duyệt danh sách quái đọc đúng các trường Dictionary kế thừa, không lấy nhầm phần chỉ mục không gian làm danh sách quái.

Đã kiểm tra metadata của năm build, nhánh đọc bằng dữ liệu mô phỏng và hồi quy các chức năng hiện có; chưa xác minh trên phiên game thật trong lượt sửa này. Sau khi tải lại tiện ích, đóng/mở lại bảng điều khiển. Đây là bản sửa nền đọc dữ liệu, chưa bổ sung giao diện săn boss.

## Đồng bộ trực tiếp theo sự kiện

Khi mở bảng điều khiển, tiện ích tự theo dõi tất cả phiên trong danh sách. Thay đổi từ kết nối game, thao tác ở tab game và lệnh vừa thực hiện trong tiện ích sẽ kích hoạt đọc dữ liệu rồi đẩy sang bảng điều khiển. Không còn vòng đọc game 6 giây hoặc mini map 1,5 giây trong bảng điều khiển. Các sự kiện dồn dập được gom với khoảng cách tối thiểu khoảng 250 ms giữa các lần đọc của mỗi tài khoản; đây không phải cam kết độ trễ vì còn phụ thuộc game, máy và lệnh đang xử lý.

- Nhân vật, vị trí, chế độ đánh, chỉ số, ba lô, vũ khí và nhật ký tự cập nhật. Khi chọn NPC, tiện ích tự đọc các nhiệm vụ của NPC; chọn nhiệm vụ sẽ tự đọc chi tiết. Trạng thái hoàn thành mới sẽ cập nhật nút trả nhiệm vụ.
- Chọn bản đồ đích sẽ tự đọc khu và phí; khu hiện tại được tự đọc khi vào/chuyển bản đồ. Số người/khu tiếp tục cập nhật khi máy chủ gửi dữ liệu khu. Không tự dựng số người và không gửi yêu cầu hỏi khu liên tục khi máy chủ không phát thay đổi.
- Đọc nền không bật trạng thái bận của thao tác. Các lệnh và lần đọc trên cùng tab được xếp hàng để không tranh kết nối với nhau. Đọc nền chỉ đọc dữ liệu, không tự nhận/trả nhiệm vụ, dùng đồ hay dịch chuyển nhân vật.
- Các tài khoản tiếp tục được theo dõi khi đang xem tài khoản khác hoặc ẩn chi tiết. Tắt **Tự cập nhật** trong mini map chỉ tạm dừng phần bản đồ; các nhóm thông tin khác vẫn được theo dõi. Các nút đọc thủ công được giữ để kiểm tra lại khi cần.
- Nếu mất kết nối giữa bảng điều khiển và tiện ích, bảng tự nối lại. Nếu Chrome ngắt kết nối tab game, tab bị tạm dừng hoặc DevTools chiếm kết nối, tiện ích hiển thị lỗi. Có thể dùng **Kết nối lại dữ liệu** sau khi xử lý nguyên nhân; không cần bấm cập nhật từng bảng.
- Đóng tất cả bảng điều khiển sẽ dọn bộ nghe và kết nối theo dõi trực tiếp. Tab game và vòng đổi vũ khí đã chạy trong tab vẫn giữ cơ chế riêng. Đồng bộ này cần bảng điều khiển còn mở; không bảo đảm cập nhật được khi tab game bị Chrome đóng băng hoặc mất mạng.

Sau khi tải lại tiện ích, đóng bảng điều khiển cũ và mở lại. Nếu Chrome xóa danh sách phiên sau khi tải lại tiện ích, thêm lại các tab game đang mở từ popup; không cần đăng nhập lại chỉ vì đổi phiên bản tiện ích. Thư mục cài đặt vẫn là thư mục con chứa manifest.

Đã kiểm tra luồng sự kiện, ba phiên, khôi phục kết nối, tình huống tải lại game, ghép dữ liệu và trạng thái nút bằng các bộ dữ liệu kiểm thử; các kiểm tra hồi quy chức năng cũ đã qua. Chưa kiểm thử tích hợp trong Chrome/game thật ở lượt này vì Chrome kiểm thử riêng không khởi chạy được trong môi trường thực hiện.

## Danh sách chế độ đánh theo game

Mục **Tổng quan → Điều khiển đánh** đọc toàn bộ lựa chọn và mã tương ứng từ metadata của build đang chạy. Không còn giới hạn bốn mã cũ. Build hiện tại có sáu lựa chọn, bao gồm `PhapBao` và `Saver`; tên hiển thị lấy từ game theo ngôn ngữ hiện tại.

Chọn một mục rồi bấm **Áp dụng lựa chọn**. Tiện ích gọi thao tác AutoQuick.Apply của game và đọc lại trạng thái AutoQuick.Lit, không ép mọi lựa chọn thành bốn chế độ loại trừ nhau. Những tùy chọn có thể bật/tắt sẽ thay đổi theo quy tắc game. Dòng **Đang bật** và nhãn trong danh sách hiển thị những mục đang hoạt động; mục không khả dụng bị vô hiệu hóa. Lựa chọn của từng phiên được giữ theo tên định danh để tránh nhầm khi một build thay đổi mã số.

Đã đối chiếu metadata của các bản có bốn, năm và sáu lựa chọn, kiểm tra nhánh đọc/áp dụng và hàm hiển thị bằng dữ liệu kiểm thử. Chưa bấm đổi chế độ trên tài khoản game thật trong lượt sửa này. Tải lại tiện ích rồi đóng/mở lại bảng điều khiển để dùng bản mới.

## Thư mục sử dụng và cập nhật build tự động

Toàn bộ tiện ích nằm trong thư mục con `Quan-ly-phien-Bat-Hoang-Luc-3.3.0/Quan-ly-phien-Bat-Hoang-Luc-3.3.0`. Chọn thư mục con có `manifest.json` khi dùng **Tải tiện ích đã giải nén** ở `chrome://extensions`. Nếu Chrome đang dùng đường dẫn ngoài, cần chọn lại đường dẫn bên trong; chỉ tải lại bản ở thư mục ngoài sẽ không còn hoạt động. Giữ các tab game đang mở; không cần đăng nhập lại chỉ để đổi thư mục tiện ích.

Bản này khôi phục cách gọi `fetch` đúng trong service worker để sửa lỗi `Illegal invocation`. Bộ cập nhật vẫn tự nhận build từ tab game, tải metadata công khai, kiểm tra cấu trúc rồi lưu kết nối hợp lệ. Không khóa build `7e7a1f28b75d` và không cần nhập build thủ công. Khi tải lại tiện ích, đóng bảng điều khiển cũ và mở lại để dùng module mới.

Đã ghép các tệp ở ngoài với các phần đang có bên trong, bao gồm ba lô, dùng vật phẩm, cài đặt game, hồi sinh, cập nhật nhân vật và điều khiển sơ đồ thế giới. Giữ mô tả nhiệm vụ, đổi vũ khí luân phiên và dịch chuyển lấy phí mặc định của game; không đưa lại ô nhập trần linh thạch cũ.

## Vũ khí và đổi luân phiên

Trong **Tổng quan → Vũ khí và đổi luân phiên**, bấm **Đọc vũ khí**, chọn ít nhất hai món theo thứ tự mong muốn, nhập **Khoảng đổi (giây)** rồi bấm **Bắt đầu lặp**. Dùng **Chi tiết** để xem chỉ số từng món và **Dừng đổi** để ngừng vòng lặp. Mỗi tài khoản giữ lựa chọn và vòng đổi riêng.

Vòng lặp chạy trong tab game và dùng thao tác trang bị của game. Thời gian đổi được tính sau khi game xác nhận trang bị; không gửi lại liên tục khi chưa nhận xác nhận. Khi đang chuyển bản đồ thì tạm chờ, khi chết/đổi nhân vật hoặc không còn nhận diện được món đã chọn thì dừng. Tab game phải tiếp tục chạy; đóng hoặc tải lại tab game sẽ mất vòng lặp. Mở lại bảng điều khiển và đọc vũ khí để lấy trạng thái đang chạy.

Phần này được khôi phục từ bản extension có sẵn trong thư mục con. Đã kiểm tra giao diện trong Chrome riêng, kết nối MV3 và vòng lặp với dữ liệu kiểm thử; chưa thử đổi vũ khí trên tài khoản game thật trong lượt sửa này.

## Phí dịch chuyển tự động

Không cần nhập linh thạch hoặc đặt trần phí. Khi bấm dịch chuyển sang bản đồ khác, tiện ích đọc mức phí và điều kiện do game cung cấp rồi gọi thao tác dịch chuyển có sẵn của game. Game tự tính/trừ phí; mức game báo được ghi trong thông báo sau khi xác nhận đến nơi. Nếu không đủ tiền, khu đầy, sai điều kiện hoặc mức phí không đọc được hợp lệ thì không tiếp tục gửi dịch chuyển.

Cơ chế này cũng áp dụng cho dịch chuyển thông thường khi đến NPC hoặc trả nhiệm vụ. Trả nhiệm vụ vẫn ưu tiên phép dịch chuyển miễn phí sẵn có; chỉ dùng dịch chuyển thường nếu đường miễn phí không khả dụng. Đổi khu cùng bản đồ giữ luồng riêng, không ép dùng phí truyền tống giữa bản đồ. Không thêm bước nhập tiền hoặc xác nhận trần phí cũ.

## Xem thông tin nhiệm vụ

- **Nhiệm vụ NPC:** chọn NPC, bấm Quét nhiệm vụ, rồi bấm **Thông tin** ở nhiệm vụ muốn đọc. Có thể xem cả nhiệm vụ chưa đủ điều kiện; nút này không gửi lệnh nhận nhiệm vụ. Khi xem một nhiệm vụ đang khóa, lựa chọn nhận trước đó được bỏ để tránh nhận nhầm nhiệm vụ khác.
- **Nhật ký:** bấm Đọc nhật ký, chọn nhiệm vụ và mở **Mô tả và thông tin nhiệm vụ**. Mô tả và mục tiêu theo lần đọc gần nhất hiện ngay; dùng Đọc tiến độ để lấy số liệu mới.
- Nội dung gồm mô tả, mục tiêu/tiến độ đã đọc, NPC giao/trả và điều kiện nếu có. Phần thưởng và cảnh giới chỉ hiện khi có dữ liệu Bách khoa, kèm nhãn nguồn rõ ràng.
- Ưu tiên mô tả đọc trực tiếp từ game; nếu chưa có thì dùng Bách khoa. Nếu cả hai nguồn không có, giao diện báo thiếu mô tả, không tự đặt nội dung. Dữ liệu nhiệm vụ được ghép theo ID; chỉ dùng tên/loại khi dữ liệu không có ID và kết quả ghép là duy nhất.

Bản 3.9.1 chỉ bổ sung dữ liệu và giao diện xem nhiệm vụ, không thêm lệnh game hoặc thay luồng nhận, tìm đường, trả nhiệm vụ. Đã kiểm thử giao diện và đối chiếu thông điệp trong Chrome riêng; chưa xác nhận trên phiên game thật trong lượt cập nhật này.

## Giao diện mới

Tải lại tiện ích ở `chrome://extensions`, đóng popup và các trang đăng nhập/bảng điều khiển cũ rồi mở lại. Thư mục extension giữ nguyên đường dẫn hiện tại. Luồng xử lý game, đăng nhập và lưu phiên giữ nguyên; phần đọc nhiệm vụ được bổ sung mô tả tùy chọn.

- **Popup:** thao tác nhanh đăng nhập, theo dõi tab, mở bảng điều khiển; từng thẻ giữ đủ mở tab, âm thanh, đổi tên lưu/hủy và bỏ theo dõi.
- **Đăng nhập:** ba hàng tài khoản, chỉ điền những hàng cần dùng; có nút Hiện/Ẩn mật khẩu tại chỗ. Mật khẩu vẫn không được lưu và được xóa sau khi gửi như trước. Danh sách phiên nằm cạnh form trên màn hình rộng, phía dưới trên cửa sổ hẹp.
- **Tổng quan:** bật/tắt/chế độ đánh, vị trí, khu hiện tại, nhân vật và các chỉ số mở rộng.
- **Mini map:** toàn bộ bộ lọc lớp, zoom, kéo/bấm/phím mũi tên, tọa độ, mục tiêu, tương tác và dừng; hướng dẫn và danh sách điểm nằm trong phần có thể mở rộng.
- **Dịch chuyển:** sơ đồ thế giới, tìm bản đồ, số người/trạng thái từng khu, chọn khu; phí lấy tự động theo game.
- **Nhiệm vụ:** NPC, quét/nhận nhiệm vụ, nhật ký, tiến độ, tìm đường và trả nhiệm vụ.

Chọn mục ở sidebar hoặc dùng phím mũi tên/Home/End khi focus vào điều hướng. Đổi mục chỉ đổi phần hiển thị, không tắt tự đánh hoặc đặt lại lựa chọn của phiên. Nút Ẩn chi tiết giữ hành vi trước đó. Bảng điều khiển giữ màu xanh và chế độ sáng/tối theo hệ thống; popup giữ tông sáng.

Phí dịch chuyển do game quyết định, không còn ô nhập tiền hoặc hộp xác nhận trần phí. Bấm thao tác là yêu cầu dùng dịch chuyển theo giá game hiện tại; game vẫn kiểm tra số dư và các điều kiện của nhân vật.

Các lựa chọn vốn nằm trong state trang vẫn giữ cách lưu cũ; không được coi là cấu hình lưu vĩnh viễn sau khi reload trang. Bản redesign đã kiểm tra giao diện, thông điệp trước/sau và extension MV3 thật với tab thử riêng; chưa kiểm chứng thao tác trên phiên game thật trong lượt cập nhật này.

Bảng điều khiển đọc trạng thái và gọi các hàm có sẵn trong Unity. Các chức năng vị trí, chỉ số, nhiệm vụ, NPC, tìm đường, đổi khu và dịch chuyển đều hoạt động qua dữ liệu. Bản này không chứa Tesseract hoặc bộ OCR.

Vị trí gồm bản đồ, khu và tọa độ hiện tại. Chỉ số gồm cảnh giới, tu vi, linh thạch, sinh lực, linh lực và các dòng chỉ số chiến đấu do game tự tính. Nhiệm vụ dùng trạng thái và điều kiện của client, kể cả mục tiêu lựa chọn hoặc điều kiện không thể suy ra bằng cách cộng số đếm.

Danh sách NPC lấy từ phiên đang chơi. Quét nhiệm vụ cho biết nhiệm vụ có thể nhận, đang làm, đã xong và lý do chưa nhận được. Đến gặp NPC dùng bộ tìm đường của game. Nhận và trả nhiệm vụ chờ trạng thái xác nhận trước khi báo thành công.

Trả nhiệm vụ ở bản đồ khác ưu tiên phép dịch chuyển miễn phí về trả nhiệm vụ của game. Khi game không cho dùng phép này, tiện ích đọc phí truyền tống thường do game báo, rồi dùng mức game yêu cầu. Đến bản đồ đích, nhân vật đi đến NPC và trả nhiệm vụ.

Bản 3.6.0 được cập nhật ngay trong thư mục 3.3.0 hiện có. Mở chrome://extensions, tìm Quản lý phiên và bấm nút Tải lại (mũi tên vòng tròn), rồi mở lại bảng điều khiển. Nếu chưa cài, bật chế độ dành cho nhà phát triển, chọn Tải tiện ích đã giải nén và chọn thư mục này. Có thể thêm tab game đang mở vào danh sách quản lý. Bộ kết nối Unity không yêu cầu đăng nhập lại để đọc trạng thái.

Kích thước khung game không quyết định khả năng đọc và điều khiển sau khi vào nhân vật. Tab cần tiếp tục chạy và kết nối máy chủ. Lần kết nối đầu tiên cần thêm thời gian để tìm đối tượng game trong Unity. Chrome có thể hiện thông báo gỡ lỗi trong lúc thực hiện lệnh, rồi tiện ích ngắt kết nối gỡ lỗi khi lệnh kết thúc.

Đăng nhập chọn ô bằng bộ điều khiển TextMeshPro của game, gửi bàn phím và xác nhận trực tiếp nội dung ô nhập trước khi gọi hàm đăng nhập. Chọn nhân vật dùng hàm của màn chọn nhân vật. Không dùng OCR, chụp ảnh, tọa độ chuột hoặc thay đổi kích thước tab.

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

## Cập nhật build ngày 16/12/2026 — 3.4.1

Đã thêm build 732e034a2fb7 bằng metadata công khai tương ứng, đối chiếu duy nhất 67 hàm đang được sử dụng và số phương thức của từng mô-đun. Giữ hỗ trợ cbea82dac07c và 87e24c388994. Thông báo khi gặp build chưa hỗ trợ giờ kèm mã build để dễ cập nhật. Trường hợp không đọc được mã build có thông báo riêng.

Bản cập nhật nằm ngay trong thư mục extension đang có. Vào chrome://extensions → Quản lý phiên → Tải lại, rồi đóng bảng điều khiển cũ và mở lại. Nếu game đang chạy bằng build vừa cập nhật thì không cần đăng nhập lại.

## Tự cập nhật và mini map 3.5.0

Cập nhật trực tiếp vào thư mục extension hiện tại. Tải lại Quản lý phiên tại chrome://extensions rồi đóng/mở lại bảng điều khiển. Các tài khoản và tùy chọn đã lưu được giữ nguyên.

Khi gặp mã build mới, tiện ích tự tải phần metadata công khai từ Web.data của đúng build trên bathoangluc.online. Chỉ cần tải phần dữ liệu liên quan khi máy chủ hỗ trợ Range; không tải/chạy mã JavaScript bên ngoài. Bộ cập nhật kiểm tra phiên bản, các bảng, số phương thức, chữ ký 68 hàm đang dùng, tính duy nhất và 66 trường bắt buộc trước khi sử dụng. Kết quả chỉ chứa số token và số lượng phương thức, được lưu trong bộ nhớ cục bộ để dùng lại. Các phiên trong cùng hồ sơ Chrome chia sẻ một lần cập nhật. Trạng thái hiển thị phía trên bảng điều khiển.

Phần lớn lần đổi build chỉ dịch vị trí hàm sẽ tự xử lý. Nếu game đổi định dạng metadata, đổi/xóa hàm hoặc trường cần dùng thì tiện ích dừng lệnh và báo lý do; khi đó vẫn cần sửa extension. Mất mạng sẽ báo lỗi và thử lại sau khoảng một phút. Không có cơ chế tự tải/chạy một extension mới.

Mini map làm mới dữ liệu vị trí khoảng 1,5 giây khi đang xem, nội suy chuyển động giữa các bản cập nhật. Không đặt lại kích thước canvas mỗi lần cập nhật, không dựng lại toàn bảng điều khiển và không đặt lại mức phóng/vùng nhìn khi vật cản thay đổi. Địa hình được giữ trong bộ nhớ và chỉ gửi lại khi cần. Khi đứng yên, vòng vẽ chuyển động dừng để tiết kiệm tài nguyên. Khi tab điều khiển bị ẩn, các lần đọc bản đồ được tạm dừng.

Đã mở rộng đọc thực thể để hỗ trợ danh sách, mảng, dictionary và bộ chứa giá trị của dictionary thay vì mặc định mọi kết quả là List. Quái thường và boss có lớp hiển thị riêng. Dùng công tắc Tên, cấp và HP quái/boss để hiện tên, cấp, thanh máu cùng số HP hiện tại/tối đa ngay trên bản đồ. Boss được ưu tiên nhãn; khi đông, các nhãn quái được giảm hoặc dời để tránh đè lên nhau. Phóng to hoặc chọn một quái để xem thông tin đầy đủ; danh sách bên dưới cũng hiện tên, cấp và HP.

Kiểm tra: bộ cập nhật tự ánh xạ đúng cả ba build đã có so với bảng đã xác minh; đã thử tải metadata trực tiếp từ máy chủ công khai và tạo bảng 68 hàm. Kiểm thử trường hợp tải từng phần/toàn tệp, nhiều phiên cập nhật đồng thời, lưu/đọc bộ nhớ đệm, dữ liệu hỏng, phiên bản metadata lạ, hạn chế thử lại và không gửi trùng thao tác. Kiểm thử mô phỏng quái trong List/mảng/dictionary/value view, phân loại boss, canvas không bị đổi kích thước khi làm mới, nội suy vị trí và nhãn tên/cấp/HP. Chưa xác minh trực tiếp giao diện và điều khiển trên phiên game đang chạy.

## Đăng nhập bằng dữ liệu Unity — 3.6.0

Luồng đăng nhập đã thay hoàn toàn phần nhận diện ảnh. Tiện ích chờ phiên Unity và màn đăng nhập sẵn sàng, chọn ô bằng FieldFocus của game, xóa nội dung bằng API TextMeshPro, gửi bàn phím rồi so sánh trực tiếp giá trị m_Text. Chỉ khi cả tài khoản lẫn mật khẩu khớp mới gọi LoginScreen.Submit một lần.

Sau khi GameState xác nhận màn chọn nhân vật và màn hình đã hiển thị xong, gọi CharacterScreen.Enter. Chỉ báo đã vào game sau khi Phase chuyển sang trạng thái thế giới. Nếu không có nhân vật thì để người dùng chọn/tạo trong tab; tiện ích không tự tạo hoặc xóa nhân vật. Nếu tab đã có phiên trước khi bắt đầu thì dừng để tránh dùng nhầm tài khoản.

Không còn chụp/so ảnh để xác nhận ô, gõ chuỗi dò thử, bấm nút theo tọa độ hay ép viewport 1280 × 800. Việc tải game, kết nối máy chủ và khởi tạo bộ kết nối lần đầu vẫn cần thời gian. Khi đang đăng nhập/chọn nhân vật/vào game, các lệnh điều khiển của phiên được chặn để tránh tranh kết nối debugger.

Mật khẩu chỉ được dùng trong lúc nhập và xác minh, được xóa khỏi biến xử lý ở cả nhánh thành công lẫn lỗi; nội dung ô mật khẩu cũng được yêu cầu xóa khi kết thúc. Không lưu mật khẩu vào cấu hình, mã nguồn hoặc bộ nhớ đệm build. Tiện ích chấp nhận chuỗi tài khoản 3–20 ký tự không chứa khoảng trắng/ký tự điều khiển; quy định tài khoản cuối cùng vẫn do game quyết định.

Bộ tự cập nhật hiện đối chiếu 72 hàm trong 5 mô-đun, có thêm TextMeshPro và các hàm đăng nhập/chọn nhân vật, cùng các trường nhập liệu bắt buộc. Các tính năng mini map, tự đánh, NPC, nhiệm vụ và quản lý phiên vẫn được giữ.

Kiểm tra: đã đăng nhập bằng tài khoản thử trên trang chính thức. Trong bộ thử cục bộ dùng bản Unity thật và kết nối máy chủ game, đã xác nhận chọn đúng ô bằng FieldFocus, kiểm tra nội dung nhập, gọi Submit, nhận trạng thái chọn nhân vật có một nhân vật, gọi Enter và nhận Phase thế giới. Chưa chạy toàn bộ luồng tự động qua extension đã cài trong Chrome; phần điều phối và xử lý lỗi được kiểm thử mô phỏng trên cả ba build hỗ trợ. Bản phát hành không chứa thông tin tài khoản thử.
