import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { closePool, withTransaction } from '../server/db/pool.js';
import { migrate } from './migrate.js';

const DML = 'SELECT, INSERT, UPDATE, DELETE';

function parseDatabaseUrl(value, name) {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error(`${name} cần là URL PostgreSQL (postgres://role:mật-khẩu@host:5432/database).`);
  }
  return url;
}

/** Tên role và mật khẩu của app lấy từ DATABASE_URL của app, để mật khẩu chỉ ghi ở một chỗ (.env). */
export function appRoleFrom(appUrl) {
  const url = parseDatabaseUrl(appUrl, 'APP_DATABASE_URL');
  const name = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name) || name.startsWith('pg_')) {
    throw new Error('Tên role của app cần gồm chữ thường, số, dấu gạch dưới (VD nholau_app).');
  }
  if (password.length < 16) throw new Error('Mật khẩu role của app cần ít nhất 16 ký tự.');
  return { name, password };
}

/** URL của role quản trị: cùng host, port, database với app, khác role và mật khẩu. */
export function adminUrlFrom(appUrl, user, password) {
  if (!user || !password) {
    throw new Error('Cần DATABASE_URL của role migration, hoặc POSTGRES_USER và POSTGRES_PASSWORD (file .env.db).');
  }
  const url = parseDatabaseUrl(appUrl, 'APP_DATABASE_URL');
  url.username = user;
  url.password = password;
  return url.href;
}

/**
 * Chạy bằng role quản trị (DATABASE_URL): tạo hoặc cập nhật role app, chạy migration,
 * rồi cấp cho role app đúng SELECT, INSERT, UPDATE, DELETE trên mọi bảng trừ schema_migrations.
 * Chạy lại nhiều lần không đổi gì thêm; đổi mật khẩu trong APP_DATABASE_URL thì role nhận mật khẩu mới.
 */
export async function prepareDatabase(appUrl, { directory } = {}) {
  const role = appRoleFrom(appUrl);
  const app = pg.escapeIdentifier(role.name);
  await withTransaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('nholau.app_role', 0))");
    const { rows: [admin] } = await client.query('SELECT current_user AS name');
    if (admin.name === role.name) throw new Error('Role của app phải khác role chạy migration.');
    const { rows: [existing] } = await client.query(`SELECT rolsuper OR rolcreatedb OR rolcreaterole
      OR rolreplication OR rolbypassrls AS privileged FROM pg_roles WHERE rolname = $1`, [role.name]);
    if (existing?.privileged) throw new Error(`Role ${role.name} đang có quyền quản trị, không dùng làm role của app.`);
    // Lệnh DDL không nhận tham số $1: tên đã kiểm tra bằng regex, mật khẩu đi qua escapeLiteral.
    await client.query(`${existing ? 'ALTER' : 'CREATE'} ROLE ${app} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
      NOREPLICATION NOBYPASSRLS PASSWORD ${pg.escapeLiteral(role.password)}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${app}`);
    // Bảng do role này tạo sau (VD ai_usage của 002, kể cả khi chạy npm run migrate riêng) tự có quyền DML.
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ${DML} ON TABLES TO ${app}`);
  });
  const applied = await migrate(directory);
  await withTransaction(async client => {
    // Đặt lại đúng 4 quyền trên cả bảng tạo trước bước này; sổ migration chỉ role quản trị đụng tới.
    await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${app}`);
    await client.query(`GRANT ${DML} ON ALL TABLES IN SCHEMA public TO ${app}`);
    await client.query(`REVOKE ALL ON TABLE schema_migrations FROM ${app}`);
  });
  return applied;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const appUrl = process.env.APP_DATABASE_URL;
    // Docker Compose: container migrate chỉ có POSTGRES_* (.env.db) và DATABASE_URL của app, không đọc cả .env.
    process.env.DATABASE_URL ||= adminUrlFrom(appUrl, process.env.POSTGRES_USER, process.env.POSTGRES_PASSWORD);
    const applied = await prepareDatabase(appUrl);
    console.log(applied.length ? `Đã áp dụng: ${applied.join(', ')}.` : 'Database đã cập nhật.',
      `Role ${appRoleFrom(appUrl).name} có ${DML}.`);
  } catch (error) {
    // Chỉ in thông báo lỗi, không in URL hay câu lệnh vì có thể chứa mật khẩu.
    console.error('Không chuẩn bị được database:', error.message, error.code ? `(${error.code})` : '');
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
