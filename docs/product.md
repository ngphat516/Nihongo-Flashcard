# Sản phẩm — Nhớ Lâu

Tài liệu này nói app làm gì và cho ai. Cách code bên trong xem [architecture.md](architecture.md).

## Mục tiêu

**Nhớ Lâu** là web app giúp người Việt **học tiếng Nhật**: từ vựng, kanji, cách đọc. Người học ôn bằng flashcard; lịch ôn do thuật toán lặp lại ngắt quãng **SM-2 kiểu Anki** tính, để mỗi thẻ quay lại đúng lúc sắp quên.

- Chỉ dành cho tiếng Nhật, không phải app flashcard cho mọi môn.
- Chữ trên giao diện bằng tiếng Việt. Giao diện trông thế nào (màu, chữ, bố cục): [design.md](design.md).
- Không có âm thanh: không phát âm, không ghi âm.
- Dữ liệu nằm trong trình duyệt của người học (localStorage). Chưa có tài khoản, chưa đồng bộ giữa các máy.

Đây là đồ án nhóm 4 người (1 Tiến Phát + 3 thành viên). Đề bài và hạn nộp từng giai đoạn chưa được ghi vào repo.

## Giai đoạn

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1 | Flashcard: tạo bộ, thêm thẻ, học theo SM-2, xem tiến độ (heatmap) | Đang làm, xem [tasks.md](tasks.md) |
| 2 | Các dạng bài tập ngoài flashcard, ghi chú, … | Mới là ý tưởng, chưa chốt |

## Từ ngữ của dự án

Dùng đúng các từ này trong giao diện, code và tài liệu.

| Từ | Trong code | Nghĩa |
|---|---|---|
| **Bộ thẻ** | `Deck` | Một nhóm thẻ, VD "JLPT N5 – Từ vựng" |
| **Bìa** | class `cover` | Khối màu pastel đại diện cho một bộ thẻ trên Trang chủ và Album |
| **Màu bìa** | `deck.color` | Một trong 6 màu pastel của bìa: `pink`, `peach`, `yellow`, `green`, `sky`, `lavender` |
| **Thẻ** | `Card` | Một mục cần nhớ: từ tiếng Nhật và nghĩa, kèm cách đọc, câu ví dụ (xem [Thẻ tiếng Nhật](#thẻ-tiếng-nhật)) |
| **Từ / nghĩa** | `term` / `meaning` | Mặt trước / mặt sau khi học chiều Nhật → Việt. `front` / `back` là tên cũ, đã bỏ ở L6b |
| **Trạng thái thẻ** | `card.state` | **Mới** `new` · **Đang học** `learning` · **Học lại** `relearning` (quên khi đang ôn) · **Ôn tập** `review` |
| **Chấm điểm** | `rating` 1–4 | Sau khi lật thẻ, người học tự chấm **Lại** / **Khó** / **Tốt** / **Dễ** |
| **Lượt ôn** | `ReviewLog` | Một lần chấm điểm. Dùng cho heatmap, thống kê, hoàn tác |
| **Đến hạn** | `card.due` | Thời điểm thẻ cần được ôn lại |
| **Ngày học** | `dayKey()` | Một ngày tính từ **4h sáng** tới 4h sáng hôm sau, để học khuya vẫn tính là hôm trước |
| **Thẻ mới mỗi ngày** | `deck.newPerDay` | Số thẻ mới tối đa được học mỗi ngày trong một bộ, mặc định 20 |
| **Chuỗi ngày học** | — | Số ngày học liên tiếp có ít nhất một lượt ôn, tính tới hôm nay hoặc hôm qua |
| **Tỉ lệ nhớ** | — | % lượt ôn thẻ Ôn tập trong 30 ngày mà không bấm "Lại" |
| **Furigana** | — | Chữ kana nhỏ ghi cách đọc phía trên kanji, VD 食(た)べる |
| **Chiều học** | — | Nhật → Việt (thấy chữ Nhật, nhớ nghĩa) hoặc Việt → Nhật |
| **JLPT** | — | Cấp độ năng lực tiếng Nhật, N5 (dễ nhất) tới N1 |
| **Ôn nhanh** | — | Lướt cả bộ bằng chồng thẻ, tự phân loại **Chưa nhớ** / **Đã nhớ**; kết quả không được lưu, không tính vào lịch ôn (xem [Ôn nhanh](#ôn-nhanh)). Không gọi hai nhóm này là "Đang học" / "Đã biết" để khỏi nhầm với trạng thái thẻ |

## Tính năng giai đoạn 1

App có 4 trang. Danh sách việc chi tiết và tiêu chí xong nằm trong [tasks.md](tasks.md).

| Trang | Người học làm gì |
|---|---|
| **Trang chủ** | Xem lời chào và chuỗi ngày học, thẻ tóm tắt (ôn hôm nay, chuỗi ngày, tổng thẻ, tỉ lệ nhớ), bìa các bộ cần học hôm nay, heatmap 12 tháng, biểu đồ lượt ôn 6 tháng |
| **Album** | Xem lưới bìa các bộ; vào một bộ để xem, tìm, lọc, sửa, xóa thẻ; xem trạng thái và hạn ôn từng thẻ |
| **Tạo thẻ** | Tạo bộ mới hoặc mở một bộ có sẵn; thêm, sửa, xóa thẻ rồi lưu một lần |
| **Học** | Học một bộ: xem mặt trước → lật → chấm Lại/Khó/Tốt/Dễ; bộ đếm Mới/Đang học/Đến hạn; hoàn tác. Ngoài ra có chế độ [Ôn nhanh](#ôn-nhanh) mở từ màn chọn bộ |

### Thẻ tiếng Nhật

**Trạng thái:** xong cả `core/` (`L6`, `L6b`), dữ liệu mẫu (`L9`), Tạo thẻ (`C9`), Album (`A9`), Học (`S10`). Thẻ cũ `front` / `back` được đổi sang trường mới một lần khi mở app.

Thay 2 mặt `front` / `back` bằng các trường riêng, để sau này làm được bài tập trắc nghiệm, gõ cách đọc:

| Trường | Bắt buộc | Ví dụ |
|---|---|---|
| `term` | Có | `食[た]べる` |
| `meaning` | Có | ăn |
| `reading` | Không (từ chỉ có kana thì bỏ trống) | たべる |
| `example` | Không | `毎朝[まいあさ]パンを食[た]べる。` |

Không có trường cấp JLPT (đã bỏ ở L16): giao diện không dùng, database không lưu.

- **Cú pháp furigana:** viết `漢字[かんじ]` trong `term` và `example`, app hiển thị thành `<ruby>`. Cách đọc gắn vào cụm kanji liền ngay trước `[` (kể cả `々`); ngoặc thiếu, ngoặc rỗng, hoặc trước `[` không có kanji thì giữ nguyên là chữ thường. Hàm ở `core/furigana.js`: `renderFurigana()` để hiện, `plainFurigana()` để tìm kiếm và so trùng.
- `term`, `meaning` bắt buộc; mỗi ô tối đa 2000 ký tự.

### Đưa dữ liệu trên máy lên tài khoản

**Trạng thái:** xong (`BE7`, 2026-11-29). Cách chạy: [architecture.md › Các lớp JS](architecture.md#các-lớp-js).

- Vừa đăng nhập mà máy có dữ liệu của chế độ khách thì hỏi "Bạn đang có dữ liệu trên máy. Đưa lên tài khoản?", kèm số bộ thẻ, thẻ, lượt ôn.
- **Đưa lên:** bộ, thẻ, lượt ôn đã có trên tài khoản giữ nguyên, không bị ghi đè; gửi lại không nhân đôi. Đưa lên xong hết thì **xóa dữ liệu đó khỏi máy** (đăng xuất thì chế độ khách trống). Lỗi giữa chừng thì báo trong hộp thoại, dữ liệu trên máy còn nguyên, bấm "Thử lại".
- **Không:** dữ liệu ở lại trên máy; lần đăng nhập sau hỏi lại.
- Bản ghi không hợp lệ bị bỏ qua và báo số lượng; chúng vẫn nằm trên máy.
- Dữ liệu mẫu `?seed` được đưa lên như dữ liệu thường.
- Dữ liệu trên máy đã thuộc tài khoản khác (VD đưa lên dở cho tài khoản A rồi đăng nhập tài khoản B) thì server từ chối, hộp thoại báo lỗi; không ghi chéo dữ liệu giữa hai tài khoản.

## Đã chốt, chưa làm

Các quyết định này đã chốt nhưng code chưa có. Ai làm thì cập nhật [tasks.md](tasks.md) và chuyển mục ra khỏi đây khi xong.

### Màu bìa bộ thẻ

- Mỗi bộ có một màu bìa, chọn trong 6 màu pastel. Danh sách màu: [design.md › Màu bìa](design.md#màu-bìa-bộ-thẻ).
- Người học chọn màu khi tạo bộ và đổi được khi sửa bộ.
- Bộ mới được chọn sẵn màu kế tiếp trong danh sách, để các bộ đứng cạnh nhau khác màu.
- `deck.color` lưu tên màu (VD `'pink'`), không lưu mã màu, để chỉnh bảng màu sau này mà không phải chuyển đổi dữ liệu.
- **Trạng thái:** `core/` (`L6`), Trang chủ (`H9`) và Tạo thẻ (`C8` — chọn màu khi tạo và sửa bộ) đã xong. `DECK_COLORS` trong `core/models.js`. `createDeck` không truyền màu thì lấy màu kế tiếp sau màu của bộ tạo gần nhất (chưa có bộ nào thì `pink`); `updateDeck` đổi được màu; màu lạ báo `ValidationError`. Bộ cũ chưa có màu: đọc ra theo thứ tự danh sách (giống cách các trang tính trước đây), chỉ ghi màu khi bộ được lưu lại.
- **Các trang còn phải làm:** Album bỏ `COVER_COLORS[i % 6]` sang `deck.color` (`A9`) và thêm chọn màu vào dialog sửa bộ (`A5`); Học bỏ `COVER_COLORS[i % 6]` sang `deck.color` (`S10`).

### Furigana bật/tắt

- Một nút bật/tắt furigana chung cho cả web. Khi bật, mọi chỗ có furigana đều hiện; khi tắt thì chỉ còn chữ.
- **Vị trí:** ở cuối cột điều hướng; trên điện thoại là ô cuối của thanh tab ở đáy ([design.md › Bố cục khung](design.md#bố-cục-khung)).
- Trình duyệt nhớ lựa chọn cho lần mở sau.

### Đổi chiều học

- Người học đổi được giữa **Nhật → Việt** và **Việt → Nhật**, **theo từng bộ thẻ**: mỗi bộ nhớ chiều học riêng.
- **Nhật → Việt** (mặc định): mặt trước là từ có furigana; mặt sau là nghĩa, kèm cách đọc và câu ví dụ nếu có.
- **Việt → Nhật:** mặt trước là nghĩa; mặt sau là từ có furigana, kèm cách đọc và câu ví dụ nếu có.
- **Lịch ôn dùng chung:** mỗi thẻ vẫn chỉ có một tiến độ SM-2; chấm ở chiều nào cũng cập nhật tiến độ đó.
- **Đổi ở đâu:** trang Học (nút đổi chiều), hộp sửa bộ ở Album; tùy chọn khi tạo bộ ở Tạo thẻ.
- `deck.direction` lưu `'ja-vi'` (Nhật → Việt) hoặc `'vi-ja'` (Việt → Nhật). Bộ tạo trước khi có trường này đọc ra Nhật → Việt.
- **Trạng thái:** xong cả `core/` (`L8`), Học (`S11`), Album (`A10`), Tạo thẻ (`C10`). `DECK_DIRECTIONS` trong `core/models.js`; `createDeck` không truyền chiều thì `'ja-vi'`; `updateDeck` đổi được chiều; giá trị lạ báo `ValidationError`. Bộ cũ chưa có chiều chỉ được ghi khi bộ được lưu lại.

### Ôn nhanh

Tiến Phát chốt ngày 2026-12-09, khi review PR #54.

- **Là gì:** chế độ lướt cả bộ bằng chồng thẻ, giống xấp thẻ giấy. Dùng khi đã học hết thẻ đến hạn mà vẫn muốn xem lại, hoặc trước khi kiểm tra.
- **Mở ở đâu:** nút "Ôn nhanh · Chồng thẻ" dưới mỗi bộ ở màn chọn bộ của trang Học.
- **Thẻ nào:** toàn bộ thẻ trong bộ, không theo hạn ôn hay giới hạn thẻ mới mỗi ngày.
- **Mặt thẻ theo chiều học của bộ**, giống trang Học ([Đổi chiều học](#đổi-chiều-học)).
- **Phân loại:** kéo hoặc bấm nút, vuốt phải là **Đã nhớ**, vuốt trái là **Chưa nhớ**; có nút và phím thay cho cử chỉ, có hoàn tác. Hết lượt thì có màn tổng kết, ôn lại riêng thẻ Chưa nhớ hoặc học lại từ đầu.
- **Không lưu gì:** không gọi `reviewCard()`, không ghi lượt ôn, không đổi tiến độ SM-2. Heatmap, chuỗi ngày, tỉ lệ nhớ không đổi. Tải lại trang là mất kết quả phân loại. Giao diện phải ghi rõ "Kết quả không được lưu, lịch ôn không đổi".
- **Màu:** không dùng màu trạng thái thẻ (`--state-*`) cho Chưa nhớ / Đã nhớ.
- **Trạng thái:** đang làm (`S16`, PR #54).

### Tạo thẻ từ PDF bằng AI

- Người học chọn một file PDF tài liệu tiếng Nhật, chọn khoảng trang; AI đề xuất thẻ (từ có furigana, nghĩa tiếng Việt, cách đọc, câu ví dụ).
- Cần đăng nhập; có hạn mức mỗi ngày.
- **Luôn có bước xem trước:** người học sửa, bỏ chọn, xem thẻ trùng rồi mới bấm thêm vào bộ. Kết quả AI không bao giờ được lưu thẳng.
- Chữ trong PDF được gửi tới Google Gemini để tạo thẻ; giao diện ghi rõ điều này.
- **Vị trí trên giao diện:** chưa chốt ([Chưa chốt](#chưa-chốt)). Luồng, prompt và luật bảo mật: [backend.md › AI tạo thẻ từ PDF](backend.md#ai-tạo-thẻ-từ-pdf).

## Chưa chốt

Hỏi Tiến Phát trước khi làm các phần này.

- **Giai đoạn 2:** dạng bài tập nào (trắc nghiệm, gõ cách đọc, nối cặp, điền chỗ trống), kết quả có tính vào lịch ôn SM-2 không; "ghi chú" gồm những gì. Riêng [Ôn nhanh](#ôn-nhanh) đã chốt: không tính vào lịch ôn.
- **Backend:** Đã chốt: Node.js, PostgreSQL 16 chạy bằng Docker trên máy của Thuận Phát, ra mạng qua Cloudflare Tunnel; AI tạo thẻ gọi Gemini. Thiết kế ở [backend.md](backend.md). Chế độ khách: giữ localStorage cho người chưa đăng nhập (chốt 2026-11-25). Còn chưa chốt (hạn nộp, vị trí giao diện AI): xem [backend.md › Chưa chốt](backend.md#chưa-chốt).

## Không làm

- Âm thanh, phát âm (task S9 cũ đã bỏ).
- Dark mode.
- Tính năng xã hội và mua bán: bạn bè, ảnh đại diện, hồ sơ, đánh giá sao, bảng xếp hạng, giỏ hàng, chuông thông báo. Mẫu giao diện tham khảo có các phần này, nhưng Nhớ Lâu là app học một mình, chưa có tài khoản.
