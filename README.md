# Học tiếng Nhật bằng flashcard

Web app giúp học từ vựng và kanji tiếng Nhật bằng flashcard. Lịch ôn do thuật toán lặp lại ngắt quãng **SM-2 kiểu Anki** tính, để mỗi thẻ quay lại đúng lúc sắp quên.
HTML / CSS / JavaScript thuần (không framework, không build), dữ liệu lưu trong trình duyệt (`localStorage`).

**Dùng thử:** https://nho-lau-gamma.vercel.app. Mở [link có `?seed`](https://nho-lau-gamma.vercel.app/?seed) để có sẵn 3 bộ thẻ mẫu.

Đồ án nhóm 4 người, đang làm giai đoạn 1 (flashcard). Tiến độ: [docs/process.md](docs/process.md).

Backend đang làm, xem [docs/backend.md](docs/backend.md). Tính năng tạo thẻ bằng AI dùng Gemini API, nên app không hướng tới người dùng dưới 18 tuổi (điều khoản của Gemini API).

## Xem nhanh với dữ liệu mẫu

App mới mở thì trống. Để xem đủ tính năng (heatmap, biểu đồ, chuỗi ngày học):

- Thêm `?seed` vào link, VD https://nho-lau-gamma.vercel.app/?seed: tạo 3 bộ thẻ tiếng Nhật kèm khoảng 4 tháng lịch sử ôn. Đây là **dữ liệu mẫu**, không phải tiến độ học thật.
- Thêm `?reset` để xóa sạch dữ liệu. Lệnh chỉ xóa dữ liệu trong trình duyệt của người mở link, không ảnh hưởng ai khác.

## Chạy thử

ES modules **không chạy** khi mở file trực tiếp (`file://...`), nên phải mở qua server cục bộ:

- **VS Code:** cài extension *Live Server* (VS Code sẽ gợi ý), chuột phải `index.html` → *Open with Live Server*.
- **Hoặc dùng Python:**

  ```bash
  python -m http.server 5500
  ```

  (Mac/Linux dùng `python3`), rồi mở http://localhost:5500

**Dữ liệu mẫu:** http://localhost:5500/?seed và `?reset` như [ở trên](#xem-nhanh-với-dữ-liệu-mẫu). Hoặc gõ trong Console: `dev.seed()` / `dev.reset()`.

## Chạy test

Cần Node.js 24 trở lên. Cài thư viện từ lockfile trước khi chạy test.

```bash
npm ci
npm test
```

Các bộ test tích hợp DB, auth, collections và reviews tự tạo PostgreSQL 16 riêng trên loopback, dùng mật khẩu sinh ngẫu nhiên và xóa dữ liệu tạm sau khi chạy. Nếu Docker hoặc image chưa có, `npm test` ghi rõ các bộ đã bỏ qua. Muốn bắt buộc chạy đầy đủ, dùng:

```bash
docker pull postgres:16-alpine
REQUIRE_TEST_POSTGRES=1 npm test
```

Để nghiệm thu BE14, sau khi tải image, chạy bộ test với service `db` của [Docker Compose BE1](docker-compose.yml):

```bash
TEST_POSTGRES_COMPOSE=1 REQUIRE_TEST_POSTGRES=1 npm test
```

Chế độ này cần Docker Compose có hỗ trợ `!override` (từ 2.24.4), ưu tiên hơn `TEST_POSTGRES_BIN`. Mỗi bộ test tự tạo và dọn một project riêng. [Cấu hình test](tests/helpers/compose.yml) chỉ kế thừa `db`, dùng `tmpfs` và cổng ngẫu nhiên trên `127.0.0.1`. Không cần tạo `.env`, `.env.db` hay khởi động app trước. Test không dùng volume `nholau_pgdata`.

Nếu máy có bộ chương trình PostgreSQL 16 nhưng không có Docker, đặt `TEST_POSTGRES_BIN` trỏ tới thư mục chứa `initdb`, `pg_ctl`, `postgres` (kèm `lib`, `share` và extension `pgcrypto` của bản phân phối). Test tạo cluster tạm riêng, không dùng database đã có. Ví dụ PowerShell:

```powershell
$env:TEST_POSTGRES_BIN = 'C:\pgsql\bin'
$env:REQUIRE_TEST_POSTGRES = '1'
npm test
```

Test xác minh ID token bằng khóa RSA sinh tại chỗ. Test không cần tài khoản Google, Gemini hay `DATABASE_URL` của máy.

## Chạy bằng Docker

Chạy web, API và PostgreSQL 16 giống bản thật. Cần Docker (Windows, Mac: Docker Desktop).

1. Tạo 2 file bí mật từ file mẫu. Cả hai đã có trong `.gitignore`, không commit:

   ```bash
   cp .env.example .env
   cp .env.db.example .env.db
   ```

   - `.env.db`: điền `POSTGRES_PASSWORD`, mật khẩu role quản trị `nholau_admin`. Chỉ container `db` và `migrate` đọc file này.
   - `.env`: app đọc file này. Điền `DATABASE_URL=postgres://nholau_app:<mật-khẩu-app>@db:5432/nholau` (mật khẩu khác `POSTGRES_PASSWORD`, ít nhất 16 ký tự) và `JWT_SECRET`. Đăng nhập Google cần thêm `GOOGLE_CLIENT_ID`.

   Tạo chuỗi ngẫu nhiên bằng Node. Mật khẩu dùng dạng hex để không phải mã hóa ký tự đặc biệt trong URL:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```

   Lệnh đầu cho mỗi mật khẩu, lệnh sau cho `JWT_SECRET`.

2. Chạy rồi mở http://localhost:3000:

   ```bash
   docker compose up --build
   ```

   Thứ tự khởi động: `db` sẵn sàng → `migrate` chạy `db/prepare.js` bằng role quản trị rồi thoát → `app` lên. `db/prepare.js` tạo hoặc cập nhật role `nholau_app` theo `DATABASE_URL` trong `.env`, chạy migration, cấp `SELECT, INSERT, UPDATE, DELETE` trên mọi bảng trừ `schema_migrations`. App chỉ nhận `DATABASE_URL` của `nholau_app`.

- Dừng: `Ctrl+C` hoặc `docker compose down`. Dữ liệu nằm trong volume `nholau_pgdata`, vẫn còn sau khi dừng. `docker compose down -v` **xóa hết dữ liệu**.
- `POSTGRES_PASSWORD` chỉ có tác dụng lần đầu tạo volume. Đổi mật khẩu app: sửa `DATABASE_URL` trong `.env` rồi `docker compose up -d`, bước `migrate` đặt mật khẩu mới cho `nholau_app`.
- Container `db` không mở port ra máy. Cần nối bằng công cụ quản lý DB thì tạo `docker-compose.override.yml` (đã gitignore) gắn `127.0.0.1:5432:5432` cho `db`.
- Xem log: `docker compose logs migrate app`.

### Chạy bản thật (`--profile prod`)

Trên máy chạy server, `.env` đặt `NODE_ENV=production`, `DEV_AUTH=0`, `JWT_SECRET` khác bản local và `CLOUDFLARE_TUNNEL_TOKEN` của Tunnel tạo trên dashboard Cloudflare (public hostname trỏ vào `http://app:3000`). Rồi chạy:

```bash
docker compose --profile prod up -d --build
```

Profile `prod` bật thêm `tunnel` (cloudflared), chỉ lên khi `app` trả `GET /api/health` thành công, và `backup` (mục dưới). Mọi service tự chạy lại khi Docker khởi động lại. Cập nhật code: `git pull` rồi chạy lại lệnh trên.

### Backup và khôi phục

Service `backup` dump toàn bộ database ra `backups/nholau-<ngày>_<giờ>.sql.gz` trên máy chạy server, giữ 14 bản mới nhất. Nó xem mỗi giờ một lần, bản mới nhất cũ hơn 23 giờ thì dump, nên máy tắt qua đêm bật lại vẫn có bản trong ngày. File chứa email và toàn bộ thẻ của người dùng: `backups/` đã gitignore, không gửi file cho ai.

Backup nằm cùng ổ với database thì hỏng ổ là mất cả hai. Đặt `BACKUP_DIR` trong `.env` thành thư mục đồng bộ lên mạng (VD OneDrive) rồi chạy lại lệnh `up` ở trên.

- Dump ngay: `docker compose run --rm backup now`
- Xem log: `docker compose logs backup`

Khôi phục từ một file trong `backups/`:

```bash
docker compose stop app backup
docker compose run --rm backup restore nholau-2026-12-13_030000.sql.gz
docker compose --profile prod up -d
```

- `restore` không chạy khi còn kết nối vào database, nên phải dừng `app` trước.
- Trước khi xóa database đang có, `restore` dump nó ra `backups/truoc-khoi-phuc-*.sql.gz` (không bị dọn tự động), rồi tạo lại database và nạp file.
- File backup không chứa quyền của `nholau_app`. Lệnh `up` sau cùng chạy `migrate` để cấp lại.
- Muốn xem một bản backup mà không đụng database thật: thêm `-e RESTORE_DB=nholau_thu` vào lệnh `restore` (không cần dừng app).

## Chạy migration PostgreSQL

Docker Compose tự chạy bước này ([Chạy bằng Docker](#chạy-bằng-docker)). Với PostgreSQL ngoài Docker, chạy `node db/prepare.js` trong tiến trình riêng với 2 biến:

- `DATABASE_URL`: role migration sở hữu database.
- `APP_DATABASE_URL`: `DATABASE_URL` của app, role riêng (VD `nholau_app`) không sở hữu bảng, không có quyền quản trị.

Lệnh tạo hoặc cập nhật role app, chạy migration như `npm run migrate`, rồi cấp đúng `SELECT, INSERT, UPDATE, DELETE` trên mọi bảng trừ `schema_migrations`. Bảng do migration thêm sau (VD `ai_usage`) tự có quyền nhờ `ALTER DEFAULT PRIVILEGES`, kể cả khi chỉ chạy `npm run migrate` bằng cùng role migration.

Đặt `PGSSLMODE=disable` trong mạng Docker nội bộ hoặc `require` khi nối DB từ xa. Nếu DB dùng CA riêng, cấp chứng chỉ CA cho Node qua `NODE_EXTRA_CA_CERTS`.

## Thử AI tạo thẻ từ PDF

Nút "Tạo từ PDF" ở trang Tạo thẻ cần đăng nhập và chạy qua server Node (bản tĩnh như Live Server hay Vercel không có `/api`). Chép `.env.example` thành `.env` (đã gitignore), điền `DATABASE_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, rồi:

- `GEMINI_API_KEY`: key lấy ở Google AI Studio. Không commit, không dán vào issue/PR.
- `AI_MOCK=1`: trả thẻ mẫu, không gọi Gemini (dùng khi chưa có key). `npm test` luôn chạy như vậy.
- `AI_DAILY_LIMIT`: số lượt mỗi người mỗi ngày (mặc định 10).

```bash
npm run migrate
node --env-file=.env server/index.js
```

Chữ trong PDF được gửi tới Google Gemini; gói Free của Gemini có thể dùng dữ liệu này để cải thiện sản phẩm, nên đừng dùng tài liệu riêng tư.

## Tài liệu

| File | Nội dung |
|---|---|
| [docs/product.md](docs/product.md) | App làm gì, từ ngữ của dự án, phạm vi, lộ trình |
| [docs/design.md](docs/design.md) | Giao diện: màu, chữ, bố cục, thành phần, icon |
| [docs/architecture.md](docs/architecture.md) | Cấu trúc thư mục, 4 trang, API dữ liệu, thuật toán SM-2 |
| [docs/conventions.md](docs/conventions.md) | Luật code, CSS và tên class, nhánh/PR, trước khi nộp |
| [docs/tasks.md](docs/tasks.md) | Phân việc, mã task, trạng thái |
| [docs/process.md](docs/process.md) | Nhật ký tiến độ |
| [AGENTS.md](AGENTS.md) | Hướng dẫn cho AI agent (Claude Code đọc qua `CLAUDE.md`) |

Thành viên mới: đọc `tasks.md` để biết việc của mình, rồi `conventions.md` trước khi code.
