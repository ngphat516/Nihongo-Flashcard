import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import pg from 'pg';
import { migrate } from '../db/migrate.js';
import { adminUrlFrom, appRoleFrom, prepareDatabase } from '../db/prepare.js';
import { closePool, query } from '../server/db/pool.js';
import { postgresUnavailable, startTestDatabase } from './helpers/postgres.js';

const DML = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
const secret = 'a'.repeat(32);

test('đọc role app và dựng URL quản trị từ DATABASE_URL của app', () => {
  const app = 'postgres://nholau_app:' + secret + '@db:5432/nholau';
  assert.deepEqual(appRoleFrom(app), { name: 'nholau_app', password: secret });
  assert.equal(appRoleFrom('postgres://nholau_app:p%40ss%2Fword-123456@db/nholau').password, 'p@ss/word-123456');
  const admin = new URL(adminUrlFrom(app, 'nholau_admin', 'mật khẩu @/:?#'));
  assert.deepEqual([admin.hostname, admin.port, admin.pathname], ['db', '5432', '/nholau']);
  assert.equal(decodeURIComponent(admin.username), 'nholau_admin');
  assert.equal(decodeURIComponent(admin.password), 'mật khẩu @/:?#');
  for (const bad of [undefined, '', 'mysql://nholau_app:' + secret + '@db/nholau', 'postgres://:' + secret + '@db/nholau',
    'postgres://Nholau-App:' + secret + '@db/nholau', 'postgres://pg_app:' + secret + '@db/nholau',
    'postgres://a%22%3B%20drop:' + secret + '@db/nholau', 'postgres://nholau_app:ngan@db/nholau']) {
    assert.throws(() => appRoleFrom(bad), Error, String(bad));
  }
  assert.throws(() => adminUrlFrom(app, 'nholau_admin', ''), /POSTGRES_PASSWORD/);
});

test('db/prepare.js tạo role app chỉ có quyền DML, kể cả bảng tạo sau', { skip: await postgresUnavailable() }, async t => {
  const db = await startTestDatabase();
  const directory = await mkdtemp(join(tmpdir(), 'nholau-prepare-'));
  t.after(async () => {
    await closePool();
    await db.stop();
    await rm(directory, { recursive: true, force: true });
  });
  // Helper test tạo sẵn role app; ở đây bước chuẩn bị phải tự tạo như trên volume Docker mới.
  await db.admin.query('DROP ROLE nholau_app');
  const migration = new URL(db.migrationUrl);
  process.env.DATABASE_URL = adminUrlFrom(db.appUrl, migration.username, decodeURIComponent(migration.password));
  process.env.PGSSLMODE = 'disable';

  async function privileges(table) {
    const names = [...DML, 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
    const { rows } = await query("SELECT p FROM unnest($2::text[]) AS p WHERE has_table_privilege('nholau_app', $1, p)",
      [table, names]);
    return rows.map(r => r.p);
  }
  async function asApp(url, work) {
    const client = new pg.Client({ connectionString: url, ssl: false });
    await client.connect();
    try {
      return await work(client);
    } finally {
      await client.end();
    }
  }

  await t.test('tạo role không có quyền quản trị, chạy migration, cấp đúng 4 quyền', async () => {
    assert.deepEqual(await prepareDatabase(db.appUrl), ['001_init.sql', '002_ai_usage.sql']);
    const { rows: [role] } = await query(`SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
      FROM pg_roles WHERE rolname = 'nholau_app'`);
    assert.deepEqual(role, { rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false,
      rolreplication: false, rolbypassrls: false });
    for (const table of ['users', 'decks', 'cards', 'review_logs', 'ai_usage']) {
      assert.deepEqual(await privileges(table), DML, table);
    }
    assert.deepEqual(await privileges('schema_migrations'), []);
  });

  await t.test('bảng của migration chạy sau (không tự GRANT) tự có quyền DML', async () => {
    await writeFile(join(directory, '003_later.sql'), 'CREATE TABLE later_usage (n INT PRIMARY KEY);');
    // Chạy thẳng migrate như npm run migrate, không qua prepareDatabase: quyền đến từ ALTER DEFAULT PRIVILEGES.
    assert.deepEqual(await migrate(directory), ['003_later.sql']);
    assert.deepEqual(await privileges('later_usage'), DML);
  });

  await t.test('role app đăng nhập được, ghi được dữ liệu, bị từ chối DDL và sổ migration', async () => {
    await asApp(db.appUrl, async client => {
      assert.equal((await client.query('SELECT current_user')).rows[0].current_user, 'nholau_app');
      await client.query('INSERT INTO later_usage VALUES (1)');
      assert.equal((await client.query('DELETE FROM later_usage')).rowCount, 1);
      for (const sql of ['CREATE TABLE forbidden (n INT)', 'ALTER TABLE decks ADD COLUMN forbidden INT', 'DROP TABLE later_usage',
        'TRUNCATE later_usage', 'SELECT * FROM schema_migrations', 'CREATE ROLE forbidden']) {
        await assert.rejects(client.query(sql), { code: '42501' }, sql);
      }
    });
  });

  await t.test('chạy lại không áp dụng lại migration, nhận mật khẩu mới và gỡ quyền thừa', async () => {
    await query('GRANT TRUNCATE, REFERENCES ON decks TO nholau_app');
    const changed = db.appUrl.replace(/:[0-9a-f]{64}@/, ':' + 'b'.repeat(40) + '@');
    assert.notEqual(changed, db.appUrl);
    assert.deepEqual(await prepareDatabase(changed), []);
    assert.deepEqual(await privileges('decks'), DML);
    assert.deepEqual(await privileges('later_usage'), DML);
    await assert.rejects(asApp(db.appUrl, () => {}), { code: '28P01' });
    await asApp(changed, async client => assert.equal((await client.query('SELECT 1 AS ok')).rows[0].ok, 1));
  });

  await t.test('từ chối dùng role quản trị hoặc role có quyền cao làm role app', async () => {
    await assert.rejects(prepareDatabase(process.env.DATABASE_URL.replace(/:[^:@/]+@/, ':' + secret + '@')), /phải khác/);
    await query("CREATE ROLE quyen_cao LOGIN CREATEDB PASSWORD 'x'");
    const privileged = db.appUrl.replace('nholau_app:', 'quyen_cao:');
    await assert.rejects(prepareDatabase(privileged), /quyền quản trị/);
    // Không tự hạ quyền role có sẵn: người vận hành phải chọn role khác.
    assert.equal((await query("SELECT rolcreatedb FROM pg_roles WHERE rolname = 'quyen_cao'")).rows[0].rolcreatedb, true);
  });
});
