# Start-up bản 2: thiết kế nâng cấp theo phản hồi chơi thử của Lucy

Ngày: 9/12/2026. Lucy duyệt bằng "ok sửa đi" sau khi xem từng phần trong hội thoại. Các con số đánh dấu (đề xuất) là lựa chọn của người làm, chỉnh được trong `src/sim/config`.

## Vì sao
Lucy chơi thử và thấy: việc định kỳ bắt bấm lặp lại; marketing gần như vô dụng; không biết mình bán gì, nên làm gì; không thấy thị trường theo tháng/mùa; không xem riêng được từng chi nhánh; không đóng được chi nhánh ế; giá bị giới hạn; càng mở nhiều chi nhánh càng thắng; bấm "Kết thúc tháng" 120 lần quá mệt. Lucy muốn game sát thực tế hơn.

## Đã chốt với Lucy
1. **Chạy tiếp**: nút tự kết thúc tháng liên tục (khoảng 0,6 giây/tháng), tự dừng khi có biến động hoặc sự kiện, có việc sắp quá hạn mà bỏ lỡ sẽ bị hậu quả, tiền mặt dưới mức an toàn, chi nhánh lỗ 3 tháng liền, lỡ hạn trả nợ, ván kết thúc. Có nút Dừng.
2. **Giao việc định kỳ**: thuê kế toán (tự kê khai thuế, thông báo doanh thu, đăng ký hóa đơn) và thuê quản lý vận hành (tự gia hạn giấy phép, hợp đồng thuê, sửa chữa); đổi lại trả phí hằng tháng.
3. **Sản phẩm, cả 3 hướng**:
   - B, phân khúc bình dân / trung cấp / cao cấp: chọn khi tạo ván; quyết định giá khách chấp nhận, độ nhạy giá, độ coi trọng chất lượng, khu vực phù hợp. Đổi được sau, tốn tiền.
   - A, danh mục mặt hàng theo chi nhánh: giá do người chơi tự đặt, không giới hạn trên; nhu cầu từng món theo mùa, khu vực, xu hướng; báo cáo món bán chạy, món ế, món lời, món lỗ; số món tối đa theo quy mô.
   - C, chi tiết: nhà cung cấp (giá, chất lượng, độ tin cậy giao hàng); hao hụt nguyên liệu (quán ăn) và hàng cận date (bán lẻ); tồn kho theo từng mặt hàng với quy tắc tự nhập "giữ mức tồn X".
4. **Marketing theo kênh, đo được hiệu quả**: app giao đồ ăn / sàn online (thêm khách, mất chiết khấu 25–30%), quảng cáo mạng xã hội (ngân sách tháng, hiện khách mới và chi phí mỗi khách), chương trình khách quen.
5. **Màn Thị trường**: lịch mùa vụ 3 tháng tới, món/nhóm hàng đang lên hay xuống, giá nguyên liệu, giá và chiến lược của đối thủ theo khu vực.
6. **Trang riêng từng chi nhánh**: lãi lỗ, khách, món, nhân sự, hợp đồng thuê, tiền cọc, nhà cung cấp; đóng chi nhánh tại đây.
7. **Đóng chi nhánh**: nhận lại cọc nếu đã hết hạn hợp đồng, mất 50% nếu đóng sớm; trả trợ cấp 1 tháng lương mỗi nhân viên; bán lẻ thanh lý hàng tồn được 60% giá vốn.
8. **Chặn "mở nhiều là thắng"**: mỗi chi nhánh từ thứ hai cần quản lý (lương riêng); chi phí trụ sở tăng nhanh hơn số chi nhánh; các chi nhánh cùng khu vực giành khách của nhau; vượt sức quản lý thì dịch vụ mọi chi nhánh giảm dần.
9. **Thắng** đo bằng giá trị doanh nghiệp và biên lợi nhuận 12 tháng, bỏ điều kiện số chi nhánh và tiền mặt.

## Số liệu thực tế dùng làm căn cứ (nguồn báo chí, chưa đối chiếu văn bản gốc)
- Quán ăn: nguyên liệu 30–35% doanh thu (game dùng 30–45% tùy món), mặt bằng 10–15%, nhân sự 20–25%.
- Tạp hóa: biên gộp 12–16%; cửa hàng tiện lợi cao hơn. Game dùng giá vốn 70–88% tùy nhóm hàng.
- Lương tối thiểu vùng I tăng khoảng 7%/năm (5,31 triệu năm 2026 → 5,70 triệu từ 1/1/2027, NĐ 399/2026). Game tăng lương 7% mỗi tháng 1.
- App giao đồ ăn chiết khấu 25–30%/đơn; mưa làm đơn giao tăng.
- Doanh thu tăng mạnh 2–3 tháng cuối năm âm lịch, giảm sau Tết.
- Cọc mặt bằng 1–3 tháng tiền thuê (game dùng 2 tháng); trả trước hạn có thể mất cọc.
- Chuỗi thất bại khi quản trị không theo kịp và chi phí quản lý ăn mòn lợi nhuận.

## Cách làm (quyết định của người làm)
Mở rộng mô phỏng hiện có, không viết lại. Mô hình chia khách giữ nguyên, thêm hai yếu tố: độ phù hợp của danh mục và chỉ số giá theo món. Đối thủ vẫn quyết toán gộp theo giá trung bình một khách. Lưu ván lên phiên bản 3, có chuyển đổi từ phiên bản 2. Bỏ các việc "Chọn chất lượng" và "Đổi thực đơn theo mùa", vì người chơi đã điều khiển trực tiếp ở trang chi nhánh.

## Để lại cho người làm
Danh sách món và nhóm hàng, hồ sơ mùa vụ, hệ số phân khúc, thông số nhà cung cấp, chi phí quản lý, ngưỡng thắng. Ngưỡng thắng được chỉnh bằng mô phỏng người chơi tự động.

## Bổ sung: mua bán tài sản (theo yêu cầu ngày 9/12/2026)

Lucy chọn: mua đứt mặt bằng và tài sản đầu tư; người chơi tự bán và ngân hàng tự siết nợ; giá bán lại theo thị trường, bán gấp và siết nợ được ít hơn.

- Mặt bằng: giá = tiền thuê tháng × 12 / 5%; phí mua 1%, phí bán 2%. Mua xong: tiền thuê 0, hoàn cọc, không còn việc gia hạn hợp đồng. Bán mặt bằng đang dùng: chi nhánh thuê lại theo giá thuê thị trường, cọc 2 tháng, hợp đồng 24 tháng. Đóng chi nhánh: mặt bằng giữ lại, bỏ trống.
- Đất nền ngoại thành: 1,5 tỷ/lô lúc bắt đầu, phí mua 1%, phí bán 2%. Vàng: 140 triệu/lượng giá bán ra, mua vào thấp hơn 3%. Tiết kiệm 12 tháng 6%/năm, rút trước hạn 0,2%/năm, tối thiểu 10 triệu.
- Chỉ số giá mỗi tháng: nhà phố +0,5% ± 1,5%, đất +0,6% ± 3%, vàng +0,5% ± 5% (ngẫu nhiên đều, luồng ngẫu nhiên riêng theo hạt giống và lượt).
- Bán: nhà đất rao bán thì xong sau 3 tháng theo giá lúc đó; bán gấp nhận 75%. Vàng bán ngay theo giá mua vào; tiết kiệm rút trước hạn.
- Siết nợ: cuối tháng, khoản vay lỡ đủ 2 kỳ liền hoặc tiền mặt âm thì tài sản bị bán theo thứ tự tiền gửi, vàng, đất, mặt bằng trống, mặt bằng đang dùng; nhà đất nhận 60% giá thị trường trừ phí. Hết tài sản mà vẫn thiếu thì thua như cũ.
- Kế toán: mua tài sản là chi đầu tư, không tính chi phí; lãi hoặc lỗ khi bán và lãi tiết kiệm vào dòng "Thu nhập khác". Định giá doanh nghiệp cộng tài sản theo giá bán bình thường. File lưu lên phiên bản 4.
