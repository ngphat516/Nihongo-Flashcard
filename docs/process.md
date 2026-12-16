# Nhật ký tiến độ

Đã làm gì, khi nào, quyết định gì. Việc còn lại xem [tasks.md](tasks.md).

**Cách ghi:** mỗi PR vào `main` thêm một mục; agent làm xong việc cũng thêm một mục. Mục mới nhất ở **trên cùng**, theo mẫu:

```
## YYYY-MM-DD — Tên việc (mã task)

- **Người làm:** …
- **Đã xong:** … (commit / PR)
- **Quyết định:** … (luật hay quyết định sản phẩm thì ghi chi tiết vào product.md / conventions.md, ở đây chỉ nhắc)
- **Tiếp theo:** …
- **Vướng mắc:** … (bỏ dòng này nếu không có)
```

---

## 2026-12-13 — Kiểm thử bảo mật cuối trên domain thật (BE11) và đồng bộ tài liệu

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `chore/be11-bao-mat` từ `main` sau PR #66:
  - Chạy toàn bộ checklist [backend.md › Bảo mật](backend.md#bảo-mật) trên domain thật `https://nholau.tramdungcamxuc.net.vn`.
  - Ghép dòng sửa lỗi `EBUSY` khi dọn DB tạm trên Windows (`maxRetries: 5` trong `tests/helpers/postgres-local.js`, từ PR #67 của Trọng Phát).
  - Cập nhật [architecture.md](architecture.md) bổ sung các module mới của `pages/create/` (`deck-form.js`, `preview-panel.js`, `paste-dialog.js`, `export-dialog.js`, `save.js`, `network.js`, `ai.js`, `pdf-text.js`, `checked-table.js`).
  - Đồng bộ [tasks.md](tasks.md): đánh dấu hoàn tất toàn bộ đợt Backend & AI (`BE6`, `BE7`, `BE8`, `BE11`, `BE14`).
- **Kiểm tra (BE11 — 32/32 pass trên `https://nholau.tramdungcamxuc.net.vn`):**
  - **Allowlist & bí mật:** 4 trang HTML và `/vendor/pdfjs/pdf.min.mjs` trả `200`; các đường dẫn nội bộ `/.env`, `/.env.db`, `/.env.example`, `/server/index.js`, `/server/ai/provider.js`, `/db/migrations/001_init.sql`, `/package.json`, `/.git/HEAD`, `/docker-compose.yml` đều trả `404`. Không có file `.env` nào trong git.
  - **Header & CORS:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, không trả `Access-Control-Allow-Origin` kể cả khi gửi `Origin: https://evil.example`.
  - **Cache `/api/*`:** `GET /api/health` (`{"ok":true,"db":true}`) và `GET /api/auth/config` (`googleClientId`) đều trả `Cache-Control: no-store` và `cf-cache-status: DYNAMIC`.
  - **Xác thực & chống bypass ở production:** gửi kèm `X-Dev-User` tới 8 route (`/api/me`, `/api/decks`, `/api/cards`, `/api/reviewLogs`, `POST /api/reviews`, `DELETE /api/me/data`, `/api/ai/usage`, `POST /api/ai/cards`) đều bị từ chối `401 UNAUTHORIZED` và không lộ stack trace hay SQL. JWT giả `alg: none` bị từ chối `401`.
  - **Kiểm soát request:** body `Content-Type: text/plain` tới `/api/auth/google` trả `415`; body > 2 MB trả `413`.
  - **XSS & thư viện:** không có lệnh gọi `innerHTML` trong `core/` và `pages/`; `npm audit` báo **0 lỗ hổng**; `npm test` xanh (0 fail).
- **Tiếp theo:** Merge PR chốt BE11. Toàn bộ kế hoạch Backend & AI đã hoàn thành.

## 2026-12-13 — Bỏ vạch màu trên thẻ Học và Ôn nhanh (S14, S16)

- **Người làm** — Trọng Phát.
- **Đã xong** — Nhánh `fix/study-white-card` bỏ viền trên theo màu bộ ở cả hai mặt thẻ. Giữ nền trắng và viền mảnh dùng chung, chấm màu cạnh tên bộ và phản hồi màu khi vuốt.
- **Kiểm tra** — 11/11 test trang Học. Trên Edge ở 1366px và 375px giả lập cảm ứng, cả hai chế độ đều lật được, hai mặt có nền trắng và viền trên 1px cùng màu với viền bên. Không cuộn ngang.
- **Tiếp theo** — Tiến Phát duyệt và triển khai.

## 2026-12-13 — Kiểm thử hai tài khoản trên Docker Compose và xử lý bản sửa đến sau khi xóa (BE14)

- **Người làm:** Tấn Phát (Banana).
- **Đã xong:** PR #66, nhánh `test/be14-compose` từ `main` sau PR #65. Bổ sung kiểm thử phân quyền theo từng route, hủy cả lô khi trùng ID của tài khoản khác, sửa đồng thời, gửi lại lượt ôn và hoàn tác. Sửa `putItem` theo mục 4.2 của [kế hoạch backend](backend-trien-khai.md).
- **Quyết định:** Khi có `expectedUpdatedAt`, bản ghi đã xóa trả `404`, bản còn nhưng khác phiên bản trả `409`. Giữ cách tạo và cập nhật khi không gửi phiên bản. [Chế độ test Compose](../README.md#chạy-test) kế thừa riêng service `db` của BE1, mỗi bộ test dùng project và dữ liệu tạm riêng.
- **Kiểm tra:**
  - Node.js 24.22.1, PostgreSQL 16.16, Docker Compose 2.40.3. Cả chế độ Compose và Docker mặc định đều **233 qua, 0 lỗi, 0 bỏ qua** với `REQUIRE_TEST_POSTGRES=1`.
  - Trước khi sửa, lưu bản cũ tạo lại cả thẻ và bộ đã xóa với mã `200`. Sau khi sửa, cả hai trả `404` và đọc lại vẫn không có dữ liệu. Trên bản sao tạm, bỏ kiểm tra phiên bản và từ chối lượt ôn trùng làm 3 test tương ứng thất bại.
  - Chạy thêm `db → migrate → app` cục bộ với 2 phiên JWT thử, role `nholau_app`, tắt auth giả. 10 lần sửa đồng thời cho bộ và 10 lần cho thẻ đều có một `200` và một `409`. Gửi hai lần cùng `log.id` chỉ có một dòng trong DB và `reps` tăng một lần. Hoàn tác hai lần trả thẻ về tiến độ ban đầu.
  - Chromium 1440px và 375px, khách mở `?seed` rồi `?reset` thấy 3 bộ rồi 0 bộ, không tràn ngang.
- **Tiếp theo:** Trọng Phát và Tiến Phát review. Tiến Phát kiểm thử trên domain thật ở BE11.
- **Vướng mắc:** Mạng Cloud chặn Google Fonts. Khi chạy thêm cả ứng dụng, dùng cache npm theo lockfile, quyền đọc file như bản Git và bỏ proxy HTTP cho app trong thư mục thử do lỗi chứng chỉ npm và proxy chặn healthcheck nội bộ. Không đổi cấu hình triển khai.

## 2026-12-13 — Tách `create.js` thành module (C11)

- **Người làm:** Thuận Phát.
- **Đã xong:** PR #65, nhánh `feature/create-tach-file` từ `main` (sau PR #64), chỉ sửa `pages/create/`, thêm `tests/deck-form.test.js`.
  - `create.js` từ 880 dòng còn 331 dòng: mở trang, mở bộ, nối các phần với nhau và gắn sự kiện của form. Chú thích đầu file liệt kê module nào lo phần nào.
  - 5 module mới. Mỗi module là một hàm `create…()` giống `ai.js`: nhận callback, tự gắn sự kiện bên trong phần của mình; nút mở hộp thoại vẫn gắn ở `create.js`.
    - `deck-form.js`: ô chọn bộ, tiêu đề và link của bộ, `?deck=`, các ô tên / số thẻ mới / mô tả, màu bìa (C8), chiều học (C10), kiểm tra tên và số thẻ mới. `nextDeckColor()` được export để test.
    - `preview-panel.js`: khung xem trước và hộp thoại "Xem thử cả bộ" (C4).
    - `paste-dialog.js`: Dán nhiều thẻ (C5) và Nhập file (C7).
    - `export-dialog.js`: Xuất file (C7).
    - `save.js`: kiểm tra, lưu (C2, C3) và đối chiếu sau lỗi mạng (BE8).
  - Biến dùng chung (`decks`, `deck`, `removedIds`, `opening`) gom vào object `state` trong `create.js`; `save.js` đọc và ghi cùng object đó.
  - Code chuyển nguyên văn, chỉ đổi tên biến (VD `deck` thành `state.deck`). Không sửa HTML, CSS.
- **Kiểm tra:**
  - `npm test`: **230 pass, 0 fail, 0 skip** (Node 22.19, có PostgreSQL), thêm 3 test cho `nextDeckColor`.
  - Chạy cùng một kịch bản tự động trong trình duyệt trên bản `main` và bản mới, chế độ khách từ `?reset`, 52 bước: gõ đủ 4 ô, Tab thêm dòng, nhắc trùng, xem trước ‹ ›, lật thẻ, đổi chiều học và màu, "Thêm cách đọc", Xem thử cả bộ (nút, phím, "Sửa thẻ này"), lưu khi thiếu nghĩa, tạo bộ, sửa và xóa thẻ có hỏi xác nhận, Dán nhiều thẻ, Nhập file JSON (vào bộ có sẵn, và vào bộ mới chưa có tên), Xuất CSV và JSON, đổi bộ khi chưa lưu, tên trống và số thẻ mới sai, mở AI, `beforeunload`. Mỗi bước so chữ trên trang, giá trị mọi ô, nút bị khóa, hộp thoại đang mở, focus, toast, file tải về, URL, và cuối cùng là dữ liệu đã lưu: **không lệch bước nào**, cả khi trang có và không có focus. Sửa cố ý một chữ ở bản mới thì kịch bản báo lệch 38 bước. `?seed` (mở lần lượt 3 bộ, sửa thẻ vẫn giữ tiến độ, Xem thử) và khung lỗi lúc mở trang (localStorage hỏng, "Thử lại", có mạng lại thì tự tải) cũng giống hệt.
  - Đã đăng nhập: server Node chạy code nhánh này, PostgreSQL 16 tạm trong Docker, phiên thử tạo bằng `signSession`. Kịch bản 52 bước khớp kết quả của chế độ khách, trừ 2 bước ở hộp thoại AI (đã đăng nhập thì hiện số lượt còn lại). Thử lại các trường hợp của BE8: mất phản hồi lúc tạo bộ thì lần lưu sau nhận đúng bộ đó (server 1 bộ, không trùng thẻ); mất phản hồi lúc thêm thẻ thì lần sau chỉ `GET /api/cards`; mất mạng lúc sửa thẻ; sự kiện `online` nhắc bấm Lưu; mạng chậm 1,5 giây thì bấm Lưu nhiều lần vẫn chỉ 1 lượt.
  - 1440px và 375px ở cả hai chế độ: không cuộn ngang, Console không lỗi.
- **Tiếp theo:**
  - Tiến Phát review PR.
  - Tiến Phát sửa [architecture.md](architecture.md): dòng `create/` trong cây thư mục và mục "Module nội bộ đáng chú ý ở `pages/create/`" thêm `deck-form.js`, `preview-panel.js`, `paste-dialog.js`, `export-dialog.js`, `save.js` (và `network.js` từ BE8).
  - Lỗi nhỏ có từ trước, C11 giữ nguyên vì không được đổi hành vi: khi đã đăng nhập, bấm "Xuất file" rồi chuyển ô chọn bộ sang "+ Bộ mới" trong lúc trang còn đang đọc thẻ thì hộp Xuất file không mở, Console báo lỗi. Muốn sửa thì khóa cả ô chọn bộ trong lúc đọc thẻ để xuất.

## 2026-12-13 — Xác nhận Cache Rule `/api/*` và client ID trên bản thật (BE9)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `docs/be9-cache-rule` từ `main`, chỉ sửa tài liệu. `tasks.md`: BE9 **Xong** (PR #61); gộp hai dòng BE8 bị lặp sau khi merge PR #62 và #63 thành một dòng (Album, Tạo thẻ đều Xong).
- **Kiểm tra:**
  - Dashboard Cloudflare, zone `tramdungcamxuc.net.vn` › Caching › Cache Rules: rule "Nhớ Lâu: không cache /api/*" đang bật, điều kiện `http.host eq "nholau.tramdungcamxuc.net.vn"` và đường dẫn bắt đầu bằng `/api/`, hành động *Bypass cache*.
  - Domain thật: `/api/health` và `/api/kiemtra-cache.js` gọi 2 lần đều có `Cache-Control: no-store`, `cf-cache-status: DYNAMIC`. File `.js` không có thật nằm ngoài `/api` thì `MISS` rồi `HIT`, tức file tĩnh vẫn được cache như thường.
  - `/api/auth/config` trả `googleClientId`: `.env` bản thật đã có `GOOGLE_CLIENT_ID` (điền sau khi mở PR #61, chỉ khởi động lại `app`).
- **Tiếp theo:**
  - Bấm đăng nhập Google thật trên domain để chắc `https://nholau.tramdungcamxuc.net.vn` đã có trong *Authorized JavaScript origins*, rồi thử BE6, BE7 trên domain thật và làm BE11.
  - Chưa kiểm tra việc deploy lại bản thật cho DB có cột `refunded_count` (mục BE9 bên dưới).

## 2026-12-13 — Trạng thái tải và lỗi mạng ở Album (BE8)

- **Người làm:** Tấn Phát (Banana).
- **Đã xong:** nhánh `feature/album-be8`. Lưới bộ và trang chi tiết có trạng thái tải, báo lỗi và nút thử lại. Khi sửa, xóa hoặc học lại từ đầu, hộp thoại khóa thao tác và báo tiến độ. Lỗi mạng khi sửa vẫn giữ nội dung đang nhập.
- **Quyết định:** khi phiên hết hạn, dữ liệu xung đột, bản ghi đã mất hoặc chưa rõ kết quả xóa / học lại, yêu cầu tải lại trang trước khi ghi tiếp. Sau khi lưu thành công, dùng `countDue` và `newCardsLeft` với thẻ và lịch sử ôn đã tải để cập nhật số đếm ngay trên trang.
- **Kiểm tra:** `REQUIRE_TEST_POSTGRES=1 npm test` trên Node 24.22.1 và PostgreSQL 16.16 trong Docker đạt 218/218, không bỏ qua. Chromium 1440px và 375px với Express và DB tạm đã thử mạng chậm, mất mạng, mất phản hồi sau khi ghi, 401/404/409/503, Ctrl+Enter và Esc liên tiếp. Chế độ khách chạy được với `?seed` và `?reset` ở cả 1440px, 375px và 320px. Ảnh trong `pages/album/screenshots/be8-*`.
- **Tiếp theo:** Tiến Phát review phần Album. Nếu `/api/me` lỗi ngay lần mở đầu, Album thử lại được nhưng bảng tài khoản chung vẫn báo “Chưa kiểm tra được đăng nhập” đến khi tải lại trang. Tiến Phát xem thêm ở `core/account.js`.

## 2026-12-13 — Trạng thái tải và lỗi mạng ở trang Tạo thẻ (BE8)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `feature/create-trang-thai-mang` từ `main` sau PR #61, chỉ sửa `pages/create/` và thêm `tests/network.test.js`.
  - Mở trang: form mờ và không dùng được, kèm dòng "Đang tải bộ thẻ…". Lỗi thì ẩn form, hiện khung lỗi "Chưa tải được bộ thẻ." có nút "Thử lại". Hết phiên thì nút là "Tải lại trang". Có mạng lại (sự kiện `online`) thì tự tải. Trước đây lỗi lúc mở trang chỉ hiện hộp lỗi của `startPage` trên một form chưa nối sự kiện, bấm Lưu thì trang tải lại kèm tham số trên URL.
  - Lưu: nút đổi thành "Đang lưu…" và khóa cùng ô chọn bộ, form có `aria-busy`; lưu xong trả focus về nút. Đổi bộ thì khóa ô chọn và chặn Lưu tới khi đọc xong; lỗi thì ô chọn quay về bộ đang mở. Xuất file lỗi thì báo bằng toast (trước đây im lặng).
  - Lưu lỗi: các dòng vẫn giữ trên trang. Toast "Chưa lưu xong: …" (lỗi mạng) hoặc "Không lưu được: …". Thanh Lưu ghi "Chưa lưu · Mất kết nối" hoặc "Chưa lưu · Hết phiên đăng nhập" màu đỏ, thay cho số thẻ để thanh ở 375px không cao thêm. Có mạng lại thì nhắc bấm Lưu, không tự gửi.
  - **Không tạo trùng khi lưu lại sau lỗi mạng.** Lỗi mạng thì không biết request cuối đã tới server chưa, mà `createDeck` và `createCards` gọi lại sẽ tạo id mới. Lần lưu sau đọc lại server trước, nhận bộ mới theo tên và id các bộ đã biết lúc gửi (`findCreatedDeck`), nhận thẻ theo đủ 4 trường (`matchSavedRows`), trong `pages/create/network.js`. Sửa bộ, sửa thẻ, xóa thẻ gọi lại vốn an toàn.
  - Sửa thêm: thẻ bị xóa trong lúc đang lưu không còn bị quên (trước đây `removedIds = []` xóa cả id mới thêm); lưu xong không đọc lại danh sách bộ nữa mà cập nhật tại chỗ, nên mạng rớt sau khi đã lưu không còn báo nhầm "Không lưu được".
- **Kiểm tra:**
  - `npm test`: **227 pass, 0 fail, 0 skip** (Node 22.19, có PostgreSQL), thêm 9 test cho `network.js`.
  - Server Node chạy code nhánh này, PostgreSQL 16 tạm trong Docker, phiên thử tạo bằng `signSession`. Mất mạng giả lập bằng cách cắt kết nối `/api` ở server hoặc thay `fetch` trong trang. Đã thử:
    - Mở trang khi mất mạng thì có khung lỗi, không có hộp lỗi của `startPage`. "Thử lại" khi vẫn mất mạng thì focus về nút. Có mạng lại thì tự tải và focus ô Tên bộ.
    - Mạng chậm 1,5 giây: nút "Đang lưu…" bị khóa, bấm Lưu và Ctrl+Enter thêm vẫn chỉ 1 `PUT /api/decks` và 1 `POST /api/cards/batch`.
    - Lưu khi mất mạng rồi có mạng lại: không trùng thẻ.
    - Server đã nhận `POST /api/cards/batch` mà trình duyệt mất phản hồi: lần lưu sau chỉ `GET /api/cards`, server vẫn 5 thẻ.
    - Mất phản hồi đúng lúc tạo bộ: lần lưu sau nhận đúng bộ đó, server có 1 bộ, 2 thẻ.
    - Đổi bộ và Xuất file khi mất mạng; hết phiên khi đang lưu.
    - 375px không cuộn ngang. Chế độ khách `?reset`, `?seed` không gọi `/api`, lưu được, Console không lỗi.
- **Tiếp theo:**
  - Tiến Phát review PR.
  - Tiến Phát thêm `network.js` vào danh sách module của `pages/create/` trong [architecture.md](architecture.md).
  - `create.js` lên 811 dòng, việc tách file vẫn chờ C11.
  - Tấn Phát làm BE8 cho Album.

## 2026-12-13 — Tunnel, backup và diễn tập khôi phục (BE9)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `infra/tunnel-backup` từ `main` (đã có BE1, PR #59).
  - Cloudflare Tunnel chạy trên máy Thuận Phát: public hostname `nholau.tramdungcamxuc.net.vn` trỏ vào `http://app:3000`.
  - `docker-compose.yml` thêm service `backup` (profile `prod`, `postgres:16-alpine`): mỗi giờ xem một lần, bản mới nhất cũ hơn 23 giờ thì `pg_dump --no-owner --no-privileges` nén gzip ra `backups/`, giữ 14 bản. Có lệnh `now` và `restore <file>`. `restore` từ chối khi còn kết nối, dump bản đang có ra `truoc-khoi-phuc-*` trước khi xóa, nhận `RESTORE_DB` để khôi phục ra database khác. Đổi thư mục bằng `BACKUP_DIR` (`.env.example`, [backend-trien-khai.md › 2.4](backend-trien-khai.md#24-biến-môi-trường-envexample)). Cách dùng ở [README › Backup và khôi phục](../README.md#backup-và-khôi-phục).
  - Script viết thẳng trong `docker-compose.yml`, không thêm file `.sh`: repo bật `core.autocrlf` mà không có `.gitattributes`, nên file `.sh` checkout trên Windows ra CRLF và không chạy được trong container. Compose tự đổi CRLF của YAML thành LF.
- **Kiểm tra:**
  - Diễn tập trên project Docker riêng `nholau-dientap` (volume riêng, không đụng DB thật). Các bước: `migrate`, nạp 1 user, 1 bộ, 300 thẻ có kanji và furigana, 1.000 lượt ôn, 1 dòng `ai_usage`, chạy `backup now`. Sau đó `down -v` xóa hẳn volume, `up` lại DB trống, chạy `restore` rồi `migrate`. Số dòng và md5 nội dung 6 bảng (kể cả `schema_migrations`) giống hệt trước khi xóa. Role `nholau_app` đọc và ghi được, đọc `schema_migrations` bị chặn (`42501`).
  - `restore` khi còn kết nối thì từ chối (exit 1). Với `RESTORE_DB=nholau_thu` thì chạy được dù database chính còn kết nối. Tên database sai hoặc không có file thì báo lỗi.
  - Vòng hằng ngày: bản mới nhất từ 2 ngày trước thì dump ngay rồi dọn còn `BACKUP_KEEP` bản, giữ nguyên `truoc-khoi-phuc-*`; chạy lại khi đã có bản dưới 23 giờ thì không dump.
  - Domain thật: `/api/health` và `/api/auth/config` gọi 2 lần đều có `Cache-Control: no-store`, `cf-cache-status: DYNAMIC`. `/.env`, `/.env.db`, `/server/ai/provider.js`, `/db/migrations/002_ai_usage.sql`, `/docker-compose.yml`, `/package.json`, `/backups/`, `/.git/config`, `/node_modules/pg/package.json` đều trả `404`.
- **Quyết định:** Thuận Phát chọn service Docker thay cho cron trên máy, vì máy chạy server là Windows và service tự chạy lại cùng Docker. Diễn tập xóa và khôi phục làm trên project Docker riêng, không làm trên DB thật.
- **Tiếp theo:**
  - Deploy lại bản thật từ nhánh này. DB thật đang trống và chạy `002_ai_usage.sql` bản cũ, thiếu cột `refunded_count` mà code trên `main` cần. Cách làm: dump an toàn, tạo lại database trống để `migrate` chạy lại 001 và 002 bản mới.
  - Thuận Phát thêm Cache Rule *Bypass cache* cho `/api/*` trên dashboard Cloudflare.
  - `.env` bản thật chưa có `GOOGLE_CLIENT_ID` nên domain thật chưa đăng nhập được, kéo theo AI cũng chưa dùng được. Tiến Phát gửi client ID và thêm `https://nholau.tramdungcamxuc.net.vn` vào *Authorized JavaScript origins*. Xong thì thử BE6, BE7 trên domain thật, rồi làm BE11.
  - Mở PR, Tiến Phát review.
- **Vướng mắc:** bản thật chạy trên máy Thuận Phát, máy tắt là trang sập.

## 2026-12-13 — Sửa theo review PR #59 (BE1)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `infra/docker-compose`, theo 4 điểm Tiến Phát review ngày 2026-12-12 (Tiến Phát đã duyệt tách mật khẩu quản trị sang `.env.db`).
  - Gộp `main` sau khi PR #58 merge, gỡ xung đột: `.env.example` giữ chú thích `NODE_ENV=production` / `nholau_app` và `GEMINI_MODEL=`; `README.md` giữ "Chạy bằng Docker", "Chạy migration PostgreSQL" (`db/prepare.js`, bỏ khối `GRANT` viết tay) và "Thử AI tạo thẻ từ PDF"; `process.md` giữ đủ nhật ký, mới nhất ở trên.
  - `tests/db-prepare.test.js`: `prepareDatabase` áp dụng `001_init.sql`, `002_ai_usage.sql`; kiểm quyền DML cả `ai_usage`; migration thử đổi tên `003_later.sql`.
  - `Dockerfile`: `npm ci --omit=dev --omit=optional`, image không còn `@napi-rs/canvas` (gói native của `pdfjs-dist`) và `pg-cloudflare`.
  - `backend.md`: sửa câu trạng thái đầu file. `tasks.md`: AI1–AI4 **Xong** (PR #58), BE1 ghi PR #59.
- **Kiểm tra:**
  - `REQUIRE_TEST_POSTGRES=1 npm test`: **218 pass, 0 fail, 0 skip** trên Node 22.19 + Docker `postgres:16-alpine` và trên Node 24.24 + PostgreSQL 16.15.
  - `docker compose up --build` (project riêng, cổng riêng, env tạm): `migrate` báo "Đã áp dụng: 001_init.sql, 002_ai_usage.sql", `app` healthy, `GET /api/health` → `{ ok: true, db: true }`, `/vendor/pdfjs/pdf.min.mjs`, `pdf.worker.min.mjs`, `cmaps/UniJIS-UCS2-H.bcmap` → `200`; `/.env`, `/db/migrations/002_ai_usage.sql`, `/server/ai/provider.js`, `/Dockerfile` → `404`. `nholau_app` có đúng `SELECT, INSERT, UPDATE, DELETE` trên `ai_usage` (có cột `refunded_count`). Đã `down -v` và xóa image thử.
- **Tiếp theo:** Tiến Phát review lại PR #59. Sau đó BE9 (Tunnel, Cache Rule `/api/*`, `pg_dump`) và bước Docker của BE14.

## 2026-12-13 — Bỏ vòng focus khi mới mở phiên học (S17)

- **Người làm:** Thuận Phát (làm thay phần trang Học, được người dùng cho phép).
- **Đã xong:** nhánh `feature/study-focus-ring` từ `main`. `pages/study/study.js` thêm `focusStage()`: lần focus đầu vào thẻ gọi `focus({ preventScroll: true, focusVisible: false })`, các lần sau giữ như cũ. Cờ chỉ hạ khi focus đã vào thẻ, vì lúc đang tải thẻ bị `disabled` nên lần gọi trong `showFront()` không ăn, focus thật nằm ở `finally` của `run()`.
- **Nguyên nhân:** chưa bấm chuột lần nào thì trình duyệt coi lần focus bằng JS như thao tác bàn phím, nên vẽ vòng `:focus-visible` của `styles/base.css` quanh thẻ, đè lên viền màu bộ. Bấm chuột một lần thì vòng mất.
- **Kiểm tra:** Chrome 158 và Edge 159 headless (đo qua CDP, không thao tác gì trước): code cũ vừa mở trang `focusVisible=true`; code mới vừa mở `false`, bấm chuột nút → `false`, nhấn ← `true` (người dùng bàn phím vẫn thấy vòng). `?seed`, `?reset`, 375px không cuộn ngang, Console không lỗi. `npm test`: **211 pass, 0 fail, 0 skip** (Node 22.19). Chế độ Ôn nhanh không sửa vì chỉ mở bằng một cú bấm trong trang.
- **Tiếp theo:** Tiến Phát review PR.

## 2026-12-13 — Sửa theo review PR #58 (AI1, AI2, AI3, AI4)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `ai/pdf-cards`, theo 8 điểm Tiến Phát review ngày 2026-12-12.
  - Chọn PDF xong **không tự gọi AI**: chỉ điền khoảng trang gợi ý, focus vào ô "Từ trang", bấm "Tạo thẻ" mới gửi `POST /api/ai/cards` (`pages/create/ai.js`). Sửa câu hướng dẫn và luồng ở [backend.md › AI](backend.md#ai-tạo-thẻ-từ-pdf), [backend-trien-khai.md](backend-trien-khai.md) 4.4 Phần B bước 4.
  - `server/ai/provider.js`: `maxOutputTokens` 8.192 → 16.384; `finishReason` `MAX_TOKENS` ném 502 nhắc chọn ít trang hơn; mọi `finishReason` khác `STOP` (`SAFETY`, `RECITATION`, `BLOCKLIST`, `PROHIBITED_CONTENT`…) ném 502. Lỗi ném ở provider nên route hoàn lượt. Bỏ phần suy luận (`thought: true`) khi ghép kết quả.
  - Từ chỉ có kana: prompt dặn để `reading` trống; `validate.js` xóa `reading` của từ không có kanji, hoặc `reading` chỉ lặp lại từ.
  - `validate.js`: chuẩn hóa NFC chữ PDF trước khi so câu ví dụ.
  - Hộp thoại AI là cột flex cao tối đa bằng màn hình, chỉ khung bảng co lại và cuộn; ở dưới 480px ô trang gọn lại để nút "Tạo thẻ" cùng hàng. Focus nút "Thêm" dùng `preventScroll`. Câu báo kết quả ngắn lại. Chụp lại `pages/create/screenshots/ai-pdf-375.jpg`.
  - `server/index.js`: route `/vendor/pdfjs/` thêm `dotfiles: 'allow'` như route `/`; trước đó repo nằm trong thư mục có dấu chấm (VD `.claude/worktrees/`) thì pdf.js trả `404`.
  - **Giới hạn hoàn lượt** (rà soát bảo mật tự động báo sau commit `b9dd090`): hoàn lượt khi bị `MAX_TOKENS` hay bị chặn thì một PDF cố tình gây lỗi gọi được Gemini không giới hạn. Lỗi mà Gemini có thể đã chạy (quá giờ, Gemini đã trả 200 mà dừng giữa chừng, bị chặn, trả rỗng) giờ có `cappedRefund`, route chỉ hoàn 3 lần mỗi ngày (`MAX_CAPPED_REFUNDS`, cột mới `refunded_count` trong `002_ai_usage.sql`, một câu `UPDATE` có điều kiện). Mất kết nối, Gemini `429`, lỗi HTTP vẫn luôn hoàn.
  - Test mới: `MAX_TOKENS` và các lý do chặn, phần `thought`, `maxOutputTokens`, lỗi nào có `cappedRefund`; API hoàn lượt khi `MAX_TOKENS` 3 lần rồi lần thứ 4 vẫn trừ, mất kết nối sau đó vẫn hoàn; `reading` của từ kana; chữ PDF dạng NFD.
- **Kiểm tra:**
  - `REQUIRE_TEST_POSTGRES=1 npm test`: **211 pass, 0 fail, 0 skip** trên Node 22.19 + Docker `postgres:16-alpine`, và trên **Node 24.24** + PostgreSQL 16.15 (image tạm từ `postgres:16-alpine` chép Node 24 vào, chạy bằng `TEST_POSTGRES_BIN`).
  - Server thật + PostgreSQL tạm, `AI_MOCK=1`, đăng nhập bằng cookie phiên tự ký, 375px: chọn PDF 30 trang → điền sẵn 1–8, không có request `/api/ai/cards`, vẫn 10/10 lượt; sửa thành 11–15, bấm "Tạo thẻ" → đúng 1 request, còn 9/10. Kết quả 40 thẻ (giả lập trong trang): hộp thoại không cuộn, chỉ bảng cuộn; tiêu đề và cảnh báo riêng tư vẫn thấy sau khi focus "Thêm 40 thẻ". 1440px: bảng cao 300px như cũ, hộp thoại không cuộn. File không phải PDF báo lỗi, không gọi API. Console không lỗi.
- **Quyết định:** Thuận Phát chọn giới hạn 3 lần hoàn mỗi ngày thay vì bỏ hoàn lượt, để giữ ý Tiến Phát (bị cắt thì không mất lượt) mà vẫn chặn lạm dụng. Sửa thẳng `002_ai_usage.sql` vì file chưa vào `main`; ai đã chạy bản cũ trên DB thử thì xóa DB thử rồi `npm run migrate` lại.
- **Tiếp theo:** Tiến Phát review lại PR #58 (Tấn Phát xem `002_ai_usage.sql` nếu cần). PR #59 (BE1) merge trước thì gộp `main` và gỡ xung đột ở `.env.example` (giữ cả `GEMINI_MODEL=` và chú thích `nholau_app`), `README.md`, `docs/process.md`, `docs/tasks.md`, `docs/backend-trien-khai.md`.

## 2026-12-12 — Docker Compose và role `nholau_app` (BE1)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `infra/docker-compose` từ `main`.
  - `Dockerfile` (`node:24-alpine`, `npm ci --omit=dev`, chạy bằng user `node`) và `.dockerignore` (không đưa `.env`, test, ảnh review, tài liệu vào image).
  - `docker-compose.yml` có 4 service: `db` (`postgres:16-alpine`, volume `pgdata`, không mở port, healthcheck `pg_isready`), `migrate` (chạy `db/prepare.js` bằng role quản trị rồi thoát), `app` (`127.0.0.1:3000`, đọc `.env`, chỉ lên khi `migrate` xong, healthcheck `/api/health`), `tunnel` (profile `prod`, `TUNNEL_TOKEN=${CLOUDFLARE_TUNNEL_TOKEN}`).
  - `db/prepare.js`: tạo hoặc cập nhật role `nholau_app` theo `DATABASE_URL` của app, đặt `ALTER DEFAULT PRIVILEGES`, chạy migration, cấp đúng `SELECT, INSERT, UPDATE, DELETE` trên mọi bảng trừ `schema_migrations`. Từ chối role trùng role quản trị hoặc có quyền cao. Test mới `tests/db-prepare.test.js`.
  - `.env.example` đúng danh sách ở [backend-trien-khai.md › 2.4](backend-trien-khai.md#24-biến-môi-trường-envexample). README có mục Chạy bằng Docker và `--profile prod`. `.vercelignore` thêm `.env`, `.env.*`, `backups/` vì Vercel mặc định vẫn đưa `.env` lên.
- **Quyết định:** mật khẩu role quản trị PostgreSQL không để trong `.env` vì app đọc cả file; nó nằm ở `.env.db` (mẫu `.env.db.example`), chỉ `db` và `migrate` đọc. Đã ghi ở backend-trien-khai.md › 2.1, 2.4, 4.4. Đây là thay đổi hợp đồng chung, **cần báo cả nhóm**.
- **Kiểm tra:**
  - `docker compose up --build` trên Docker Desktop (Windows): `migrate` áp dụng `001_init.sql` rồi thoát, `app` healthy, `GET /api/health` trả `{ ok: true, db: true }`, trang chủ với `?seed` chạy, Console không lỗi. `up` lần hai: `migrate` báo "Database đã cập nhật".
  - `GET /.env`, `/server/index.js`, `/db/migrations/001_init.sql`, `/db/prepare.js`, `/Dockerfile`, `/package.json`, `/pages/study/swipe.test.js` đều `404`. Container `db` không có port trên máy.
  - Trong container `app`: `current_user` là `nholau_app`, thêm và xóa được dòng `users`; `CREATE TABLE`, `TRUNCATE`, `DROP TABLE`, đọc `schema_migrations` bị từ chối (`42501`). Biến môi trường của `app` không có `POSTGRES_PASSWORD`.
  - Thêm tạm `002_ai_usage.sql` theo đặc tả rồi `up` lại: bảng `ai_usage` có đủ 4 quyền. Đã xóa file tạm và volume thử.
  - `REQUIRE_TEST_POSTGRES=1 npm test`: **194 pass, 0 fail, 0 skip** trên Node 24.24 + PostgreSQL 16.15; cũng qua hết trên Node 22 với Docker.
- **Tiếp theo:** mở PR (Tiến Phát review; Tấn Phát review `db/prepare.js` theo CODEOWNERS). BE9 (Tunnel, Cache Rule `/api/*`, origin Google OAuth, cron `pg_dump`) làm tiếp trên nền này.
- **Vướng mắc:** chưa chạy thật `--profile prod` vì chưa có `CLOUDFLARE_TUNNEL_TOKEN` (thuộc BE9); mới kiểm tra cấu hình bằng `docker compose --profile prod config`.

## 2026-12-11 — AI tạo thẻ từ PDF (AI1, AI2, AI3, AI4)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `ai/pdf-cards`. Server: `db/migrations/002_ai_usage.sql` (tự cấp quyền cho `nholau_app` nếu role đã có), `server/ai/{prompt,provider,validate}.js`, `server/routes/ai.js` (`GET /api/ai/usage`, `POST /api/ai/cards`), `server/index.js` gắn route AI và phục vụ pdf.js ở `/vendor/pdfjs/` (chỉ 2 file build và `*.bcmap`). Trang Tạo thẻ: nút "Tạo từ PDF", hộp thoại `#ai-dialog` (`ai.js`), tách chữ PDF (`pdf-text.js`), bảng xem trước dùng chung với Dán nhiều thẻ (`checked-table.js`). Thêm `.env.example`, gói `pdfjs-dist`.
- **Quyết định:** (Thuận Phát chọn, Tiến Phát duyệt ở PR) nút đặt ở trang Tạo thẻ cạnh "Nhập file"; tải PDF lên là tự tạo từ các trang đầu vừa 20.000 ký tự, đổi khoảng trang rồi "Tạo lại" (đã đổi theo review PR #58: không tự tạo, xem mục 2026-12-13); `deckId` của `POST /api/ai/cards` không bắt buộc để dùng được khi đang tạo bộ mới; thẻ AI thành dòng thẻ chưa lưu (sửa ở dòng thẻ, bấm Lưu mới `createCards`) như Dán nhiều thẻ, không sửa ngay trong bảng xem trước; gọi Gemini bằng REST, không thêm SDK; model `gemini-3.5-flash-lite`; Gemini lỗi thì hoàn lượt, AI trả sai định dạng thì không hoàn. Hợp đồng API và biến `GEMINI_MODEL` đã sửa ở [backend-trien-khai.md](backend-trien-khai.md), luồng ở [backend.md › AI](backend.md#ai-tạo-thẻ-từ-pdf).
- **Kiểm tra:** `REQUIRE_TEST_POSTGRES=1 npm test` có **207 pass, 0 fail, 0 skip** (Node 22, Docker `postgres:16-alpine`); test mới không gọi Gemini thật. Edge ở 1440px và 375px trên server thật + PostgreSQL tạm: khách bấm nút thấy lời nhắc đăng nhập, không gọi API; PDF 2 trang, PDF 30 trang (tự lấy trang 1–13), sửa khoảng trang, PDF chỉ có ảnh, file không phải PDF, nhắc trùng với bộ đã lưu, Thêm rồi Lưu vào DB. Gọi Gemini thật: 22 thẻ trong khoảng 6 giây; một lần Gemini trả 503 thì báo "AI đang quá tải" và hoàn lượt. Ảnh: `pages/create/screenshots/ai-pdf-1440.jpg`, `ai-pdf-375.jpg`.
- **Tiếp theo:** mở PR; Tiến Phát duyệt vị trí nút và cập nhật [architecture.md](architecture.md) (module `ai.js`, `pdf-text.js`, `checked-table.js` của `pages/create/`, đường `/vendor/pdfjs/`). Nếu muốn bỏ việc `ai.js` đọc thẳng key `nholau-signed-in` thì cần `repo.js` export `isSignedIn()`. BE1 (Docker) phải giữ `node_modules/pdfjs-dist` trong image (`npm ci --omit=dev` vẫn có) và cấp quyền `ai_usage` nếu tạo role sau migration.
- **Vướng mắc:** `gemini-3.5-flash-lite` hay tự sửa chữ trong câu ví dụ (VD 明日 thành 明後日); server bỏ câu ví dụ không có trong PDF nên thẻ vẫn đúng nhưng một số thẻ không có ví dụ. Lỗi `pdf.js` đọc kanji thành bộ thủ Khang Hy (日 → ⽇) ở PDF in từ Chrome đã xử lý trong `pdf-text.js`.

## 2026-12-09 — Đổi hiệu ứng chuyển thẻ Ôn nhanh (S16)

- **Người làm:** Trọng Phát.
- **Đã xong:** sau PR #54, thẻ kế tiếp chỉ bật lên ở đoạn cuối khi thẻ đang học đã được vuốt đi. Lúc lật, còn giữ tay kéo hoặc thả dưới ngưỡng, chỉ hiện thẻ đang học. Hiệu ứng chuyển được bỏ qua khi bật giảm chuyển động.
- **Kiểm tra:** Edge giả lập cảm ứng ở 375px đã kiểm tra lật, kéo ngắn và bật về, vuốt qua ngưỡng, thời điểm thẻ sau bật lên, mặt trước, bộ đếm, hoàn tác và giảm chuyển động. `npm test` trên Node 24 có **172 pass, 0 fail, 8 skip** (PostgreSQL).
- **Tiếp theo:** Tiến Phát review hiệu ứng đã được Trọng Phát duyệt trên bản demo. Còn thử thao tác trên iPhone Safari và Android thật.

## 2026-12-09 — Merge #53, review lại #54; màu Ôn nhanh (L3)

- **Người làm:** Tiến Phát.
- **Đã xong:** approve và merge PR #53 (S15). Review lại PR #54 (S16): đã sửa các ý 1–8.
- **Quyết định:** Ôn nhanh dùng `--deck-peach-ink` cho Chưa nhớ và `--deck-sky-ink` cho Đã nhớ, ngoại lệ của luật "màu bộ thẻ chỉ dùng qua `cover-<màu>`". Ghi ở [design.md › Màu nào dùng ở đâu](design.md#màu-nào-dùng-ở-đâu).
- **Tiếp theo:** Trọng Phát cập nhật #54 từ `main`, sửa conflict ở `docs/process.md` và `docs/tasks.md`; thử trên iPhone Safari và Android thật.
## 2026-12-09 — Sửa review Ôn nhanh (S16, PR #54)

- **Người làm:** Trọng Phát.
- **Đã xong:** sửa cả 6 yêu cầu bắt buộc của Tiến Phát: hai mặt và thẻ xem trước theo `deck.direction`; dùng Chưa nhớ / Đã nhớ ở toàn bộ giao diện; dùng màu đậm đào/trời trong token sẵn có, không còn `--state-*`; nhãn Mặt trước / Mặt sau; câu phụ đúng “Ôn nhanh · Kết quả không được lưu, lịch ôn không đổi”; chặn click dư tối đa 500ms, không chặn `detail=0` của Enter/trợ năng. Dùng trực tiếp `meaning`, bỏ lớp ánh xạ `definition`, thêm Esc thoát và trả focus. S16 chuyển xuống sau S14; đồng bộ main hiện tại và giữ cả nhật ký của Tiến Phát khi xử lý conflict.
- **Kiểm tra:** 5 test state/cử chỉ qua, gồm thời gian giả lập và Enter/trợ năng. Node 24: **166 pass, 0 fail, 8 skip** (DB cần Docker/PostgreSQL). Edge: **68 kiểm tra cảm ứng + 21 kiểm tra biên cũ qua** với nhãn mới; **44 kiểm tra review qua** ở 375/1366px, gồm bộ 挨拶 chiều Việt→Nhật với `?seed`, thẻ sau xem trước, cả hai mặt/nhãn, màu riêng, Esc trả focus, Enter ngay sau kéo và click sau khi hủy quá 500ms. Ảnh `review-stack-*` và `stack-*` đã cập nhật.
- **Cập nhật:** đồng bộ `main` sau khi #53 merge, giữ cả hai mục nhật ký và xếp các dòng S14, S15, S16 theo thứ tự trong bảng việc.
- **Kiểm tra sau khi đồng bộ:** `npm test` trên Node 24 có **172 pass, 0 fail, 8 skip** (PostgreSQL). Edge qua lại 68 kiểm tra cảm ứng và 44 kiểm tra review, gồm kéo theo tay, bay ra, bật về, lật thẻ và Esc trả focus.
- **Tiếp theo:** thử kéo, bay ra, bật về và lật thẻ trên iPhone Safari và Android thật, rồi ghi kết quả vào mục Kiểm tra của #54.

## 2026-12-09 — Sửa review vuốt chuyển thẻ (S15, PR #53)

- **Người làm:** Trọng Phát.
- **Đã xong:** chặn click dư tối đa 500ms sau vuốt/hủy, không giữ cờ vô hạn. Click `detail=0` của Enter/trợ năng không bị chặn, kể cả trong cửa sổ này. Có test với thời gian giả lập cho hạn 500ms và Enter/trợ năng; chuyển S15 xuống sau S14 trong bảng việc. Đồng bộ quyết định Ôn nhanh mới từ main, giữ cả hai nhật ký khi giải quyết conflict.
- **Kiểm tra:** Node 24, `npm ci`/`npm test`: **167 pass, 0 fail, 8 skip** (DB cần Docker/PostgreSQL); 6 test cử chỉ qua. Edge 375px thử đúng cách tái hiện Tiến Phát: Enter ngay sau vuốt, click sau 510ms và click `detail=0` đều lật ngay.
- **Tiếp theo:** Tiến Phát review/merge #53 trước; #54 sẽ cập nhật main sau khi #53 merge. Chưa có thiết bị iPhone/Android thật để ghi kết quả, không thay bằng kết quả giả lập.

## 2026-12-09 — Review PR #53, #54; chốt chế độ Ôn nhanh (L3)

- **Người làm:** Tiến Phát.
- **Đã xong:** review và yêu cầu sửa PR #53 (S15, vuốt chuyển thẻ) và PR #54 (S16, ôn nhanh bằng chồng thẻ). Cả hai: Enter / trình đọc màn hình bị nuốt sau khi vuốt (`suppressClick` không tự tắt). #54 thêm: không theo chiều học của bộ, chữ và màu trùng trạng thái thẻ SM-2.
- **Quyết định:** giữ chế độ Ôn nhanh, không tính vào lịch ôn; hai nhóm gọi là Chưa nhớ / Đã nhớ. Chi tiết ở [product.md › Ôn nhanh](product.md#ôn-nhanh).
- **Tiếp theo:** Trọng Phát sửa #53 rồi #54; merge #53 trước, #54 cập nhật từ `main` sau đó.

## 2026-12-08 — Ôn nhanh bằng chồng thẻ độc lập (S16)

- **Người làm:** Trọng Phát.
- **Đã xong:** nhánh `feature/study-card-stack` từ `main`. Người dùng chốt đây là chế độ riêng, giữ SM-2. Trong màn chọn bộ có nút “Ôn nhanh · Chồng thẻ”; đọc `getDeck()` / `getCards()` rồi ánh xạ `meaning` thành `definition`. Phân loại chỉ giữ trong lượt ôn đang mở, không ghi thẻ hoặc lịch sử ôn.
- **Tương tác:** chạm lật quanh trục Y 300ms; kéo theo tay qua requestAnimationFrame, nghiêng tối đa 10°, viền/nhãn cam Đang học bên trái và xanh Đã biết bên phải đậm theo khoảng kéo. Quá 30% chiều rộng hoặc vuốt nhanh thì bay ra; chưa đủ ngưỡng hoặc hủy thì spring về giữa. Thẻ kế phía sau phóng lên; thẻ mới luôn mặt trước. Khóa trong lúc bay/undo để một thao tác chỉ phân loại một thẻ. Có tiến độ, 2 bộ đếm, undo cả ở tổng kết, ôn lại nhóm đang học và học lại toàn bộ, nút/phím thay thế và giảm chuyển động. Dùng transform/opacity cho animation, không thêm thư viện.
- **Kiểm tra:** 3 test state với mẫu `{ id, term, definition }` qua. Node 24, `npm ci` / `npm test`: **164 pass, 0 fail, 8 skip** (DB cần Docker/PostgreSQL). Edge CDP Touch: **68 kiểm tra qua** ở 360/375/390/430px, gồm kéo live/nhãn, spring, ngưỡng/vận tốc, hủy, thẻ mới mặt trước, undo, tổng kết/lặp vòng, bấm nhanh và kiểm tra dữ liệu SM-2 không đổi. **21 kiểm tra bổ sung qua** ở 320px, PC 1366px và ngang 812×375: nội dung dài, chuỗi HTML chỉ là chữ, bàn phím, phóng chữ 200%, giảm chuyển động, bộ trống và màn SM-2 cũ. Ảnh `pages/study/screenshots/stack-*`.
- **Tiếp theo:** Tiến Phát review S16. Chưa đo 60fps trên điện thoại thật hoặc thử Safari; trên web phần kéo chạy JS theo frame, animation transform/opacity giao cho trình duyệt. Lượt ôn nhanh chưa lưu qua tải lại trang theo phạm vi đã chốt.

## 2026-12-04 — Vuốt chuyển flashcard trên cảm ứng (S15)

- **Người làm:** Trọng Phát.
- **Đã xong:** nhánh `feature/study-swipe` từ `main` sau PR #52. Vuốt trái/phải gọi lại `moveCard` và hiệu ứng trượt/nghiêng S8; giữ giới hạn hai đầu, khóa khi đang lưu/lỗi và giảm chuyển động. Pointer Events chỉ nhận cảm ứng, vuốt ngang đủ 48px và rõ hướng; chặn click phát sinh sau vuốt để không lật nhầm, bỏ qua nhiều ngón/hủy thao tác. `touch-action: pan-y pinch-zoom` giữ cuộn dọc và phóng bằng hai ngón. Có lời nhắc vuốt trên thiết bị cảm ứng, giữ nút/phím thay thế.
- **Kiểm tra:** thêm 4 test trong `pages/study/swipe.test.js`, đều qua. `npm ci` và `npm test` trên Node 24.23.0: **165 pass, 0 fail, 8 skip** (test DB cần Docker/PostgreSQL, máy này chưa có). Edge qua CDP Touch: **37 kiểm tra qua** ở 360/375/390/430px, gồm vuốt hai chiều/hai đầu, chạm lật, vuốt từ mặt sau, cuộn dọc với ví dụ dài, giảm chuyển động; click/Space desktop vẫn đúng. Ảnh `pages/study/screenshots/swipe-*.jpg`.
- **Tiếp theo:** Tiến Phát review S15. Chưa thử Safari hoặc điện thoại thật; không thay đổi luồng lưu/chấm điểm.

## 2026-11-30 — Trạng thái tải và lỗi mạng ở Trang chủ (BE8)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `feature/home-trang-thai-mang` từ `main` sau PR #51, chỉ sửa `pages/home/home.js`. Trang chủ đã có sẵn khung lỗi có nút "Thử lại"; nay bổ sung 4 điểm:
  - Bấm "Thử lại" thì khung lỗi đổi thành "Đang cập nhật tiến độ học tập…" (lần đầu là "Đang tải…"), nút biến mất nên không bấm lặp được. Lỗi lần nữa thì focus về nút "Thử lại".
  - Trình duyệt có mạng lại (sự kiện `online`) thì tự tải lại.
  - Hết phiên (`AuthError`): nút đổi thành "Tải lại trang" để vào chế độ khách, và ngừng tự tải mỗi phút (trước đây vẫn gọi API).
  - Tải ngầm (mỗi phút, đổi tab) bị lỗi thì báo lỗi nhưng giữ số liệu cũ và không giật focus.
- **Sổ sách:** `tasks.md` sửa trạng thái BE6, BE7 (đã merge PR #50, #51) và BE8 Học (đã merge PR #47).
- **Kiểm tra:** `npm test`: 161 pass, 0 fail, 8 skip (test DB bỏ qua vì máy không chạy Docker/PostgreSQL; lần này không sửa `core/`). Trình duyệt, `python -m http.server`, giả lập chế độ đăng nhập bằng cách thay `fetch` trong trang: mất mạng thì báo "Không kết nối được máy chủ…", 3 bìa bộ vẫn hiện; mạng chậm 1,2 s thì thấy "Đang cập nhật…", không có nút, lần tải chen ngang bị bỏ qua (5 lần gọi API, bằng đúng một lần tải); `401` thì có nút "Tải lại trang", sau đó `online`/đổi tab không gọi API nữa, bấm nút thì vào lại chế độ khách; có mạng lại thì khung lỗi tự ẩn. 375px không cuộn ngang. `?seed`, `?reset` chạy như cũ. Chưa có bước "lần đầu mở trang đã lỗi" trên server thật (server tĩnh trả 404 cho `/api/me` nên luôn về chế độ khách), nhánh đó dùng chung code, chỉ khác chữ.
- **Tiếp theo:** thử lại trên `localhost:3000` với Node + PostgreSQL (tắt DB giữa chừng); Tấn Phát, Thuận Phát làm BE8 cho Album, Tạo thẻ.

## 2026-11-29 — Đưa dữ liệu khách lên tài khoản (BE7)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `core/dua-du-lieu-khach` từ `main` sau PR #49, PR #51. `core/guest-upload.js` (mới): ngay sau đăng nhập, nếu máy có dữ liệu khách thì hỏi "Bạn đang có dữ liệu trên máy. Đưa lên tài khoản?" kèm số bộ thẻ, thẻ, lượt ôn; đưa lên thì gửi bộ → thẻ → lượt ôn, xong hết thì xóa khỏi máy, lỗi thì báo trong hộp thoại và cho "Thử lại". `core/storage.js` thêm `readGuestData`, `uploadGuestData` (chia batch theo 1000 bản ghi và dưới 2 MB), `removeGuestData`, không phụ thuộc chế độ đã nhớ. `core/account.js` đăng ký bằng `onSignIn()`. Không sửa `server/`, `db/`, `pages/`.
- **Quyết định (người dùng chốt, ghi ở product.md):** đưa lên xong thì xóa dữ liệu trên máy; bấm "Không" thì lần đăng nhập sau hỏi lại; bản ghi không hợp lệ bị bỏ qua và báo số lượng; `?seed` đưa lên như dữ liệu thường.
- **Tìm thấy khi làm:** (1) server trả `404` cho **cả batch** (rollback) khi có id đã thuộc tài khoản khác, nên không ghi chéo được; xóa dữ liệu khỏi máy sau khi đưa lên tránh được trường hợp này. (2) `?seed` sinh mốc thời gian lẻ (VD `reviewedAt` `…810.64`) mà server chỉ nhận số nguyên ms: `prepareGuestData` làm tròn, nếu không thì hơn nửa dữ liệu mẫu bị bỏ.
- **Kiểm tra:** Docker PostgreSQL 16, `npm ci` và `REQUIRE_TEST_POSTGRES=1 npm test`: **176 pass, 0 fail, 0 skip** (thêm `tests/guest-upload.test.js` fetch giả: thứ tự, chia batch theo số lượng và kích thước, lỗi giữa chừng rồi thử lại; `tests/api/guest-upload.test.js` trên DB thật: gửi 2 lần không nhân đôi, server có tiến độ mới hơn thì giữ, user B không ghi chéo dữ liệu của A). `localhost:3000` (Node + PostgreSQL): khách `?seed` + 1 bộ tự tạo, học 2 thẻ → đưa lên tài khoản thử A: DB 4 bộ / 45 thẻ / 275 lượt ôn, khớp Trang chủ và Album ở chế độ đăng nhập, localStorage trống. Tài khoản thử B, giả lập mất mạng ở batch thẻ: báo lỗi, DB dở 3 bộ / 0 thẻ, máy còn đủ; "Thử lại" → 3 / 42 / 279, không nhân đôi. 375px không cuộn ngang, có dòng "Bỏ qua 1 thẻ không hợp lệ"; "Không" giữ dữ liệu; Console không lỗi; khách không gọi `/api/`, `?reset` chạy như cũ.
- **Tiếp theo:** bấm nút Google thật bằng Chrome trên `localhost:3000` (lần này Chrome extension không kết nối, nên phiên thử tạo bằng `signSession` và gọi thẳng `offerGuestUpload()`, đúng hàm `onSignIn` chạy); Tiến Phát review PR.

## 2026-11-29 — Làm rõ dải màu thẻ theo review PR #49 (S14)

- **Người làm:** Trọng Phát.
- **Đã xong:** đồng bộ commit ghép BE6 của Tiến Phát; đổi một dòng CSS dải đầu thẻ từ `--cover-bg` sang `--cover-ink`, áp dụng cho cả hai mặt và mọi bộ. Cập nhật ảnh PC/mobile trong PR #49.
- **Kiểm tra:** Edge, 18 trường hợp (6 màu × 375/1366/2560px): dải cả hai mặt trùng màu đậm cạnh tên bộ, không tràn ngang; màu đào ra `rgb(122, 64, 31)` theo yêu cầu review. Không chạy lại toàn bộ `npm test` vì chỉ đổi màu CSS; chưa thử điện thoại thật.
- **Tiếp theo:** Tiến Phát review lại PR #49.

## 2026-11-28 — Giao diện Học ưu tiên mobile và màu bộ (S14)

- **Điều chỉnh theo người dùng:** câu ví dụ căn giữa trên cả PC/mobile. Edge: câu ngắn và dài ở 375, 1366, 2560px đều căn giữa và không tràn ngang; cập nhật ảnh mặt sau trong PR #49.
- **Người làm:** Trọng Phát.
- **Đã xong:** nhánh `feature/study-mobile-design` từ `main` sau PR #47, theo đề xuất người dùng đã duyệt. Mobile gộp tiêu đề/Thoát và chiều học/bộ đếm thành hai hàng, bỏ khung bộ đếm và khung chấm dư thừa; giữ 4 nút chấm luôn hiện, ≥48px và khoảng tránh thanh điều hướng. Chữ Nhật 40–48px, nghĩa Việt 24–28px, furigana 16–18px, ví dụ 18–20px theo token hiện có. Câu dài được xuống dòng và cuộn trang để đọc đủ.
- **Màu và cấu trúc:** lấy 6 màu từ `deck.color` bằng class `cover-*` có sẵn cho chấm cạnh tên và dải đầu thẻ. Hai mặt trắng, chữ đậm; màu 4 nút đánh giá cố định. Ví dụ gắn `lang="ja"`; gợi ý Space dành cho desktop, mobile hiện lời nhắc chạm. Chỉ sửa `pages/study/` và tài liệu tiến độ, không đổi token chung hoặc luồng dữ liệu.
- **Kiểm tra:** Node 24 + PostgreSQL 16, `npm ci` và `npm test`: **150 pass, 0 fail, 0 skip**. Edge headless: **35 kiểm tra thiết kế qua**, các chiều rộng 320/360/375/390/430/768/1366/1920/2560 và ngang 812×375; cả hai mặt, 6 màu bộ, 2 chiều học và tải lại, ví dụ dài, chữ phóng 200%, giảm chuyển động. Không cuộn ngang; ở 375×812 với nội dung ngắn thấy thẻ và 4 nút trên thanh điều hướng. **36 kiểm tra hồi quy BE8 qua**, gồm chậm/mất mạng, lỗi 409/401, xóa thẻ/bộ và retry; thử riêng đủ 4 tooltip/phím 1–4 lưu đúng mức đánh giá. Ảnh `pages/study/screenshots/design-*`.
- **Tiếp theo:** Tiến Phát review S14. Chưa thử Safari hoặc điện thoại thật; câu ví dụ dài/chữ phóng lớn có thể cần cuộn trang theo thiết kế.
## 2026-11-29 — Thử đăng nhập Google thật trên localhost (BE6)

- **Người làm:** Tiến Phát.
- **Đã xong:** thử PR #50 với OAuth client ID của Tấn Phát trên `http://localhost:3000` (server Node + PostgreSQL 16 trong Docker), bằng Chrome. Bảng "Tài khoản" hiện nút "Đăng nhập bằng Google", Console không lỗi. Đăng nhập xong thì server tạo user có `google_sub` và avatar, trang tải lại, nút thành avatar, bảng có tên, email, "Đăng xuất". Đăng xuất đưa trang về khách, `nholau-signed-in` là `null`.
- **Tiếp theo:** thử lại trên domain thật sau BE9 (thêm origin domain vào OAuth client) rồi đánh BE6 Xong; BE7 nối vào `onSignIn()`.
- **Vướng mắc:** khung trình duyệt trong app Claude không mở được popup Google, phải thử bằng Chrome.

## 2026-11-28 — Nút đăng nhập/đăng xuất Google (BE6)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `core/dang-nhap-google`, PR #50.
  - `core/account.js` (mới): nút "Tài khoản" ở cột điều hướng, `startPage()` tự gọi nên không sửa JS trang nào. Khách bấm nút thì mở bảng, tải client ID và script Google, vẽ nút "Đăng nhập bằng Google"; Google trả `credential` → `POST /api/auth/google` → `rememberSignedIn(true)` → tải lại trang. Đã đăng nhập: avatar + tên trên nút, bảng có email và nút "Đăng xuất" (`POST /api/auth/logout` → `rememberSignedIn(false)` → `disableAutoSelect()` → tải lại). Tên, email, avatar dựng bằng `h()`; avatar chỉ nhận `https:`, `referrerpolicy="no-referrer"`, ảnh lỗi thì hiện chữ cái đầu. Có `onSignIn(fn)` để BE7 nối vào sau đăng nhập.
  - 4 file HTML: thêm nút `rail-account` và `account-panel` sau nút furigana. `styles/base.css`: CSS nút và bảng; điện thoại thành ô thứ 6 trên thanh tab.
  - `server/routes/auth.js`: thêm `GET /api/auth/config` trả `{ googleClientId }` từ `.env`, thiếu thì `503` (file của Tấn Phát, Tiến Phát chốt cách này).
  - Test: `tests/account.test.js` (fetch giả, không gọi Google), thêm test `GET /api/auth/config` trong `tests/api/auth.test.js`.
- **Quyết định:** client ID lấy từ `GET /api/auth/config`; nút tài khoản ở 375px là ô thứ 6 trên thanh tab; script Google chỉ tải khi mở bảng đăng nhập hoặc bấm Đăng xuất. Ghi ở architecture.md, design.md, backend-trien-khai.md.
- **Kiểm tra:** `REQUIRE_TEST_POSTGRES=1 npm test` (Docker, PostgreSQL 16): **162 pass, 0 fail, 0 skip**. `python -m http.server`: khách không có request `/api/` hay tới Google, `?seed` chạy như cũ; bấm "Tài khoản" thì báo cần máy chủ Node (Console có dòng 404 của trình duyệt sau khi bấm). Server Node + PostgreSQL trong Docker, phiên thử tạo bằng `signSession`: đã đăng nhập thì dữ liệu đọc từ `/api/*`, nút và bảng đúng ở 1440px, 375px, 320px, không cuộn ngang; Đăng xuất xóa cookie và dấu, trang về khách không gọi `/api`. Ở 320px nhãn "Trang chủ", "Tài khoản" bị cắt "…".
- **Tiếp theo:** thử đăng nhập Google thật trên `localhost:3000` (cần `GOOGLE_CLIENT_ID` có origin `http://localhost:3000`), BE7 nối vào `onSignIn()`.
- **Vướng mắc:** chưa thử được nút Google thật vì máy chưa có OAuth client ID. Domain thật chưa có (BE1, BE9 chưa xong), nên BE6 chưa đánh Xong.

## 2026-11-27 — Sửa theo review PR #47 (BE8)

- **Người làm:** Trọng Phát.
- **Đã xong:** đọc lại AGENTS và quy ước dự án, đồng bộ commit `fd0c2b3` của nhánh PR (đã chứa B6). Sửa đủ 4 góp ý của Tiến Phát: mất thẻ khi chấm/hoàn tác thì tự đọc lại hàng đợi, giữ phiên và thống kê; mất bộ thì về màn chọn bộ và bỏ nút thử lại; truyền cờ `write` riêng thay vì so chữ thông báo; phân biệt yêu cầu chưa rõ kết quả với thao tác đã được xác nhận lưu trước khi lỗi tải hàng đợi.
- **Cấu trúc:** tách màn chọn bộ và phím tắt thành module trong `pages/study/`; phần tạo nút chấm đặt trong `queue-view.js`, `study.js` còn dưới 300 dòng. Không đổi core/server hoặc quy tắc dữ liệu.
- **Kiểm tra:** Node 24 + PostgreSQL 16, `npm ci` và `npm test`: **150 pass, 0 fail, 0 skip**. Edge 1440×1000 và 375×812: **36 kiểm tra qua**, gồm xóa thẻ từ nơi khác khi chấm/undo, giữ tổng số thẻ đã học, xóa bộ lúc mở hoặc trong phiên, xác nhận đã lưu khi lỗi đọc sau review/undo; vẫn khóa phím/nút và retry không gửi lại POST. Chế độ khách `?seed`/`?reset` vẫn chạy; ảnh bổ sung `be8-*-deleted-card.jpg`, `be8-*-deleted-deck.jpg`.
- **Tiếp theo:** Tiến Phát review lại PR #47. Các lần sau tách PR theo mã task như góp ý, không gộp việc S3 mới vào BE8.

## 2026-11-27 — Gợi ý phím tắt trên nút chấm (S3)

- **Người làm:** Trọng Phát.
- **Đã xong:** thêm tooltip khi rê chuột lên từng nút: “Nhấn phím 1 để chọn Lại”, 2 → Khó, 3 → Tốt, 4 → Dễ. Giữ xử lý phím 1–4 đang có, bao gồm khóa khi đang gửi hoặc lỗi mạng.
- **Kiểm tra:** Edge, lật mặt sau rồi rê chuột và nhấn từng phím 1–4: đủ 4 tooltip đúng và 4 lượt ôn lưu đúng rating, không cần click nút. Thay đổi bổ sung trong PR #47.
- **Tiếp theo:** Tiến Phát review PR #47.

## 2026-11-27 — Trạng thái tải và lỗi mạng ở trang Học (BE8)

- **Người làm:** Trọng Phát.
- **Đã xong:** nhánh `feature/study-network` từ `main` mới nhất. Hiện trạng thái tải bộ/thẻ, lưu lượt chấm, hoàn tác và lưu chiều học; có `aria-busy` và thông báo trạng thái. Khóa nút chấm, lật/chuyển thẻ, đổi chiều và hoàn tác cùng phím tắt trong lúc gửi. Tách feedback và phần trình bày hàng đợi vào module riêng trong `pages/study/`.
- **Lỗi và thử lại:** giữ thẻ khi lỗi, khóa thao tác tới khi đọc lại dữ liệu thành công. Nút thử lại chỉ đọc hàng đợi, không tự gửi lại lượt chấm/hoàn tác; lỗi mạng sau ghi nhắc yêu cầu có thể đã lưu. Lỗi 409 hiện thông báo từ core; hết phiên yêu cầu tải lại trang. Giữ thẻ vừa hoàn tác nếu server đã lưu nhưng lần tải hàng đợi tiếp theo bị lỗi.
- **Kiểm tra:** `npm ci`; `npm test` bằng Node 24.22.3 + PostgreSQL 16: **147 pass, 0 fail, 0 skip**. Edge headless 1440×1000 và 375×812: **22 kiểm tra qua** với API giả lập chậm/mất mạng/409/401, bấm phím liên tục chỉ gửi 1 POST, retry không gửi lại POST, lưu hoặc undo thành công rồi lỗi đọc vẫn phục hồi đúng; không lỗi JS ngoài lỗi mạng HTTP cố ý; không cuộn ngang, nút chấm ≥48px. Chế độ khách thật với `?seed`/`?reset` vẫn chạy. Ảnh `pages/study/screenshots/be8-*`.
- **Tiếp theo:** Tiến Phát review phần Học của BE8; các trang khác theo người phụ trách. BE14 vẫn còn bước kiểm tra Docker sau BE1; lỗi B6 thuộc Tấn Phát, không sửa trong PR này.
## 2026-11-27 — Giữ phiên khi máy chủ chưa xác thực được (B6)

- **Người làm:** Tấn Phát (Banana).
- **Đã xong:** nhánh `fix/b6-auth-server-error`. Sửa `requireAuth`, kiểm tra khóa HS256 và miền giá trị `tv`. Cập nhật hợp đồng lỗi ở `backend-trien-khai.md` và test cả API lẫn dấu đăng nhập của frontend.
- **Quyết định:** trả 401 khi thiếu phiên hoặc có bằng chứng phiên vô hiệu. Khi cấu hình, bộ xác minh hoặc PostgreSQL lỗi, chặn request bằng 503 để trình duyệt giữ dấu cho lần thử sau.
- **Kiểm tra:** trên code cũ, thiếu khóa, DB từ chối kết nối và thu quyền `SELECT` đều trả nhầm 401. Vòng phản biện phát hiện thêm khóa PEM, lỗi nội bộ của bộ xác minh và `tv` vượt kiểu `INT`. Sau khi sửa, `npm test` và `REQUIRE_TEST_POSTGRES=1 npm test` đều đạt 150/150 trên Node 24.22.1, PostgreSQL 16.16. Chromium 156 giữ dấu qua lần tải lại khi ngắt TCP, dùng lại cùng cookie khi DB phục hồi và xóa dấu sau khi thu hồi phiên.
- **Tiếp theo:** Tiến Phát review B6. Luồng giao diện đăng nhập thuộc BE6.

## 2026-11-26 — Ghi lỗi B6 cho Tấn Phát

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/ghi-loi-b6`, chỉ `docs/tasks.md`. Thêm bảng "Lỗi đang mở" với B6 (`requireAuth` trả 401 khi PostgreSQL lỗi, tìm khi làm BE5), giao Tấn Phát. Sửa trạng thái BE5 thành "PR #45".
- **Tiếp theo:** Tấn Phát sửa B6; Tiến Phát làm BE6.

## 2026-11-26 — storage.js 2 chế độ (BE5)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `core/storage-2-che-do`.
  - `core/storage.js`: chế độ khách (localStorage, như cũ) và chế độ đăng nhập (`fetch` tới `/api`, đường dẫn tính từ vị trí file nên chạy ở mọi trang). Thêm `session()`, `isSignedIn()`, `rememberSignedIn()`; `put` nhận `{ expectedUpdatedAt }`; `list` nhận bộ lọc `deckId` / `from` / `to`; 3 thao tác nhiều bước `review`, `undoReview`, `removeDeck` gọi route transaction của server. Lỗi HTTP đổi thành `ValidationError`, `NotFoundError`, `ConflictError`, `AuthError`, `NetworkError` (3 lớp sau mới, trong `core/models.js`).
  - `core/repo.js`: `updateDeck`, `updateCard`, `resetCard` gửi `expectedUpdatedAt`; `reviewCard` / `undo` / `deleteDeck` dùng 3 thao tác trên; `getCards`, `getReviewLogs` truyền bộ lọc xuống. `reviewCard` đặt `updatedAt = max(now, updatedAt cũ + 1)` để đồng hồ máy chậm hơn server không bị 409 oan.
  - `dev/dev.js`, `core/seed.js`, `core/migrate.js`: đã đăng nhập thì `?seed` / `?reset` bị bỏ qua (cảnh báo Console, bỏ tham số khỏi URL), `seedDemoData()` ném lỗi, `migrateCards()` không chạy.
  - Test: `tests/storage-api.test.js` (fetch giả), `tests/api/repo-api.test.js` (`repo.js` → Express → PostgreSQL, 2 user, 409, chấm/hoàn tác, xóa bộ giữ lượt ôn).
  - Tài liệu: `architecture.md`, `backend.md`, `backend-trien-khai.md`.
- **Quyết định:** chỉ hỏi `GET /api/me` khi trình duyệt có dấu `nholau-signed-in` (BE6 ghi sau khi đăng nhập). Hỏi mọi lần thì khách luôn nhận 401 (server Node) hoặc 404 (`python -m http.server`), Chrome ghi thành lỗi đỏ trong Console ở mọi trang. Mất dấu chỉ làm app coi là khách tới khi đăng nhập lại.
- **Kiểm tra:** `npm test` (Docker chạy) 147 test, 147 pass. Trình duyệt, khách trên `python -m http.server` và server Node: `?seed`, 4 trang, `?reset` chạy như cũ, không có request `/api/`, Console không lỗi. Đã đăng nhập (server Node + PostgreSQL 16 trong Docker, cookie phiên tự ký cho user thử): `?reset` bị chặn, localStorage của khách còn nguyên; tạo bộ 2 thẻ ở Tạo thẻ lưu lên DB; Học chấm Tốt → DB có 1 lượt ôn, `Z` hoàn tác → mất lượt ôn, `reps` về 0; Album hiện đúng bộ; xóa cookie → 1 lỗi 401, app về khách và xóa dấu.
- **Tiếp theo:** BE6 (nút đăng nhập/đăng xuất, gọi `rememberSignedIn`), rồi BE7, BE8.
- **Vướng mắc:** `server/auth/middleware.js` (Tấn Phát) trả 401 cả khi PostgreSQL lỗi, nên đã đăng nhập mà DB sập thì app báo "Phiên đăng nhập đã hết hạn" thay vì lỗi máy chủ. Nên đổi thành 500/503 ở nhánh `catch`.

## 2026-11-26 — Dọn bảng việc sau khi merge L16, L17; dời BE1 về cuối

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `core/storage-2-che-do`. Bỏ 2 dòng L16, L17 bị lặp do merge PR #43 và #44 trong bảng backend ở `tasks.md` (giữ dòng **Xong**). Kiểm tra lại L17: `gh api repos/ngphat516/Nihongo-Flashcard --jq '.security_and_analysis'` vẫn trả `secret_scanning` và `secret_scanning_push_protection` là `enabled`.
- **Quyết định:** BE1 (Docker) dời về cuối. BE5–BE8 nối frontend chạy được với Node + PostgreSQL trên máy. Làm sau BE1: BE9, bước chạy lại trên Docker của BE14, BE11. Cần chừa vài ngày trước hạn nộp cho BE1 + BE9.
- **Tiếp theo:** BE5.

## 2026-11-26 — Bật Secret scanning và Push protection (L17)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/l17-secret-scanning`, chỉ `docs/`. Bật bằng `gh api -X PATCH repos/ngphat516/Nihongo-Flashcard` (tài khoản admin `ngphat516`) với `secret_scanning` và `secret_scanning_push_protection` là `enabled`.
- **Kiểm tra:** `gh api repos/ngphat516/Nihongo-Flashcard --jq '.security_and_analysis'` trả `secret_scanning` và `secret_scanning_push_protection` cùng `"status": "enabled"` (đọc trước khi PATCH thì cả hai đã bật sẵn; PATCH giữ nguyên). `.gitignore` có `.env`, `.env.*`, `!.env.example` (PR #41); `git ls-files | grep -i '\.env'` không ra file nào.
- **Tiếp theo:** L16 (bỏ `jlpt`), rồi BE5.

## 2026-11-26 — Bỏ trường jlpt (L16)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `core/bo-jlpt`.
  - `core/models.js`: bỏ `JLPT_LEVELS`, `jlpt` trong typedef `Card`, `CARD_FIELDS`, `makeCard`, `validateCard`. Gửi `jlpt` vào `createCard`, `createCards`, `updateCard` thì bị bỏ qua, không lỗi.
  - `core/migrate.js`: thẻ còn trường `jlpt` (tạo từ L6 đến trước L16) được chuyển một lần: xóa `jlpt`, giữ nội dung và tiến độ. `needsUpgrade` thêm `'jlpt' in card`, nếu không thẻ dạng L6 sẽ giữ `jlpt` mãi trong localStorage.
  - `core/repo.js`, `pages/album/album.js`: chỉ sửa chú thích.
  - `server/validate.js`: bỏ đoạn tạm `validateCard({ ...item, jlpt: '' })`, gọi thẳng `validateCard(item)`.
  - `tests/repo.test.js`, `tests/scheduler.test.js`: bỏ `jlpt` khỏi thẻ mẫu; test "gửi `jlpt` thì bị bỏ qua"; test migrate thẻ dạng L6.
  - Tài liệu: `product.md`, `architecture.md`.
- **Quyết định:** không làm `validateReviewLog` ở client: server đã tự kiểm tra lượt ôn trong `server/validate.js`, BE5 không cần.
- **Kiểm tra:** `npm test` 124 test, 119 pass, 0 fail, 5 skip (bỏ qua test DB); `REQUIRE_TEST_POSTGRES=1 npm test` với Docker `postgres:16-alpine`: 131 test, 131 pass, 0 fail, 0 skip. Trình duyệt: gán `jlpt: 'N5'` cho 5 thẻ trong localStorage, mở Album thì cả 5 thẻ mất `jlpt`; tạo, sửa thẻ và nhập file JSON có `jlpt` đều lưu thẻ không có `jlpt`; 4 trang với `?seed` và sau `?reset` ở 1440px, 375px không cuộn ngang, Console không lỗi.
- **Tiếp theo:** BE5 (`storage.js` 2 chế độ).

## 2026-11-25 — Gom việc backend về một bảng

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/gom-bang-backend`, chỉ `docs/`. Trong [tasks.md](tasks.md#bảng-việc-backend-và-ai), 4 bảng theo vai và mục "Backend đợt đầu" ở Đã xong gộp thành **một bảng** có cột Ai, xếp theo GĐ, giữ cả việc đã xong (Trạng thái **Xong** kèm số PR). Dòng "Xong khi" gom thành một danh sách dưới bảng. L16, L17 chỉ còn ở bảng này, bỏ khỏi bảng "Việc đang mở" cho khỏi trùng.
- **Quyết định:** riêng bảng backend và AI giữ việc đã xong trong bảng, không chuyển xuống Đã xong, để tìm một chỗ là thấy hết.
- **Tiếp theo:** như mục dưới: Thuận Phát BE1, Tiến Phát L16, L17, BE5.

## 2026-11-25 — Chốt GĐ0, đồng bộ bảng việc theo 4 vai (GĐ0)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/dong-bo-tasks-gd0`, chỉ tài liệu, `.github/` và `.gitignore`, không sửa code.
  - [tasks.md](tasks.md#backend-và-ai): bỏ mục tạm "Triển khai API theo phân công 4 vai", bảng BE/AI và mục chi tiết chia theo ngày 2026-11-22; viết lại phần Backend và AI theo 4 vai của [backend-trien-khai.md](backend-trien-khai.md) (sơ đồ thứ tự có mã task, bảng 4 vai, mỗi vai một bảng việc và dòng "Xong khi"). Thêm mã BE12 (DB), BE13 (khung Express), BE14 (test 2 user trên DB thật), L17 (Secret scanning). Việc đã xong chuyển xuống Đã xong.
  - [backend.md](backend.md): Tech stack đổi Express 5, `pg`, đăng nhập, migration sang Đã chốt, thêm dòng Node.js 24 và Chế độ khách; Hợp đồng chung trỏ sang bản đầy đủ ở mục 2 của backend-trien-khai.md; Chưa chốt chỉ còn hạn nộp và vị trí giao diện AI. `backend-trien-khai.md` ghi đã chốt, gắn mã task vào mục 4 và 5. `product.md`, `AGENTS.md` (`api/` → `server/`, thêm backend-trien-khai.md) sửa theo.
  - `.gitignore` thêm `.env`, `.env.*`, `!.env.example`, `backups/`, `docker-compose.override.yml`. Theo PR #35 file này của Thuận Phát, nhưng server đã đọc `JWT_SECRET`, `DATABASE_URL`, `GOOGLE_CLIENT_ID` từ biến môi trường nên Tiến Phát làm luôn. Đã kiểm tra `git ls-files`: chưa có file `.env` nào trong repo.
  - `.github/CODEOWNERS`: phần Backend gắn reviewer theo 4 vai (mục 2.1); `server/errors.js`, `server/validate.js` giao Trọng Phát (người viết).
  - Sắp lại các mục 2026-11-24 và 2026-11-25 bên dưới cho đúng "mới nhất ở trên", không sửa chữ bên trong.
- **Quyết định (GĐ0, Tiến Phát, 2026-11-25):**
  1. Chia việc y như [backend-trien-khai.md](backend-trien-khai.md) (PR #35): đúng 4 vai, phạm vi file, lộ trình. Thay cho cách chia ngày 2026-11-22. Không đổi người làm, không chuyển việc sang GĐ khác.
  2. Đã chốt: Express 5, `pg` + SQL có tham số, Google OAuth + JWT `HS256` trong cookie `nholau_session`, migration SQL đánh số + `db/migrate.js`, Node.js 24. Chế độ khách: giữ localStorage; đăng nhập lần đầu mà máy có dữ liệu thì hỏi "Đưa dữ liệu trên máy lên tài khoản?".
  3. Còn chưa chốt: hạn nộp phần backend; vị trí giao diện AI (chốt sau AI3, AI4).
- **Trạng thái thật** (kiểm tra ở `084b3b7`):
  - PR #36 (Tấn Phát): `001_init.sql`, `db/migrate.js`, `server/db/pool.js`, `server/auth/*`, `server/routes/auth.js`. Đã merge.
  - PR #37 (Trọng Phát): `server/index.js`, health, collections, reviews, `tests/api/*`. Đã merge; `npm test` trên PostgreSQL 16 thật 129/129.
  - PR #38 (Trọng Phát): lật thẻ dọc, chuyển thẻ 3D (S8). Đã merge.
  - PR #39, #40 (Tiến Phát): vá kế hoạch, đồng bộ Node 24. Đã merge.
  - Chưa có: Docker, `.env.example`, `server/ai/`, `002_ai_usage.sql`, pdf.js; L16; BE5–BE7 (frontend vẫn chỉ dùng localStorage).
- **Tiếp theo:** Thuận Phát làm BE1 (đang chặn chạy bằng Docker và deploy; nhớ tạo role `nholau_app` và cấp quyền, `001_init.sql` chưa làm việc này). Tiến Phát làm L16, BE5 và tự kiểm tra L17 trong Settings.

## 2026-11-25 — Hoàn tất kiểm thử API PostgreSQL (BE3, BE4, BE10)

- **Người làm:** Trọng Phát.
- **Đã xong:** đồng bộ `api/crud-reviews` với `main` sau DB/auth; sửa PUT dùng riêng `expectedUpdatedAt` tùy chọn, undo chỉ nhận `{ card }`, giữ auth trước collections và sửa Referrer-Policy theo môi trường. PR #37 chuyển base sang `main` để Tiến Phát review.
- **Kiểm tra:** `npm ci` và `npm test` trên Node 24.22.3, PostgreSQL 16.11: **129 pass, 0 fail, 0 skip**. Gồm DB/migration, auth, 2 user không truy cập chéo, CRUD/filter, xung đột 409 khi ghi đồng thời, rollback, nhập lại không đè tiến độ, review/undo idempotent, chặn undo lượt cũ và giữ nội dung thẻ đã sửa.
- **Quyết định:** máy này không có Docker; bổ sung `TEST_POSTGRES_BIN` để test tự tạo cluster PostgreSQL 16 tạm trên loopback, mật khẩu ngẫu nhiên, dọn sau test. Không đổi cách chạy Docker mặc định, không thêm dependency và không dùng dữ liệu ứng dụng. Cách chạy ở README.
- **Tiếp theo:** Tiến Phát review/merge PR #37; nối frontend và AI theo phân công. Chưa sửa core/storage hoặc triển khai lên bản thật.

## 2026-11-25 — Đồng bộ Node 24 trong tài liệu

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/node-24`, chỉ tài liệu. `AGENTS.md` và [architecture.md](architecture.md) đổi Node 20 thành Node 24, khớp `engines` trong `package.json` (PR #36). `AGENTS.md` thêm bước `npm ci` trước `npm test`, vì test backend cần thư viện trong `node_modules`.
- **Tiếp theo:** GĐ1.

## 2026-11-25 — Vá kế hoạch triển khai backend (PR #35)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/va-ke-hoach-backend`, chỉ tài liệu. Vá 6 điểm trong [backend-trien-khai.md](backend-trien-khai.md), sửa bảng Idempotency trong [backend.md](backend.md):
  1. Hoàn tác chỉ nhận `{ card }` (thẻ trước lượt ôn), không khôi phục từ `review_logs` vì bảng thiếu `due`, `step`, `reps`, `lapses`, `last_review`.
  2. Thứ tự gắn router: `collections` luôn để cuối, nếu không `GET /api/me` khớp `/api/:c` và trả `404`.
  3. `409`: `storage.put` thêm tham số `{ expectedUpdatedAt }`, vì `repo.js` gán `updatedAt` mới trước khi gọi `put` nên mất giá trị cũ.
  4. `PUT` là upsert có chặn `user_id`, `batch` chỉ thêm mới (`DO NOTHING`), để đưa dữ liệu khách lên lần 2 không đè tiến độ trên server.
  5. `Referrer-Policy` đổi từ `same-origin` sang `strict-origin-when-cross-origin` (dev: `no-referrer-when-downgrade`), COOP chỉ dùng `same-origin-allow-popups`, để nút đăng nhập Google chạy được.
  6. Node 24 thay Node 20 (Node 20 hết hỗ trợ từ 30/4/2026).
- **Quyết định:** không đổi phân công, giữ nguyên như PR #35.
- **Tiếp theo:** GĐ1.

## 2026-11-24 — Lật thẻ dọc và chuyển thẻ 3D (S8)

- **Người làm:** Trọng Phát.
- **Đã xong:** theo lựa chọn người dùng, lật đáp án theo trục X (trên–dưới), chuyển thẻ bằng mũi tên có trượt/nghiêng nhẹ 420ms theo hướng. Animation điều hướng bị hủy khi hiện thẻ mới; kết thúc trở về transform none. Mobile bật preserve-3d cho cả trạng thái đã lật để mặt sau không bị ngược. Tắt chuyển động 3D khi prefers-reduced-motion bật.
- **Kiểm tra:** Chrome 1440×1000 và 375×800, Space lật hai mặt, mũi tên chuyển liên tiếp và reset, không có lỗi Console. Ở mobile không cuộn ngang, bốn nút chấm trên nav. Chế độ giảm chuyển động có transform none. Ảnh motion-pc-*.jpg và motion-mobile-*.jpg.
- **Tiếp theo:** Tiến Phát review nhánh feature/study-motion.

## 2026-11-24 — API của Trọng Phát: khung server, CRUD và giao dịch

- **Người làm:** Trọng Phát.
- **Đã viết:** `api/crud-reviews` dựa trên `db/init-auth` (schema/pool/auth của Tấn Phát). `createApp()` không listen khi import; health kiểm tra DB; allowlist file tĩnh, chặn file test/ảnh review, header bảo mật, JSON tối đa 2 MB, lỗi JSON thống nhất. Mapper BIGINT ↔ số, không lộ user_id; kiểm tra dữ liệu theo core và kiểm tra đầy đủ tiến độ/log phía server.
- **Dữ liệu:** CRUD/batch/delete và lọc cards theo deckId, reviewLogs theo from/to; lọc user_id ở mọi thao tác; khóa dòng users trong transaction để tuần tự hóa ghi của cùng tài khoản. Tạo/batch dùng UUID idempotent; batch không đè bản đang có; PUT sửa nhận expectedUpdatedAt (fallback updatedAt). Chấm điểm chỉ cập nhật tiến độ, giữ nội dung hiện tại; replay log không chấm lại; undo hỗ trợ card/restoredCard, chặn hoàn tác lượt cũ sau khi đã ôn tiếp; xóa bộ giữ log.
- **Tương thích:** L16 chưa có trên nhánh nền, validateCard tạm nhận jlpt rỗng khi gọi validator nhưng API/DB không lưu trường này. Không sửa core, schema, auth hoặc phần AI.
- **Kiểm tra:** test HTTP/header/allowlist/auth production, mapper và validation qua. Có test PostgreSQL cho 2 user, rollback batch, xóa giữ lịch sử, hai máy sửa gây 409, chấm/undo đồng thời và idempotency. Máy chưa có Docker/PostgreSQL nên test tích hợp DB chưa chạy, chưa đánh dấu các task dữ liệu hoàn thành.
- **Cách chạy:** `npm ci`, cấu hình biến môi trường theo tài liệu backend, chạy migration của Tấn Phát rồi `node server/index.js` (mặc định port 3000). Test bắt buộc DB: có image postgres:16-alpine và `REQUIRE_TEST_POSTGRES=1 npm test` (PowerShell gán biến môi trường trước lệnh).
- **Tiếp theo:** chạy test PostgreSQL trên máy có Docker, Tiến Phát review các quyết định hợp đồng còn khác nhau giữa hai tài liệu và ghép phần AI của Thuận Phát.

## 2026-11-24 — Database và xác thực Google của Tấn Phát (BE1, BE2)

- **Người làm:** Banana (`tanphat-trinh`), nhánh `db/init-auth` từ `c417782`, theo mục 4.1 của [kế hoạch bốn vai](backend-trien-khai.md).
- **Đã xong:**
  - Migration `001_init.sql`, sổ migration, pool PostgreSQL và `withTransaction`. Ba route đăng nhập Google, đăng xuất và đọc hồ sơ dùng JWT HS256 trong cookie 7 ngày. Middleware đối chiếu phiên bản trong DB trên mỗi request và gắn `req.user.id`.
  - Lần đầu kiểm thử trên Node 20.20.2 với PostgreSQL 16.16 đạt 122/122. Đã thử migration đồng thời, rollback, quyền DML của role app, hai chủ bộ, thu hồi phiên riêng từng người, cờ dev trên production và giới hạn IP. Kiểm thử TLS xác nhận DB từ chối chứng chỉ chưa tin cậy và kết nối được khi cấp đúng CA.
  - Ngày 25/11, chạy lại `REQUIRE_TEST_POSTGRES=1 npm test` trên Node.js 24.22.1 với PostgreSQL 16.16. Cả 122 test đều đạt, không bỏ qua test nào. `npm audit --omit=dev` phát hiện 0 lỗ hổng.
- **Quyết định:** giữ `pgcrypto` theo schema trong [backend.md](backend.md#database). README và cấu hình npm dùng Node.js 24 trở lên theo PR #39.
- **Tiếp theo:** Trọng Phát gắn `app.use('/api', createAuthRouter())` trước router collection, dùng `requireAuth` cho route dữ liệu. Thuận Phát nối hai role DB và Tunnel. Tiến Phát nối Google Identity Services trên giao diện. Cách chạy migration và test nằm trong [README](../README.md#chạy-migration-postgresql).
- **Vướng mắc:** luồng đăng nhập bằng tài khoản Google thật qua Tunnel chờ ghép frontend và hạ tầng. Test xác minh chữ ký bằng thư viện Google với khóa thử nghiệm cục bộ.

## 2026-11-22 — Chốt hạ tầng backend, AI và chia việc

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/chia-viec-backend`, chỉ tài liệu và `.github/`. Gộp `docs/backend-docker.md` vào [backend.md](backend.md) (mục Hạ tầng) rồi xóa file đó. `backend.md`: sửa Tech stack, thêm mục Hạ tầng, Hợp đồng chung (GĐ0), AI tạo thẻ từ PDF, nhóm bảo mật "i. AI", sửa Chưa chốt. `tasks.md`: thay phần kế hoạch backend bằng [Backend và AI](tasks.md#backend-và-ai) (thứ tự GĐ0–GĐ4, bảng BE1–BE11, AI1–AI4, chi tiết từng việc, luật chung). `product.md` thêm tính năng "Tạo thẻ từ PDF bằng AI"; `conventions.md` thêm luật auth giả và API key AI, dòng định nghĩa xong cho task AI; `architecture.md` sửa câu Prisma Postgres; `.github/CODEOWNERS` đổi `/api/`, `/vercel.json` sang `/server/`, `/server/ai/`, `/docker-compose.yml`, `/Dockerfile`; mẫu PR thêm 2 mục; README thêm dòng backend và giới hạn 18 tuổi.
- **Quyết định:**
  - **Hosting:** tự host bằng Docker trên máy của Thuận Phát, ra ngoài qua Cloudflare Tunnel. Lý do: không vướng giới hạn gói Free, cả nhóm chạy giống bản thật, server chạy liên tục nên pool kết nối và rate limit trong bộ nhớ có tác dụng, không bị giới hạn thời gian chạy (cần cho AI), không khóa vào hạ tầng. Không dùng Vercel Functions và Prisma Postgres cho backend (bản frontend hiện tại vẫn ở Vercel).
  - **Database:** PostgreSQL 16 (`postgres:16-alpine` trong Docker Compose), giữ nguyên 4 bảng.
  - **AI tạo thẻ từ PDF:** server Node gọi thẳng model Gemini (key từ Google AI Studio). Không chạy Hermes Agent trong app: API server của agent cho dùng mọi công cụ kể cả lệnh terminal, mà input là chữ PDF người dùng tải lên, nên prompt injection có thể chạy lệnh trên máy host.
  - **Chia việc:** Tiến Phát (đăng nhập, nối frontend), Thuận Phát (hạ tầng), Tấn Phát (API dữ liệu), Trọng Phát (AI). Chi tiết ở [tasks.md › Backend và AI](tasks.md#backend-và-ai).
  - **Vị trí giao diện AI:** chốt sau khi phần AI phía server (AI3, AI4) xong.
- **Tiếp theo:** buổi GĐ0 chốt [backend.md › Hợp đồng chung](backend.md#hợp-đồng-chung-gđ0); sau đó GĐ1 (BE1, L16, AI1, kế hoạch test 2 user).
- **Vướng mắc:** `AGENTS.md` còn ghi thư mục `api/` (cũ), cần đổi thành `server/` ở PR sau.

## 2026-11-21 — Thiết kế backend

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/thiet-ke-backend`, chỉ tài liệu. Viết [backend.md](backend.md): mục tiêu, tech stack, khối SQL 4 bảng, API, idempotency, luật bảo mật, chưa chốt. `architecture.md` mục "Thêm backend" thu gọn, trỏ sang backend.md; `product.md` dòng Backend; `conventions.md` thêm mục Bảo mật, dòng bảng Tài liệu, dòng định nghĩa xong; `AGENTS.md`; `.github/CODEOWNERS` (`/api/`, `/db/`, `/vercel.json`); mẫu PR thêm mục không có bí mật. `tasks.md` thêm L16 và bảng BE1–BE8.
- **Quyết định:** đã chốt Node.js và PostgreSQL trên Prisma Postgres (không dùng Neon); 4 bảng `users`, `decks`, `cards`, `review_logs`; bỏ `jlpt` (L16); SM-2 và chọn thẻ giữ ở trình duyệt; id do trình duyệt tạo để idempotent; luật bảo mật ở [backend.md › Bảo mật](backend.md#bảo-mật). Phần còn lại của tech stack (`pg`, Vercel Functions, Google OAuth, JWT cookie, migration SQL, `vercel dev`) là **đề xuất**.
- **Tiếp theo:** chốt các mục [backend.md › Chưa chốt](backend.md#chưa-chốt) (chế độ khách, hạn nộp, yêu cầu đề bài); làm L16; rồi giao BE1.

## 2026-11-20 — Sửa bộ đếm và bộ trống trang Học (S12, S13)

- **Người làm:** Trọng Phát.
- **Đã xong:** bộ đếm mobile xếp số và chữ dọc, bỏ nowrap; loadQueue đọc getCards cho cả hàng đợi rỗng và hiện khối empty với routes.create(deckId) nếu bộ không có thẻ. Bộ có thẻ hết lượt vẫn dùng showDone. Chỉ sửa pages/study/ và tài liệu tiến độ.
- **Kiểm tra:** npm test 108/108; Chrome 320px và 375px: cả ba ô scrollWidth <= clientWidth, không cuộn ngang, bốn nút chấm nằm trên nav. Tạo bộ trống qua form, kiểm tra link thêm thẻ đúng bộ, thêm một thẻ rồi chấm Dễ: hiện Xong rồi; tải lại bộ hết lượt vẫn hiện Xong rồi. ID constructor vẫn xử lý lỗi. Console không lỗi. Ảnh s12-320.jpg, s12-375.jpg, s13-empty-375.jpg, s13-done-375.jpg.
- **Tiếp theo:** Tiến Phát review.

## 2026-11-20 — Ghi lỗi S12, S13 cho Trọng Phát

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/ghi-loi-s12-s13`. Lúc gộp #28 và #29, bảng "Việc đang mở" trong `tasks.md` bị ghép đôi (C11 lặp, còn dòng L5 "Đang làm", hai câu tóm tắt): gộp lại thành một bảng. Thêm mục chi tiết cho S12 (ô đếm tràn chữ ở 320px) và S13 (bộ chưa có thẻ ở trang Học hiện "Xong rồi!"), gồm cách tái hiện, gợi ý chỗ sửa, tiêu chí xong.
- **Tiếp theo:** Trọng Phát sửa S12, S13 nếu kịp trước khi nộp.

## 2026-11-20 — Dọn code trước khi nộp (L5)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `chore/don-code-nop-bai`.
  - Xóa `pages/styleguide/` và dòng của nó trong `.vercelignore`; bỏ các chỗ nhắc styleguide trong `AGENTS.md`, `.github/pull_request_template.md`, chú thích đầu `styles/*.css`, `design.md`, `conventions.md`, `architecture.md`.
  - Xóa class `.todo`, `.todo-label`, `.demo` trong `styles/base.css` (trang không còn khung `.todo` hay đoạn `DEMO` nào).
  - `dev/dev.js`: sửa chú thích đầu file, ghi là giữ lại để demo; không đổi code.
  - README thêm mục "Xem nhanh với dữ liệu mẫu"; `conventions.md` mục "Trước khi nộp / deploy" ghi theo quyết định mới; L5 chuyển xuống "Đã xong".
  - Kiểm tra lại: `npm test` 108/108; chạy lại luồng chính, luồng chiều học, Console và Network với `?seed` và trên trình duyệt sạch.
- **Quyết định:** giữ `dev/dev.js` (`?seed`, `?reset`) và dòng script trong 4 file HTML để thầy và nhóm demo. Lý do: app trống thì Trang chủ không có heatmap, biểu đồ, chuỗi ngày; `?reset` chỉ xóa dữ liệu trong trình duyệt của người mở link. Giữ lời nhắc `dev.reset()` trong `core/storage.js` vì lệnh vẫn dùng được.
- **Tiếp theo:** sau khi merge, Tiến Phát chạy `vercel deploy --prod`, mở link kiểm tra `?seed` vẫn chạy, `pages/styleguide/` và ảnh trong `pages/*/screenshots/` ra 404.
- **Vướng mắc:** còn 2 chú thích nhắc `pages/styleguide/` trong file của thành viên (`pages/album/album.css` dòng 4, `pages/album/ui.js` dòng 2), không sửa vì ngoài phạm vi; chỉ là chú thích, không ảnh hưởng chạy.
## 2026-11-20 — Kiểm thử cuối (L5)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `chore/kiem-thu-cuoi`, kiểm thử trên `main` sau #27. Chạy bằng Chrome headless điều khiển qua DevTools Protocol (gõ phím, bấm nút, đọc localStorage), bắt đầu từ `?reset`; mục 7–9 dùng `?seed`. Không sửa code.

  | Mục | Kết quả | Ghi chú |
  |---|---|---|
  | 1. `npm test` | Đạt | 108/108 |
  | 2. Luồng chính | Đạt | Tạo bộ 3 thẻ (đủ 4 ô có furigana, chỉ từ + nghĩa, chỉ kana), Ctrl+Enter lưu; Album tìm không dấu ("truong hoc"), tìm theo ví dụ, sửa thẻ giữ trạng thái; Học: Space, ← →, 1–4, Z hoàn tác đúng thẻ, màn "Xong rồi!"; Trang chủ: lượt ôn hôm nay, tổng thẻ, ô heatmap hôm nay, biểu đồ cập nhật |
  | 3. Chiều học | Đạt | Tạo bộ Việt → Nhật (xem trước hiện nghĩa) → Album ghi đúng chiều → Học hiện nghĩa trước; đổi ở Album thì Học đổi theo; đổi ở Học thì Album đúng; tải lại vẫn giữ |
  | 4. Xuất / nhập | Đạt | JSON đủ 3 thẻ, furigana, màu, chiều; CSV có BOM UTF-8, đúng chữ Nhật/Việt khi đọc bằng UTF-8; nhập JSON vào bộ mới giữ đủ thẻ, màu, chiều. Chưa mở bằng Excel/Google Sheets (máy kiểm thử không chạy được), mới kiểm tra BOM |
  | 5. Furigana bật/tắt | Đạt | Tắt ở Album, `<rt>` ẩn; sang 3 trang còn lại và tải lại vẫn tắt |
  | 6. Dữ liệu cũ | Đạt | Thẻ `front`/`back` ghi tay được đổi sang `term`/`meaning` khi mở app; bộ không có `color`/`direction` hiện màu theo thứ tự, chiều Nhật → Việt, học và sửa được |
  | 7. Kích thước | Lỗi nhỏ | 6 màn hình × 1440/1024/768/375/320px: không cuộn ngang. Lỗi **S12**: ở 320px chữ "Đang học" tràn khỏi ô đếm trên trang Học |
  | 8. Bàn phím | Đạt | Tab đi hết phần tử bấm được ở 5 màn hình, đều có viền focus; Esc đóng 6 hộp thoại, Esc ở hộp sửa bộ không lưu; mũi tên đổi màu bìa và chiều học ở Tạo thẻ và Album |
  | 9. Trường hợp đặc biệt | Lỗi nhỏ | `?deck=` sai id (kể cả `constructor`) ở 3 trang báo "Không tìm thấy"; chưa có bộ: cả 4 trang có lời nhắc, nút tạo bộ; bộ chưa có thẻ ở Album có "Thêm thẻ đầu tiên". Lỗi **S13**: bộ chưa có thẻ ở trang Học hiện "Xong rồi! 0 thẻ đã học". Bộ hết thẻ ở màn chọn bộ chỉ nhạt chữ, khá khó nhận ra |
  | 10. Console, Network | Đạt | Không lỗi Console, không file 404 ở mọi bước (hộp hỏi khi rời trang lúc chưa lưu là hành vi đúng của C2) |
  | 11. Bản deploy | Chưa kiểm | Máy kiểm thử không mở được `nho-lau-gamma.vercel.app` (lỗi chứng chỉ HTTPS của mạng, không phải lỗi app). Cần mở tay: `?seed`, chạy nhanh mục 2, ảnh `pages/*/screenshots/` phải 404 |

- **Quyết định:** không có lỗi làm hỏng luồng chính hay mất dữ liệu, nên làm tiếp phần dọn code của L5. S12, S13 là lỗi nhỏ của trang Học (Trọng Phát), sửa nếu kịp.
- **Tiếp theo:** dọn code trước khi nộp (L5, nhánh `chore/don-code-nop-bai`); Tiến Phát mở bản deploy kiểm mục 11.

## 2026-11-20 — Tinh chỉnh giao diện (L13)

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `styles/tinh-chinh-giao-dien`. So 3 phương án chỉ đổi biến trong `tokens.css`, chụp với `?seed` ở Trang chủ, Album (lưới, chi tiết), Tạo thẻ, Học, mỗi trang 1440px và 375px: A giữ nguyên; B bo 20px, bóng mềm hơn, tiêu đề Trang chủ 32→40px; C bo 24px, bóng rõ hơn, tiêu đề 36→48px. `base.css`: nhãn `.todo-label b` bỏ `4px` viết cứng, dùng `--radius-sm`. `design.md` thêm mục "Hình khối", ghi cỡ tiêu đề lớn ở mục "Chữ", xóa mục "Chốt khi làm prototype" và link tới mục đó trong `AGENTS.md`.
- **Quyết định:** Tiến Phát chọn **A**, giữ nguyên `--radius` 14px, `--radius-sm` 8px, `--shadow`, `--shadow-lg`; tiêu đề lớn ở Trang chủ dùng `--text-2xl` (28px), không thêm biến. Lý do: Tiến Phát chọn sau khi xem ảnh so sánh 3 phương án; giữ nguyên thì không phải chạy thử lại các trang lúc gần nộp.
- **Tiếp theo:** L5.
- **Vướng mắc:** chỗ viết cứng trong CSS của trang (không sửa trong L13, Tiến Phát quyết sau): `pages/study/study.css` khoảng 14 cỡ chữ `clamp(...rem...)` / `em` (dòng 357–398, 462–463).

## 2026-11-20 — Cập nhật tài liệu sau đợt 3

- **Người làm:** Tiến Phát.
- **Đã xong:** nhánh `docs/sau-dot-3`, sau khi merge #22 (A10), #23 (S11), #24 (furigana dữ liệu mẫu), #25 (C4, C5, C7, C10).
  - `tasks.md`: sửa bảng "Việc đang mở" bị lặp do gộp conflict, chỉ còn L5, C11, L13, L3; xóa chi tiết S11, A10, C4, C5, C7, C10 và chuyển các việc này vào "Đã xong"; thêm C11; L5 thêm bước chạy thử luồng chiều học qua 3 trang và xuất / nhập JSON.
  - `product.md`: "Đổi chiều học" ghi xong cả `core/`, Học, Album, Tạo thẻ.
  - `architecture.md`: thêm `preview.js`, `paste.js`, `file-io.js`, `reading.js` của `pages/create/` và test của chúng.
  - `.vercelignore` thêm `pages/*/screenshots/`; `conventions.md` mục "Trước khi nộp / deploy" ghi theo.
- **Quyết định:** ghi C11 (tách `create.js`, đang khoảng 750 dòng, vượt quy ước 300 dòng) nhưng để sau, Tiến Phát chốt chưa làm. Không đưa ảnh chụp kiểm tra của PR lên Vercel.
- **Tiếp theo:** L5, rồi L13 nếu kịp.

## 2026-11-19 — Xuất / nhập file và chiều học khi tạo bộ (C7, C10)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `feature/create-c4-c5`.
  - C7 xuất: nút "Xuất file" ở đầu trang (bộ đã lưu) mở hộp thoại chọn **CSV** (cột `term,meaning,reading,example`, có BOM để Excel đọc đúng chữ Việt / Nhật) hoặc **JSON** (`{ app: 'nho-lau', version: 1, deck, cards }`, giữ tên, mô tả, màu, chiều học, số thẻ mới mỗi ngày). File lấy bản đã lưu; có thay đổi chưa lưu thì hộp thoại nhắc. Tên file theo tên bộ.
  - C7 nhập: nút "Nhập file" cạnh "Dán nhiều thẻ" nhận `.csv`, `.tsv`, `.txt`, `.json` (tối đa 2 MB). Thẻ hiện trong bảng xem trước của hộp thoại Dán nhiều thẻ (ẩn ô dán): dòng lỗi, trùng, thiếu cách đọc báo như khi dán; thêm vào dòng thẻ, bấm Lưu mới ghi. CSV có dòng tiêu đề (`term` / `Từ` / `front`, `meaning` / `Nghĩa` / `back`...) thì lấy cột theo tên, không thì theo thứ tự; tự nhận dấu `,` hoặc `;` (Excel máy Việt). Bộ mới chưa gõ tên thì lấy tên, mô tả, màu, chiều học từ file JSON.
  - C10: form bộ thẻ có "Chiều học" (Nhật → Việt / Việt → Nhật) dưới Màu bìa, mặc định Nhật → Việt, bộ cũ chọn sẵn `deck.direction`. Khung xem trước và Xem thử đổi chiều ngay khi chọn; đổi chiều tính là thay đổi chưa lưu.
- **Kiểm tra:** `npm test` 107/107 (thêm `tests/file-io.test.js`, `checkRows()` tách khỏi `parsePaste()`). Chrome 1280px và 375px: xuất CSV / JSON (chặn tải thật, đọc lại Blob: có BOM, đúng 4 thẻ), nhập CSV tiêu đề tiếng Việt dấu `;` có 1 dòng lỗi và 1 dòng trùng, nhập JSON vào bộ mới điền đủ thông tin bộ, file `.xlsx` báo lỗi; đổi sang Việt → Nhật thì khung xem trước hiện nghĩa, Lưu rồi tải lại vẫn chọn đúng; không cuộn ngang.
- **Quyết định:** nhập file dùng chung bảng xem trước với Dán nhiều thẻ thay vì lưu thẳng, để người dùng thấy lỗi và bỏ dòng trước khi thêm. Xuất chỉ lấy 4 trường của thẻ, không có tiến độ học. Thông tin bộ trong file chỉ dùng khi tạo bộ mới chưa có tên, không ghi đè bộ đang sửa.
- **Tiếp theo:** review và gộp nhánh `feature/create-c4-c5` (C4, C5, C7, C10).
- **Vướng mắc:** nhờ Tiến Phát cập nhật `architecture.md` (module mới trong `pages/create/`: `preview.js`, `paste.js`, `reading.js`, `file-io.js` và test của chúng) và dòng trạng thái C10 trong `product.md › Đổi chiều học`; PR trang không sửa các file này.

## 2026-11-19 — Xem trước thẻ và dán nhiều thẻ (C4, C5)

- **Người làm:** Thuận Phát.
- **Đã xong:** nhánh `feature/create-c4-c5`.
  - C4: khung "Xem trước" hiện dòng thẻ đang focus hoặc đang gõ, giống thẻ trang Học, theo chiều học của bộ; bấm để lật; furigana theo nút bật/tắt (L7). Nút `‹ Thẻ 2 / 4 ›` chuyển giữa các thẻ đã gõ, dòng đang xem được tô viền. Chỉ hiện từ 1024px (cột phải dính khi cuộn).
  - Nút "Xem thử" trên thanh Lưu mở hộp thoại lật lần lượt cả bộ (chưa cần lưu), bắt đầu từ thẻ đang sửa: Space lật, ← → chuyển thẻ, điện thoại vuốt ngang; "Sửa thẻ này" đóng hộp thoại và đưa con trỏ tới dòng đó. Ở thẻ cuối, bộ đếm ghi "Hết bộ" và nút Sau đổi thành "Xem lại từ đầu".
  - Nhắc kanji chưa có cách đọc: rời ô Từ / Ví dụ mà còn cụm kanji không có `[cách đọc]` thì hiện "Chưa có cách đọc cho 山" và nút "Thêm cách đọc" (chèn `[]`, con trỏ vào giữa). Ô Từ đã điền Cách đọc thì không nhắc. Bảng Dán nhiều thẻ cũng nhắc từng dòng. Chỉ nhắc, vẫn cho lưu.
  - C5: nút "Dán nhiều thẻ" cạnh "Thêm thẻ" mở hộp thoại; mỗi dòng một thẻ, cột `từ | nghĩa | cách đọc | ví dụ` cách bằng `|` hoặc Tab. Bảng xem trước: dòng lỗi (thiếu từ/nghĩa, quá 4 cột, quá dài) tô đỏ và không thêm, dòng trùng có nhắc, bỏ chọn được từng dòng. Thẻ điền vào dòng trống, chưa lưu cho tới khi bấm Lưu.
- **Kiểm tra:** `npm test` 96/96 (thêm `tests/paste.test.js`, `tests/reading.test.js`). Chrome 1280px và 375px với `?seed` và `?reset`: khung theo đúng dòng, lật, tắt furigana ẩn chữ nhỏ, ‹ › đi qua 4 thẻ; Xem thử mở đúng thẻ đang sửa, Space / → / vuốt / Sửa thẻ này / Xem lại từ đầu chạy đúng; gõ 山 rồi rời ô thì có nhắc, bấm Thêm cách đọc gõ やま thì tắt; dán 5 dòng có 2 lỗi, bỏ chọn 1, thêm 2 rồi Lưu vào bộ; không cuộn ngang; console không lỗi.
- **Quyết định:** bố cục chọn sau khi thử 3 phương án trên prototype (cột bên + hộp thoại). Xem nhiều thẻ: chọn mũi tên trên khung xem trước + hộp thoại Xem thử cả bộ. Màn hẹp ẩn khung xem trước vì nằm trên danh sách, gõ tới thẻ thứ 2 là trôi khỏi màn hình; thay bằng nút Xem thử trên thanh Lưu dính đáy.
- **Tiếp theo:** C7 xuất / nhập file.

## 2026-11-19 — Furigana đủ trong dữ liệu mẫu

- **Người làm:** Thuận Phát.
- **Đã xong:** thêm furigana cho chữ 好 trong 2 câu ví dụ bộ 食べ物 (`core/seed.js`); thêm test trong `tests/repo.test.js`: mọi kanji ở từ và câu ví dụ của thẻ mẫu phải có `[cách đọc]`.
- **Kiểm tra:** `npm test` 86/86; gỡ phần sửa thì test mới báo đúng 2 câu. Trình duyệt với `?seed`: trang Album và Học của cả 3 bộ không còn kanji thiếu furigana.

## 2026-11-18 — Sửa bố cục mobile trang Học

- **Người làm:** Trọng Phát.
- **Đã làm:** media query max-width 767px đặt thẻ phẳng, hai mặt đổi bằng aria-hidden, bỏ chuyển động 3D trên mobile; chiều cao 40vh, chữ lớn hơn; bộ đếm gọn một hàng; ẩn Phím tắt, thêm khoảng đệm đáy theo tabbar và safe-area. Thanh nav chung đã có nền đặc và viền trên. Nút chấm tối thiểu 48px.
- **Kiểm tra:** Chrome tại 360/375/390/430 × 800: không cuộn ngang, thẻ cao 320px, nút khoảng 55px, đáy nút 639px trước nav ở 736px. Đổi thẻ bằng phím mũi tên reset về mặt trước và transform none. Console không lỗi. Ảnh study-mobile-*.jpg, cập nhật s11-mobile.jpg.
- **Quyết định:** chỉ sửa CSS trong media query mobile, desktop dùng các quy tắc hiện có.

## 2026-11-18 — Mở rộng trang Học trên desktop lớn

- **Người làm:** Trọng Phát.
- **Đã làm:** media query từ 1920px trong study.css: khung 80vw tối đa 1600px, thẻ cao tối thiểu 55vh, tăng chữ và nút bằng clamp, cột phụ chiếm khoảng 24%. Quy tắc mới chỉ áp dụng từ 1920px theo yêu cầu.
- **Kiểm tra:** Chrome ở bề rộng CSS 1366×768, 1920×1080, 2560×1440; khung lần lượt 1040/1536/1600px, không cuộn ngang, bốn nút chấm trong màn hình. Mặt sau ở 1920px và console qua. Ảnh study-wide-*.jpg trong pages/study/screenshots.

## 2026-11-18 — Đổi chiều học (S11)

- **Người làm:** Trọng Phát.
- **Đã làm:** nút đổi chiều theo bộ trong phiên học, lưu qua updateDeck; đổi ngay thẻ hiện tại; hiển thị nghĩa trước ở chiều Việt → Nhật. Điều chỉnh chiều cao thẻ trên điện thoại để nút chấm không bị thanh điều hướng che.
- **Kiểm tra:** npm test 85/85; Chrome thử bộ mẫu, lưu chiều qua tải lại, Space, mũi tên, chấm 1–4 và Z; ảnh desktop và 375px trong pages/study/screenshots. Không có lỗi console.
- **Còn cần review:** trường hợp ví dụ rất dài ở cả hai chiều và học hết một lượt.
## 2026-11-18 — Chọn chiều học trong hộp sửa bộ (A10)

- **Người làm:** Banana (`tanphat-trinh`).
- **Đã xong:**
  - Nhánh `feature/album-a10`, tách từ `main` tại `eb631a7`.
  - Hộp sửa bộ thêm radio Nhật → Việt / Việt → Nhật ngay sau màu bìa, lấy giá trị từ `DECK_DIRECTIONS`, chọn sẵn `deck.direction`, lưu qua `updateDeck()`. Trang chi tiết ghi chiều hiện tại; Album vẫn hiện từ ở mặt trước.
  - `npm test`: 85/85 đạt. Chromium: 42 kiểm tra A10 tại 1440px và 375px đạt (hai chiều, bàn phím, Esc hủy, lưu/mở lại/tải lại, không đổi thẻ/lịch sử ôn/các trường khác, không tràn ngang, hàng đợi Study nhận chiều đã lưu); 75 kiểm tra hồi quy Album đạt với `?seed`, `?reset`, sửa/xóa, tìm/lọc/sắp xếp, màu bìa, furigana và nội dung dài.
  - Đã xem trực tiếp 4 ảnh PNG hộp sửa bộ và trang chi tiết tại 1440px/375px trong `pages/album/screenshots/album-a10-*.png`; ảnh chụp từ Chromium. Không sửa thiết kế thẻ, phần chung hoặc trang khác.
- **Quyết định:** giữ A10 ở trạng thái Đang làm vì tiêu chí tích hợp với trang Học chưa đạt; không sửa phần S11 của Trọng Phát.
- **Tiếp theo:** review phần Album; khi S11 có trên nhánh tích hợp, kiểm tra mặt trước ở cả hai chiều rồi mới đánh dấu A10 Xong.
- **Vướng mắc:** `main` hiện chưa có S11: Study vẫn hiện từ ở mặt trước dù `getStudyQueue()` đã trả `deck.direction = 'vi-ja'`. Không có lỗi JavaScript trong kiểm thử; Google Fonts bị môi trường chặn (`ERR_TUNNEL_CONNECTION_FAILED`) và favicon trả 404, nên screenshot dùng font dự phòng và chưa xác minh font tải từ Google.

## 2026-11-18 — Sắp xếp lại bảng việc

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - `docs/tasks.md` sắp lại thành 4 phần: **Việc đang mở** (bảng ngắn Mã · Việc · Ai · Cần trước · Ưu tiên · Trạng thái, kèm việc làm song song ngay) lên đầu; **Chi tiết việc đang mở** theo từng việc (Làm gì / Hàm core / Xong khi); **Phân việc** và **Quy ước**; **Đã xong** gói trong `<details>` theo từng nhóm, giữ nguyên chữ các bảng cũ, bảng lỗi B1–B5 dưới tiêu đề "Lỗi đã biết trong `core/`".
  - Đã so bằng script: không mất mã task nào, mọi dòng bảng trong "Đã xong" giống hệt bản cũ, link từ `architecture.md`, `conventions.md`, `process.md` tới `tasks.md` vẫn đúng.
  - Nhánh `docs/sap-xep-tasks`.
- **Quyết định:** 3 thay đổi nội dung có chủ ý:
  - C4, C5: *Để sau* → *Chưa làm* (đã giao cho Thuận Phát).
  - Thêm tiêu chí "Xong khi" cho S11, A10, C4.
  - Bỏ 3 dòng ghi chú "Đợt 2:" ở đầu mục Album, Tạo thẻ, Học (đợt 2 đã xong).
- **Tiếp theo:** S11 (Trọng Phát), A10 (Tấn Phát), C4 (Thuận Phát) làm song song.

## 2026-11-18 — Chiều học theo bộ (L8)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - `core/models.js`: `DECK_DIRECTIONS = ['ja-vi', 'vi-ja']`, `Deck.direction`; `makeDeck` không nhận chiều thì `'ja-vi'`; `validateDeck` báo lỗi với giá trị lạ.
  - `core/repo.js`: `createDeck`, `updateDeck` nhận `direction` (`updateDeck` chỉ đổi khi được truyền). Hàm nội bộ `withColors` đổi tên thành `withDefaults`, điền cả màu lẫn chiều cho bộ cũ khi đọc ra; mọi đường đọc bộ đi qua đây.
  - `core/seed.js`: bộ `挨拶 – Chào hỏi cơ bản` là `'vi-ja'` (câu chào phải tự nói ra, và bộ còn thẻ mới nên học thử chiều này được ngay); 2 bộ kia mặc định.
  - Test 79 → 85. Không sửa `pages/`, `styles/`, `scheduler.js`, `queue.js` hay lịch sử ôn.
  - Chia phần giao diện: `S11` (Học), `A10` (Album), `C10` (Tạo thẻ) trong [tasks.md](tasks.md).
  - Nhánh `core/chieu-hoc-theo-bo`.
- **Quyết định:**
  - **Theo bộ**, không theo buổi học: đổi theo buổi thì một lần đổi ảnh hưởng mọi bộ, mà mỗi bộ hợp với một chiều khác nhau.
  - **Lịch ôn dùng chung** cho cả 2 chiều: tách lịch riêng phải sửa `scheduler.js`, `queue.js` và lịch sử ôn, nặng gần bằng L6.
  - Mặc định Nhật → Việt. Bộ cũ chưa có `direction` đọc ra Nhật → Việt, chỉ ghi khi bộ được lưu lại.
  - Chi tiết ở [product.md › Đổi chiều học](product.md#đổi-chiều-học); mục "Chiều học" đã bỏ khỏi "Chưa chốt".
- **Tiếp theo:** `S11` (Trọng Phát) và `A10` (Tấn Phát) song song; Thuận Phát `C4` → `C5` → `C7` → `C10`.

## 2026-11-18 — Bật bảo vệ main (L2 xong)

- **Người làm:** Tiến Phát.
- **Đã xong:** ruleset `Main Protection` trong Settings › Rules, áp lên nhánh mặc định `main`: bắt buộc qua PR, 1 lượt duyệt, cần duyệt của Code Owners, bỏ duyệt cũ khi có commit mới, chặn force-push và xóa nhánh. Bypass: Repository admin, chỉ khi merge PR. Đã đọc lại cấu hình qua GitHub API.
- **Quyết định:** dùng ruleset thay cho classic branch protection. Tiến Phát merge PR của chính mình sửa `core/`, `styles/`, `docs/` bằng ô "Merge without waiting for requirements to be met (bypass rules)"; không push thẳng vào `main` được nữa.
- **Tiếp theo:** C4, C5, C7, L13, rồi L5.

## 2026-11-18 — Nút bật/tắt furigana (L7)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - `core/preferences.js` (file mới): `isFuriganaOn()`, `setFuriganaOn(on)`, lưu ở key riêng `nholau-furigana`, mặc định bật, localStorage lỗi thì coi như bật.
  - `startPage()` trong `core/dom.js` tự nối nút `.rail-furigana` ở cả 4 trang: đặt `aria-pressed`, bấm thì đổi `data-furigana="off"` trên `<html>`. Không sửa JS của trang nào.
  - `styles/components.css`: tắt thì ẩn `<rt>` và bỏ giãn dòng gấp đôi của khối chứa `<ruby>`.
  - Xóa chú thích "L7: … chưa có tác dụng" ở `index.html` của 4 trang. Styleguide giữ chú thích vì trang này không gọi `startPage()`, nút ở đó vẫn chưa có tác dụng.
  - Test 74 → 79. Đã thử trên Chrome (1440px và 375px): tắt ở Album thì mất furigana ở mặt trước, mặt sau, tìm kiếm vẫn chạy; sang Học, Tạo thẻ, Trang chủ vẫn tắt; tải lại vẫn tắt; bật lại thì hiện ở mọi trang. Tab tới được nút, Space/Enter đổi được, trình đọc màn hình đọc đúng trạng thái. Console không có lỗi.
  - Nhánh `core/furigana-bat-tat`.
- **Quyết định:**
  - File riêng `preferences.js` thay vì thêm vào `storage.js`: đây là lựa chọn hiển thị, không phải dữ liệu thẻ/bộ, và không được bị `?reset` xóa.
  - Trang Học bắt Space ở `document` để lật thẻ, nên lúc đầu Space ở nút furigana bị nuốt. Nút tự chặn Space lan lên `document` (`stopPropagation`), nên Space ở nút đổi furigana, Space ở chỗ khác vẫn lật thẻ. Không phải sửa `study.js`.
- **Tiếp theo:** C4, C5, C7, L13, rồi L5.

## 2026-11-18 — Bảo vệ main và CODEOWNERS (L2)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - Điền `.github/CODEOWNERS` bằng username thật, đã đối chiếu với danh sách collaborator của repo: Tiến Phát `ngphat516` (mặc định, `core/`, `styles/`), Tấn Phát `tanphat-trinh` (`pages/album/`), Thuận Phát `phattnt` (`pages/create/`), Trọng Phát `Peter-Kohi` (`pages/study/`). Mỗi folder trang có thêm Tiến Phát.
  - Ghi luật duyệt PR vào [conventions.md › Nhánh, commit, PR](conventions.md#nhánh-commit-pr).
  - Nhánh `chore/bao-ve-main`.
- **Quyết định:**
  - Bảo vệ `main`: bắt buộc qua PR, 1 lượt duyệt, cần duyệt của Code Owners, bỏ duyệt cũ khi có commit mới, chặn force-push và xóa nhánh.
  - Không bật "Do not allow bypassing the above settings": `core/`, `styles/` chỉ có Tiến Phát sở hữu, mà GitHub không cho tự duyệt PR của mình, nên Tiến Phát phải được bỏ qua.
- **Tiếp theo:** merge PR này rồi bật bảo vệ `main` trong Settings › Branches (bật sau khi merge để PR này không bị kẹt), rồi chuyển L2 sang Xong.

## 2026-11-18 — Bỏ lớp tương thích front/back (L6b)

- **Người làm:** Thuận Phát.
- **Đã xong:**
  - Xóa `core/card-compat.js`; `core/repo.js` bỏ mọi chỗ gọi `readCard` / `writeCard`. API giữ nguyên tên và chữ ký; thẻ trả ra không còn kèm `front` / `back`, gửi `{ front, back }` thì báo `ValidationError`.
  - Thêm `core/migrate.js`: `migrateCards()` đổi thẻ cũ sang trường mới và ghi lại.
  - `tests/repo.test.js`: bỏ 4 test lớp tương thích, thêm 4 test (đổi đúng và giữ tiến độ, `term` thắng `front`, chạy 2 lần như nhau và thẻ mới không đổi, repo từ chối `{ front, back }`). `npm test` 74 → 74.
  - Tài liệu: bỏ các chỗ "tạm tới L6b" trong architecture, product, conventions; L6, L6b, L15 → Xong; điền tên Tấn Phát, Trọng Phát vào bảng Phân việc; product.md chuyển mục "Thẻ tiếng Nhật" ra khỏi "Đã chốt, chưa làm".
  - Nhánh `core/bo-lop-tuong-thich`.
- **Kiểm tra:** `npm test` 74/74. Grep L6b không ra dòng nào trong `pages/`, `core/`. L15 trên nhánh này, từ `?reset`:
  - 1440px: tạo bộ "L15 1440" ở Tạo thẻ (thẻ có furigana, `reading`, `example`; thẻ chỉ có kana; màu `lavender`) → Album hiện furigana, tìm "loi hua" ra 1/2 thẻ, sửa nghĩa giữ trạng thái Mới → Học hiện furigana, chấm Tốt rồi hoàn tác (Z) về Mới, xóa lượt ôn → bìa `lavender` ở Trang chủ, Album, Học.
  - 375px: Album tìm "cam on" ra 1/2 thẻ, sửa cách đọc lưu được, không cuộn ngang; Học lật, chấm, hoàn tác được, 4 nút chấm điểm vẫn trên màn hình.
  - Thẻ cũ `{ front, back }` ghi tay vào localStorage: mở Album thì được đổi sang `term` / `meaning`, hiện đúng ở Album và Học.
  - Console không lỗi.
- **Quyết định:** thẻ cũ `front` / `back` trong localStorage được **chuyển đổi một lần** (cách A), không bắt người dùng `?reset`. `repo.js` gọi `migrateCards()` ở lần đọc thẻ đầu tiên sau khi mở trang (`getCards`, `getCard`, `getDeckOverview`), giữ promise để chỉ chạy một lần mỗi trang. Đặt trong `repo.js` vì mọi trang đều đọc thẻ qua đây, trang không phải tự gọi; không chạy lúc import module để test Node còn kịp cài localStorage giả.
- **Tiếp theo:** Tiến Phát review (sửa `core/`); rồi L7.

## 2026-11-18 — Làm rõ đợt 2 song song, lộ trình sau đợt 2

- **Người làm:** Thuận Phát.
- **Đã xong:**
  - `tasks.md`: thay "Lộ trình còn lại…" (3 bước) bằng đoạn **Đợt 2 (xong)** và danh sách **Tiếp theo**. Đoạn mới ghi rõ A9 + A5, C9 + C8, S10 làm song song, chỉ cần L6; đã merge PR #14, #12, #13.
  - Thêm task L15: chạy thử luồng Tạo thẻ → Album → Học trên `main`, làm trước L6b.
  - L6b: bỏ cụm "(H9, C9 đã xong)", thêm điều kiện làm sau L15; sửa lệnh grep để không khớp nhầm class `.back-link` (chạy trên `main` chỉ còn ra `core/card-compat.js`); thêm ý xử lý thẻ cũ `front`/`back` trong localStorage.
  - A5: đổi trạng thái thành Xong, vì Học đã dùng `deck.color` (S10).
  - Sửa tiêu đề 2 mục ngày 17/11 về `##` cho đúng mẫu.
  - Không sửa code. Nhánh `docs/lam-ro-dot-2`.
- **Quyết định:** đợt 2 chỉ phụ thuộc L6; các trang chỉ nối qua dữ liệu thẻ trong localStorage, qua `core/repo.js`. Bằng chứng: A9 (`810b692`) và S10 (`d5bb115`) commit trước C9 (`0cdf93f`), merge không conflict code, `npm test` 74/74. Thêm task chạy thử luồng (L15) trước L6b.
- **Tiếp theo:** L15, rồi L6b.

## 2026-11-17 — Đồng bộ main vào Album (A9, A5)

- **Người làm:** Banana (`tanphat-trinh`).
- **Đã xong:** merge `main` `02894d9` vào `feature/album-a9`, giữ lịch sử A9/A5. Conflict duy nhất ở nhật ký: giữ đầy đủ 21 mục của hai nhánh, xếp ngày mới trước. Các thay đổi C9/C8/L9 và tài liệu được tích hợp nguyên bản; không sửa code hoặc giao diện Album.
- **Kiểm tra:** API/model không đổi. 74/74 test Node và 75 kiểm tra hồi quy Album qua. Luồng tạo bộ/thẻ mới → Album → Học/hoàn tác → Trang chủ qua ở 1440/375px; thêm luồng với `?seed` tiếng Nhật mới: xem cả 3 bộ, sửa bằng C9 → tìm/sửa trong Album giữ tiến độ → đổi màu → học/chấm/hoàn tác → Album, qua ở cả hai kích thước. Không có lỗi JavaScript; giới hạn tải Google Fonts và favicon cục bộ như đã ghi trước đó.
- **Vướng mắc:** Study chưa có S10 trên main, vẫn dùng màu theo vị trí; không sửa phần của thành viên khác.
- **Tiếp theo:** cập nhật PR #12 để nhóm review; không merge PR.

## 2026-11-17 — Thẻ tiếng Nhật và chọn màu bìa trang Tạo thẻ (C9, C8), dữ liệu mẫu tiếng Nhật (L9)

- **Người làm:** Thuận Phát.
- **Đã xong:**
  - C9: mỗi dòng thẻ ở `pages/create/` có 4 ô Từ, Nghĩa, Cách đọc, Ví dụ; gợi ý cú pháp furigana; kiểm tra thiếu Từ/Nghĩa; so trùng bằng `plainFurigana()`; Tab ở ô Ví dụ dòng cuối thêm dòng mới; lưu qua `createCards()` / `updateCard()` với 4 trường mới; tách các hàm dòng thẻ (`ROW_FIELDS`, `fieldsOf`, `snapshot`, `autosizeRow`) trong `pages/create/card-rows.js`.
  - C8: thêm `.color-picker` 6 màu bìa vào form bộ thẻ; tạo bộ mới tự chọn màu kế tiếp theo `DECK_COLORS`; mở bộ cũ chọn sẵn `deck.color` và lưu khi đổi màu.
  - L9: thay 3 bộ mẫu trong `core/seed.js` bằng 3 bộ tiếng Nhật (22, 12, 8 thẻ) kèm furigana, `reading`, `example`; cập nhật test trong `tests/repo.test.js`.
  - Tài liệu: cập nhật trạng thái trong `product.md`, `tasks.md`; bổ sung bảng dữ liệu mẫu `?seed` và ghi chú `card-rows.js` vào `architecture.md`; sắp xếp lại lộ trình 3 bước và thêm gợi ý triển khai cho `L6b`, `L7`, `C4`, `C5`, `C7` trong `tasks.md`.
- **Tiếp theo:** Review & merge A9 + A5 (PR #12), S10 (PR #13) và C9 + C8; rồi làm L6b, L7, C4/C5/C7.

## 2026-11-16 — Thẻ tiếng Nhật trên trang Học (S10)

- **Người làm:** Trọng Phát.
- **Đã xong:** hiện từ và ví dụ có furigana, kèm nghĩa và cách đọc nếu có. Bìa lấy màu từ bộ thẻ. Hoàn tác hiện thẻ do core trả về.
- **Kiểm tra:** 70 bài test qua. Edge chạy hết một lượt với dữ liệu mẫu, kiểm tra phím tắt và ví dụ dài ở 375 px.
- **Tiếp theo:** gửi S10 để review cùng các thay đổi đợt 2.

## 2026-11-16 — Chọn màu bìa trong Album (A5)

- **Người làm:** Banana (`tanphat-trinh`, `trinhphat2931@gmail.com`).
- **Đã xong:** `#deck-dialog` dùng `color-picker` chung với đủ 6 màu, chọn sẵn `deck.color`; form lưu màu qua `updateDeck()`. Giữ nguyên chức năng A9, không sửa phần chung hoặc trang khác.
- **Kiểm tra:** 74 test Node; kiểm tra chọn sẵn, mũi tên đổi radio, lưu/mở lại, Esc hủy ở 1440/375px. Album và Trang chủ đọc đúng màu mới. Ảnh tại `pages/album/screenshots/album-a5-*.png`.
- **Vướng mắc:** Study vẫn dùng `COVER_COLORS[index % ...]` trên main hiện tại, nên chưa hiện màu mới. Đây là phần S10 của thành viên 4; không sửa vượt phạm vi. A5 chưa đánh dấu Xong toàn bộ vì còn phụ thuộc này.
- **Tiếp theo:** review nhánh `feature/album-a9`, chờ S10 để kiểm tra lại đồng bộ màu cả 3 trang. Chưa tạo PR hoặc merge.

## 2026-11-16 — Thẻ tiếng Nhật trong Album (A9)

- **Người làm:** Banana (`tanphat-trinh`, `trinhphat2931@gmail.com`).
- **Đã xong:** A9 trên nhánh `feature/album-a9`, từ `main` `df8aaeb`: mặt trước và ví dụ có furigana, nghĩa/cách đọc ở mặt sau, ẩn trường trống; tìm cả 4 trường, bỏ furigana khi tìm và xác nhận xóa; hộp sửa đủ 4 ô; bìa dùng `deck.color`. Giữ lịch ôn và trường JLPT trong dữ liệu, không hiện JLPT trên giao diện. Cập nhật trạng thái A9.
- **Kiểm tra:** 74/74 test Node; 75 kiểm tra Chromium về A9, chức năng Album cũ, XSS, bàn phím, giảm chuyển động, nội dung dài, kích thước 1440/1280/768/375/320px. Luồng tạo bộ → thêm thẻ → Album sửa → học/chấm/hoàn tác → Trang chủ → Album qua ở 1440 và 375px. Báo cáo và ảnh chụp trình duyệt tại [pages/album/REVIEW.md](../pages/album/REVIEW.md).
- **Quyết định:** chỉ sửa Album và cập nhật tiến độ; giữ bố cục/điều hướng chung, không làm thêm A5, không thêm dependency. Không tạo PR hoặc merge theo yêu cầu người dùng.
- **Tiếp theo:** người dùng duyệt branch và ảnh trước khi cho phép tạo PR; phần chọn màu trong hộp sửa bộ vẫn thuộc A5.
- **Vướng mắc:** không có lỗi JavaScript trong các luồng kiểm tra; Cloud chặn Google Fonts nên ảnh dùng font dự phòng. Server cục bộ trả 404 cho `/favicon.ico` vốn chưa có ở `main`; không sửa phần chung để xử lý hai lỗi tài nguyên này.

## 2026-11-16 — Bỏ JLPT khỏi giao diện, chỉnh việc đợt 2

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - `product.md` › Thẻ tiếng Nhật: thêm câu "giao diện chưa dùng trường `jlpt`" dưới bảng trường; danh sách trang còn phải làm trỏ tới A9, C9, S10, bỏ `jlpt` khỏi dòng Tạo thẻ.
  - `tasks.md`: A9, S10 bỏ badge JLPT, mặt sau gọn lại (nghĩa, kèm cách đọc và ví dụ nếu có); S10 bỏ đường kẻ mảnh; A9 hộp thoại sửa thẻ còn 4 ô; C9 mỗi dòng 4 ô, bỏ nút "Thêm chi tiết" và `CARD_FIELDS`, `JLPT_LEVELS`; L6b chỉ cần A9, C9, S10; viết lại dòng "Đợt 2".
  - Không sửa code. Nhánh `docs/bo-jlpt-giao-dien`.
- **Quyết định:** giao diện không dùng JLPT (ghi ở [product.md](product.md#thẻ-tiếng-nhật)); A9, C9, S10 bỏ badge và ô JLPT, bỏ nút "Thêm chi tiết"; L6b chỉ cần A9, C9, S10.
- **Tiếp theo:** Thành viên 2, 3, 4 làm A9 + A5, C9 + C8, S10; rồi L6b, L7, L9.

## 2026-11-16 — Chuẩn bị đợt 2 (L14, H9)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - L14: class `color-picker` (6 chấm màu bìa, radio dùng được bằng bàn phím, ô đang chọn có viền và dấu ✓) và kiểu chữ furigana (`rt` 0.5em màu `--text-2`, khối chứa `<ruby>` giãn dòng gấp đôi) trong `styles/components.css`. Thêm mẫu vào styleguide, ghi vào bảng class (conventions.md) và design.md › Thành phần.
  - H9: Trang chủ bỏ `COVER_COLORS`, bìa dùng thẳng `deck.color`; đã so với `?seed`, màu từng bộ trùng Album.
  - Ghi việc đợt 2 vào tasks.md: A9, C9, S10 mới; sửa A5, C2, C3, C8, L6b; ghi chú đầu mục Album, Tạo thẻ, Học rút còn 1 câu.
  - Test: 70/70 (không sửa `core/`). Đã thử trên trình duyệt: ô chọn màu bấm được bằng chuột và mũi tên, có vòng focus; furigana không đè dòng trên, kể cả trên mặt thẻ chữ to; rộng 375px không cuộn ngang; Console không có lỗi.
  - Nhánh `core/chuan-bi-dot-2`.
- **Quyết định:** ghi việc đợt 2 thành A9, C9, S10; L6b làm sau cả 3.
- **Tiếp theo:** Thành viên 2, 3, 4 làm A9 + A5, C9 + C8, S10; rồi L6b, L7, L9.

## 2026-11-14 — Thẻ tiếng Nhật, màu bìa, sửa lỗi core (L6, B1–B5)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - `Card` đổi sang `term`, `meaning`, `reading`, `example`, `jlpt` (`core/models.js`, `core/repo.js`). `term`, `meaning` bắt buộc; `jlpt` chỉ nhận `''`, `N5`…`N1`.
  - Lớp tương thích tạm `core/card-compat.js`: đọc thẻ cũ `front`/`back` thành `term`/`meaning`, thẻ trả ra kèm `front`/`back`, repo nhận `{ front, back }`, storage chỉ lưu trường mới. Bỏ ở L6b.
  - `core/furigana.js`: `parseFurigana`, `plainFurigana`, `renderFurigana` cho cú pháp `漢字[かんじ]`.
  - Màu bìa: `DECK_COLORS`, `deck.color`; bộ mới lấy màu kế tiếp; bộ cũ đọc ra màu theo thứ tự như các trang tính trước đây.
  - Sửa B1 (`h()` gán `value` sau khi có con), B2 (số thẻ mới mỗi ngày bỏ trống), B3 (`undo()` trả về thẻ), B4 (`Object.hasOwn` trong `storage.get`), B5 (chú thích `fuzzRange`, ranh giới `formatSpan`, ghi lượt ôn trước thẻ). Mỗi lỗi có test, đã chạy thử test đó trên code cũ để chắc nó bắt được lỗi.
  - Dữ liệu mẫu dùng trường mới, mỗi bộ một màu (vẫn là nội dung cũ; bộ tiếng Nhật là L9).
  - Test: 43 → 70.
  - Chỉ sửa chú thích đầu file các trang; giao diện và logic trang giữ nguyên.
  - Đã thử trên Chrome: dữ liệu cũ tạo bằng bản `main` rồi mở nhánh mới (không reset), và dữ liệu mới (`?reset`, `?seed`). Cả 2 trường hợp: 4 trang đủ thẻ và bìa, màu bìa từng bộ giống `main`, học được một lượt, Console không có lỗi. Thẻ vừa chấm được ghi lại chỉ với trường mới.
  - Nhánh `core/the-tieng-nhat`.
- **Quyết định:**
  - Ngoặc furigana rỗng (`漢字[]`) giữ nguyên là chữ, như ngoặc không khớp.
  - `jlpt` phân biệt hoa thường: `n5` là sai.
  - Bộ cũ chưa có màu chỉ được ghi màu khi bộ đó được lưu lại; đọc thôi thì không ghi.
- **Tiếp theo:** Album, Tạo thẻ, Học đổi sang trường mới và `deck.color` (việc cụ thể ở đầu mục từng trang trong [tasks.md](tasks.md)), rồi L6b. Sau đó L7 (bật/tắt furigana) và L9 (dữ liệu mẫu tiếng Nhật).
- **Vướng mắc:**
  - Thông báo lỗi giờ nói "Từ" / "Nghĩa" (VD "Từ không được để trống."), trong khi giao diện Album và Tạo thẻ vẫn ghi "Mặt trước" / "Mặt sau". Hai trang đó tự kiểm tra ô trống trước khi lưu nên hiếm gặp; hết lệch khi các trang đổi sang trường mới.
  - `python -m http.server` không cấm trình duyệt lưu cache. Chuyển nhánh xong mà trang vẫn chạy code cũ thì tải lại bằng Ctrl+F5 (hoặc bật "Disable cache" trong DevTools).

## 2026-11-13 — Đồng bộ màu bìa trang Học (S1)

- Bìa trên màn chọn bộ dùng cùng bảng màu và thứ tự với Album, kể cả bộ chưa có thẻ cần học.

## 2026-11-13 — Thiết kế lại trang Học (S1–S8)

- **Đã xong:** bố cục chọn bộ, phiên ôn và màn hoàn thành. Thêm nút duyệt thẻ trên màn hình và hiển thị vị trí trong hàng đợi.
- **Quyết định:** dùng bảng màu và thành phần của Nhớ Lâu. Giữ lịch ôn, cách tính bộ đếm và phím tắt hiện có.
- **Kiểm tra:** 43 test hiện có đã qua.

## 2026-11-13 — Thao tác với flashcard (S2–S3)

- **Người làm:** Trọng Phát.
- **Đã xong:** lật qua lại bằng Space hoặc bấm thẻ, đặt gợi ý phím ở đáy thẻ, hiện bốn nút chấm ngay và hỗ trợ phím mũi tên để xem thẻ trước hoặc sau trong hàng đợi.
- **Kiểm tra:** 37 test qua. Edge xác nhận Space không chấm điểm kể cả khi nút chấm đang được focus, mũi tên dừng ở hai đầu và bốn nút vẫn nằm trên một hàng ở 375 px.

## 2026-11-11 — Deploy lên Vercel

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - Deploy `main` lên Vercel bằng CLI, project `nho-lau`. Link ghi trong README.
  - Thêm `.vercelignore`, để không đưa tài liệu, test, `pages/styleguide/` và `package.json` lên Vercel.
  - Đã thử trên link thật với `?seed`. Cả 4 trang nạp đủ file, không file nào 404, Console không có lỗi.
- **Quyết định:**
  - Deploy trên Vercel thay cho GitHub Pages.
  - Tạm giữ `dev/dev.js` để demo bằng `?seed`.
  - Cách deploy lại và việc dọn code trước khi nộp ghi ở [conventions.md › Trước khi nộp](conventions.md#trước-khi-nộp--deploy).
- **Tiếp theo:** mỗi lần merge vào `main` thì Tiến Phát chạy `vercel deploy --prod`. Lúc nộp bài thì dọn code (L5).
- **Vướng mắc:** chưa nối được Vercel với repo GitHub: app Vercel trên GitHub chưa có quyền vào repo. Muốn merge xong tự deploy thì cấp quyền trong GitHub › Settings › Applications › Vercel, rồi chạy `vercel git connect`.

## 2026-11-11 — Tiến độ sau 4 PR đầu tiên (L3)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - Cả 4 trang đã vào `main`:
    - [PR #1](https://github.com/ngphat516/Nihongo-Flashcard/pull/1): trang Học (S1–S8);
    - [PR #2](https://github.com/ngphat516/Nihongo-Flashcard/pull/2): Album (A1–A8);
    - [PR #3](https://github.com/ngphat516/Nihongo-Flashcard/pull/3): Tạo thẻ (C1–C3);
    - [PR #4](https://github.com/ngphat516/Nihongo-Flashcard/pull/4): Trang chủ (H1–H8).

    Chi tiết từng trang ở các mục bên dưới. Không trang nào còn khung `.todo` hay đoạn `DEMO`.
  - Chạy thử luồng chính sau PR #3, bắt đầu từ `?reset`:
    - tạo bộ 2 thẻ ở Tạo thẻ;
    - bấm "Học ngay", chấm Tốt: bộ đếm thành 1 Mới, 1 Đang học;
    - mở Album: thấy bộ đó với badge Mới và Đang học;
    - từ Album bấm "+ Thêm thẻ": mở đúng bộ ở Tạo thẻ.
  - Sau PR #4, Trang chủ với `?seed` có đủ lời chào, heatmap, bìa các bộ, biểu đồ 6 tháng, không cuộn ngang. Console không có lỗi ở mọi bước. `npm test` 43/43 (thêm 6 test số liệu Trang chủ trong `pages/home/analytics.test.js`).
  - Cập nhật tài liệu theo code đã merge:
    - `tasks.md`:
      - ghi trang nào đã tự tránh lỗi B2, B3, B4;
      - ghi chỗ mỗi trang phải đổi khi làm L6;
      - L13 làm được vì đã có bìa thật.
    - `architecture.md`: thêm file mới của Album và Trang chủ; `npm test` chạy cả test trong `pages/home/`.
    - `product.md`:
      - phần Thẻ tiếng Nhật ghi cả 3 trang phải đổi;
      - bỏ mục "Giao diện mới" khỏi "Đã chốt, chưa làm" vì đã làm xong.
    - `AGENTS.md`: bỏ bước "thay khung `.todo`", vì không trang nào còn khung đó.
- **Quyết định:** chỗ cần đổi ở mỗi trang khi làm L6 ghi ở đầu mục của trang đó trong `tasks.md`, dòng L6 trỏ tới đó, để người làm trang thấy ngay trong phần việc của mình.
- **Tiếp theo:**
  - **L6** (thẻ tiếng Nhật + màu bìa), sửa luôn B1–B5. Đây là việc đang chặn nhiều nhất:
    - L7, L9, C8 và màu bìa của A5 đều cần L6;
    - sau L6, 3 trang Album, Tạo thẻ, Học phải đổi mặt thẻ.
  - **L2:** bật bảo vệ `main`, điền `CODEOWNERS`.
  - **Việc "Nên có" / "Nếu kịp" khác:** C4, C5, C7, L13, L8 (cách lưu lịch ôn chưa chốt).
  - **L5** (kiểm thử cuối) khi các việc trên xong.
- **Vướng mắc:**
  - `main` chưa có bảo vệ. PR #1–#3 do chính người mở PR merge, PR #4 do Tiến Phát merge; không PR nào có lượt review trên GitHub (L2, L3).
  - Lỗi B4 vẫn hiện ra ở 2 trang:
    - `pages/album/?deck=constructor` hiện một bộ tên "Object";
    - `pages/study/?deck=constructor` báo "Xong rồi!" thay vì "Không tìm thấy".

## 2026-11-11 — Chuẩn bị PR Trang chủ (H1–H8)

- **Người làm:** Codex, theo yêu cầu người dùng.
- **Đã xong:** cập nhật H1–H8 thành Xong trong `tasks.md`; xóa 3 screenshot tạm trong `pages/home/screenshots/`; cập nhật ghi chú trạng thái trong `pages/home/REVIEW.md`. Giữ nguyên toàn bộ chức năng và thiết kế Home.
- **Kiểm tra:** đã fetch `main` mới nhất (`3be1e12`), nhánh Home đã chứa commit này và không xung đột. Chạy lại `npm test`: 43/43 qua; 84 kiểm tra Chromium qua; kiểm tra bổ sung `?seed` → `?reset` ở 375px qua; `git diff --check` sạch.
- **Tiếp theo:** tạo PR `feature/home` → `main` để nhóm review, không tự merge.
- **Điểm cần nhóm review:** ghi chú giới hạn 53 tuần/12 tháng lịch và Google Fonts trong `pages/home/REVIEW.md` vẫn được giữ nguyên; không thay đổi logic để tự chốt các điểm này.

## 2026-11-11 — Trang Tạo thẻ (C1, C2, C3)

- **Người làm:** Tiến Phát (Tiến Phát nhận C1–C3 thay Thành viên 3).
- **Đã xong:**
  - Trang Tạo thẻ thành nơi soạn một bộ thẻ: `pages/create/` tạo bộ mới, `?deck=<id>` sửa bộ đó. Dropdown chọn bộ, ô tên / số thẻ mới mỗi ngày / mô tả, danh sách dòng thẻ 2 mặt có nút xóa, nút "Thêm thẻ", thanh Lưu dính ở đáy (Ctrl+Enter cũng lưu).
  - Kiểm tra mọi ô trước khi ghi; nhắc thẻ trùng mặt trước; hỏi xác nhận khi xóa thẻ đã lưu, khi đổi bộ lúc còn thay đổi chưa lưu, và khi rời trang.
  - Xóa khung `.todo` và đoạn `DEMO` của trang. Tách `card-rows.js` (dòng thẻ) và `feedback.js` (báo lỗi, toast, hộp xác nhận) để `create.js` không quá dài.
  - Đã thử với `?seed`, `?reset`, `?deck=` sai id, ở 375px, 800px, 1280px: không cuộn ngang, Console không có lỗi. Sửa thẻ đã ôn vẫn giữ nguyên tiến độ SM-2. `npm test` 37/37.
  - Nhánh `feature/create`.
- **Quyết định:**
  - Làm bản đơn giản theo yêu cầu của Tiến Phát: thẻ giữ 2 mặt `front`/`back`, không chờ L6; khi làm L6 thì đổi ô nhập của mỗi dòng.
  - Một trang vừa tạo vừa sửa bộ, lưu một lần cho cả bộ, thay cho form thêm từng thẻ.
  - Bỏ C6 (danh sách thẻ đã thay nó); C4, C5 để sau; C8 vẫn chờ L6.
  - Cảnh báo thẻ trùng dùng chữ phụ `--text-2` kèm icon `triangle-alert`, không dùng màu vàng, vì `tokens.css` chưa có màu cảnh báo.
  - Trang chỉ đổi tham số `deck` trên URL, giữ nguyên tham số khác, để `?seed` / `?reset` của `dev.js` vẫn chạy.
- **Tiếp theo:** L6 (thẻ tiếng Nhật), rồi đổi ô nhập của trang Tạo thẻ.

## 2026-11-11 — Trang Album (A1–A8)

- **Người làm:** Thành viên 2.
- **Đã xong:**
  - A1: lưới bìa `cover`; cả bìa là một link tới `routes.album(id)`. Màu bìa lấy theo thứ tự `i % 6` vì chưa có L6.
  - A2, A3: trang chi tiết bộ gồm tên, mô tả, bộ đếm Mới / Đang học / Đến hạn hôm nay, nút Học ngay, Thêm thẻ, Sửa bộ, Xóa bộ; lưới thẻ lật (`flashcard`) kèm badge trạng thái và hạn ôn.
  - A4: sửa thẻ trong dialog (Ctrl+Enter để lưu, lỗi nhập liệu hiện trong dialog), xóa thẻ có hỏi xác nhận.
  - A5: sửa tên, mô tả, thẻ mới mỗi ngày; xóa bộ có hỏi xác nhận, xóa xong về lưới. Chưa có chọn màu bìa (cần L6).
  - A6: tìm theo nội dung 2 mặt, gõ không dấu vẫn ra; lọc bằng `chip` (chip "Đang học" gồm cả thẻ Học lại); sắp xếp mới tạo trước / sắp đến hạn trước (thẻ mới xếp cuối).
  - A7: nút "Học lại từ đầu" (có hỏi xác nhận) ở thẻ đã học.
  - A8: chưa có bộ nào, `?deck=` sai id, bộ chưa có thẻ.
  - Chia file: `album.js` (điểm vào + lưới), `detail.js` (chi tiết bộ), `ui.js` (dialog, toast).
  - Đã thử với `?seed` và `?reset` ở 1280px và 375px: không cuộn ngang, Console không có lỗi. Kịch bản chạy thử bấm qua cả A1–A8 trên Chrome.
  - Nhánh `feature/album`.
- **Quyết định:**
  - Mỗi màn hình một nút chính: lưới bộ là "+ Tạo bộ mới"; chi tiết bộ là "Học ngay", hoặc "+ Thêm thẻ đầu tiên" khi bộ chưa có thẻ.
  - Ô thẻ mới mỗi ngày để trống thì trang báo lỗi, không gửi xuống `updateDeck` (tránh lỗi B2).
  - Xóa thẻ và "Học lại từ đầu" đều hỏi xác nhận, vì không hoàn tác được.
- **Tiếp theo:** khi L6 xong: đổi `COVER_COLORS[i % 6]` trong `album.js` sang `deck.color`, sửa `cardFront` / `cardBack` ở đầu `detail.js` theo trường mới (gắn `lang="ja"`), thêm chọn màu bìa vào dialog sửa bộ (A5).
- **Vướng mắc:** `?deck=constructor` vẫn hiện như một bộ có thật cho tới khi Tiến Phát sửa lỗi B4 trong `core/storage.js`.

## 2026-11-11 — Trang Học (S1–S8)

- **Người làm:** Trọng Phát.
- **Đã xong:** luồng chọn bộ, lật thẻ, chấm điểm, xem kết quả và tiếp tục khi thẻ đến hạn. Hoàn tác hiện lại đúng thẻ vừa chấm kể cả khi thẻ khác đến hạn. Dùng các thành phần chung của styleguide, bỏ nút phát âm theo phạm vi sản phẩm. Bản triển khai ở nhánh `feature/study`.
- **Kiểm tra:** 37 test qua. Đã thử trên Edge với `?seed`, `?reset`, mã bộ sai, phím tắt, hoàn tác, tự tiếp tục, chế độ giảm chuyển động và màn hình 375px.
- **Tiếp theo:** mở PR cho Tiến Phát review. Khi L6 xong, cập nhật mặt thẻ theo cấu trúc thẻ tiếng Nhật.

## 2026-11-11 — Cột điều hướng và khung Trang chủ (L12)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - Thay header ngang bằng cột điều hướng ở cả 4 trang và styleguide, làm giống cột icon trong mẫu: cột nổi bo góc, logo, 4 nút tròn chỉ có icon Lucide (rê chuột hoặc Tab tới thì hiện tên), nút furigana ở đáy. Dưới 768px thành thanh tab 5 ô ở đáy, có nhãn chữ.
  - Thêm biến `--rail-width`, `--tabbar-height`; đổi `--z-header` thành `--z-nav`; toast nằm giữa phần nội dung và nổi trên thanh tab.
  - Mục đang chọn (cột điều hướng và chip) đổi từ nền xanh nhạt sang xanh matcha đậm, chữ trắng.
  - Dựng khung 2 cột Trang chủ (`pages/home/home.css`), mỗi khối là một ô `.todo` ghi mã task: `#greeting` (H7), `#summary` (H2), `#today` (H3, H4), `#heatmap` (H1, H5), `#chart` (H8). Trang khác giữ nguyên ô `.todo`.
  - Đã thử ở 375px, 800px, 1024px, 1280px: không cuộn ngang, Console không có lỗi.
  - Nhánh `styles/giao-dien-matcha`.
- **Quyết định:**
  - Làm thẳng, không qua prototype. Đã chốt: cột rộng 72px, thanh tab cao 64px, panel phải 300px, logo chữ 覚.
  - Tiến Phát xem bản đầu, thấy chưa giống mẫu, nên chốt lại 2 quyết định của vòng hỏi đáp trước:
    - Bỏ nhãn chữ trên cột ở màn hình rộng, thay bằng tooltip; điện thoại vẫn có nhãn.
    - Mục đang chọn dùng xanh matcha đậm thay cho xanh nhạt (mẫu dùng màu đen).
  - Trang chủ chia 2 cột từ 1024px chứ không phải 768px, vì ở 768px cột chính còn quá hẹp ([design.md › Trang chủ](design.md#trang-chủ)).
  - Bo góc, bóng, cỡ tiêu đề để sau, thành task L13.
  - H7 còn lời chào và chuỗi ngày, vì khung đã làm trong L12.
- **Tiếp theo:**
  - Thành viên làm trang của mình trên khung mới: thay ô `.todo` và đoạn `DEMO`.
  - L6 (thẻ tiếng Nhật + `Deck.color`), rồi L7 nối nút furigana.

## 2026-11-11 — Màu và chữ mới, tài liệu giao diện (L11)

- **Người làm:** Tiến Phát.
- **Đã xong:**
  - Học theo một mẫu dashboard giáo dục, chốt qua 2 vòng hỏi đáp.
  - Đổi `styles/tokens.css`: màu chính xanh matcha `#527a2e`, nền xám ánh lục, heatmap xanh, 6 màu bìa pastel, biến cho biểu đồ.
  - Font Plus Jakarta Sans + Noto Sans JP; chữ có `lang="ja"` dùng Noto Sans JP.
  - Thêm class `chip` và `cover` vào `components.css`, cập nhật styleguide.
  - Viết `docs/design.md`; sửa product, conventions, tasks, `AGENTS.md`.
  - Nhánh `styles/giao-dien-matcha`.
- **Quyết định:** chi tiết ở [design.md](design.md) và [product.md](product.md#đã-chốt-chưa-làm).
  - Bố cục: cột icon bên trái (điện thoại: thanh tab ở đáy); Trang chủ 2 cột với panel phải gồm lời chào, chuỗi ngày, 4 ô thống kê, biểu đồ lượt ôn 6 tháng.
  - Màu chính chỉ cho hành động; màu trạng thái và chấm điểm giữ theo Anki.
  - Bộ thẻ có màu bìa (`deck.color`, làm cùng L6).
  - Nút furigana ở cuối cột điều hướng, trình duyệt nhớ lựa chọn.
  - Bỏ các phần xã hội của mẫu (bạn bè, đánh giá sao, xếp hạng…).
  - Icon dùng Lucide, chép SVG vào HTML.
  - Thêm task L11, L12, H7, H8, C8.
- **Tiếp theo:** L6 (thẻ tiếng Nhật + `Deck.color`); L12 làm prototype trên `prototype/giao-dien-moi` để chốt bo góc, bóng, cỡ tiêu đề, rồi làm cột điều hướng.

## 2026-11-11 — Bộ tài liệu `docs/` (L10)

- **Người làm:** Tiến Phát.
- **Đã xong:** chuyển `TASKS.md` thành `docs/tasks.md` (thêm cột trạng thái, task L6–L10, bảng lỗi B1–B5, bỏ S9); viết `docs/product.md`, `docs/architecture.md`, `docs/conventions.md` và file này; thêm `AGENTS.md` + `CLAUDE.md` cho agent; rút gọn `README.md`. Nhánh `docs/tai-lieu-du-an`.
- **Quyết định:** tài liệu để trong `docs/`, viết bằng tiếng Việt. Mỗi thông tin chỉ ghi ở một file (bảng ở [conventions.md › Tài liệu](conventions.md#tài-liệu)). Mỗi PR cập nhật `tasks.md` và thêm một mục vào nhật ký này.
- **Tiếp theo:** L6 thẻ tiếng Nhật, sửa luôn B1–B5; L2 bật bảo vệ nhánh `main`, điền `CODEOWNERS`.
- **Vướng mắc:** đề bài và hạn nộp chưa có trong repo. Các câu hỏi còn mở ghi ở [product.md › Chưa chốt](product.md#chưa-chốt).

## 2026-11-10 — Hệ thống giao diện (L4)

- **Người làm:** Tiến Phát.
- **Đã xong:** `styles/tokens.css`, `styles/components.css`, font Noto Sans JP, trang `pages/styleguide/`, đổi tên class sang kiểu Bootstrap ở 4 trang. Commit `e80b4a2`, 37/37 test xanh.
- **Quyết định:**
  - Giao diện: chỉ CSS tự viết (bỏ ý dùng Tailwind và thư viện Bootstrap), không có JS cho component, bỏ dark mode, tên class kiểu Bootstrap, `base.css` `@import` 2 file mới nên 4 file HTML không phải sửa. Styleguide là công cụ dev, xóa trước khi nộp.
  - Sản phẩm: app chỉ để học tiếng Nhật, có furigana, không có âm thanh. Thẻ sẽ có trường riêng (`term`, `meaning`, …). Furigana là nút bật/tắt chung. Đổi được chiều học. Giai đoạn sau có thêm dạng bài tập, ghi chú. Chi tiết ở [product.md](product.md).
- **Vướng mắc:** Claude trên web không push được (Claude GitHub App chưa được cài cho tài khoản sở hữu repo). Commit được chuyển về máy Tiến Phát bằng git bundle rồi push thẳng lên `main`, không qua PR.

## 2026-11-10 — Review `core/` và chốt cấu trúc code

- **Người làm:** Tiến Phát.
- **Đã xong:** review toàn bộ `core/`, 4 trang, CSS và test. 37/37 test xanh, kể cả khi chạy ở 5 múi giờ khác nhau; SM-2 khớp với Anki. Tìm ra 4 lỗi và vài điểm nhỏ, ghi ở [tasks.md › Lỗi đã biết](tasks.md#lỗi-đã-biết-trong-core) (B1–B5).
- **Quyết định:**
  - 4 lỗi để sau, sửa cùng lúc khi làm lại `core/` cho thẻ tiếng Nhật.
  - Cấu trúc: giữ nhiều trang HTML (MPA), header viết sẵn trong 4 file HTML, truyền dữ liệu giữa trang chỉ qua tham số URL trong `routes`, trang import mọi module `core/` trừ `storage.js` và `seed.js`, file trang dài quá khoảng 300 dòng thì tách module. Ghi ở [conventions.md](conventions.md#code).

## 2026-11-10 — Codebase nền (L1)

- **Người làm:** Tiến Phát.
- **Đã xong:** tạo repo; cấu trúc mỗi trang một folder; `core/` (lưu localStorage, SM-2, chọn thẻ, dữ liệu mẫu) với 37 test; CSS chung; khung 4 trang có sẵn khung `.todo` và đoạn `DEMO`; `TASKS.md` phân việc. Commit `41b70c6`.
