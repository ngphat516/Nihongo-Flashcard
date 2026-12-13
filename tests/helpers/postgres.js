import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { postgresCommand, startLocalDatabase } from './postgres-local.js';

const run = promisify(execFile);
const image = 'postgres:16-alpine';
const useCompose = process.env.TEST_POSTGRES_COMPOSE === '1';
const useLocal = !useCompose && process.env.TEST_POSTGRES_BIN;

// npm test không tải image. CI đặt REQUIRE_TEST_POSTGRES=1 để thiếu DB sẽ báo lỗi.
export async function postgresUnavailable() {
  try {
    if (useLocal) {
      const { stdout } = await run(postgresCommand('postgres'), ['--version'], { timeout: 10_000 });
      if (!/PostgreSQL\) 16\./.test(stdout)) throw new Error('Cần PostgreSQL 16.');
      return false;
    }
    if (useCompose) await run('docker', ['compose', 'version'], { timeout: 10_000 });
    await run('docker', ['image', 'inspect', '--format', '{{.Id}}', image], { timeout: 10_000 });
    return false;
  } catch {
    const reason = useCompose ? 'Cần Docker Compose và image postgres:16-alpine để chạy BE14.'
      : 'Cần Docker với image postgres:16-alpine, hoặc TEST_POSTGRES_BIN trỏ đến bin PostgreSQL 16.';
    if (process.env.REQUIRE_TEST_POSTGRES === '1') throw new Error(reason);
    return reason;
  }
}

// Compose vẫn nội suy DATABASE_URL của migrate dù chỉ kế thừa db. Không dùng .env của máy.
function composeDatabase(name, password) {
  const compose = (...args) => run('docker', [
    'compose', '--env-file', '.env.example', '-p', name, '-f', 'tests/helpers/compose.yml', ...args,
  ], {
    cwd: new URL('../../', import.meta.url),
    env: { ...process.env, POSTGRES_PASSWORD: password, DATABASE_URL: 'unused' },
  });
  return {
    user: 'nholau_admin', dbName: 'nholau',
    async start() {
      await compose('up', '--wait', '--wait-timeout', '60', '--pull', 'never', 'db');
      return compose('port', 'db', '5432');
    },
    stop: () => compose('down', '--timeout', '1'),
  };
}

function dockerDatabase(name, password) {
  const dbName = 'nholau_test';
  let container;
  async function start() {
    const { stdout } = await run('docker', [
      'run', '--detach', '--rm', '--pull=never', '--name', name,
      '--tmpfs', '/var/lib/postgresql/data', '--publish', '127.0.0.1::5432',
      '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_USER=migrator', '--env', 'POSTGRES_DB=' + dbName, image,
    ], { env: { ...process.env, POSTGRES_PASSWORD: password } });
    container = stdout.trim();
    for (let attempt = 0; ; attempt++) {
      try {
        await run('docker', ['exec', container, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'migrator', '-d', dbName]);
        break;
      } catch {
        if (attempt >= 100) throw new Error('PostgreSQL test không khởi động được.');
        await delay(200);
      }
    }
    return run('docker', ['port', container, '5432/tcp']);
  }
  return { user: 'migrator', dbName, start, stop: () => container && run('docker', ['rm', '--force', container]) };
}

/** Mỗi bộ test có một PostgreSQL riêng trên loopback, dữ liệu ở tmpfs. Không đọc DATABASE_URL của máy. */
export async function startTestDatabase() {
  if (useLocal) return startLocalDatabase();
  const name = 'nholau-test-' + randomUUID();
  const password = randomBytes(32).toString('hex');
  const appPassword = randomBytes(32).toString('hex');
  const db = useCompose ? composeDatabase(name, password) : dockerDatabase(name, password);
  let admin;
  async function stop() {
    try {
      await admin?.end();
    } finally {
      await db.stop();
    }
  }
  try {
    const published = await db.start();
    const port = /^127\.0\.0\.1:(\d+)$/.exec(published.stdout.trim())?.[1];
    if (!port) throw new Error('Không tìm được port PostgreSQL trên loopback.');
    const database = '@127.0.0.1:' + port + '/' + db.dbName;
    const migrationUrl = 'postgres://' + db.user + ':' + password + database;
    const appUrl = 'postgres://nholau_app:' + appPassword + database;
    admin = new pg.Client({ connectionString: migrationUrl, ssl: false });
    await admin.connect();
    await admin.query('CREATE ROLE nholau_app LOGIN PASSWORD ' + pg.escapeLiteral(appPassword));
    return {
      admin, migrationUrl, appUrl, stop,
      migrate: () => run(process.execPath, ['db/migrate.js'], {
        cwd: new URL('../../', import.meta.url),
        env: { ...process.env, DATABASE_URL: migrationUrl, PGSSLMODE: 'disable' },
      }),
      grantApp: () => admin.query(`
        GRANT USAGE ON SCHEMA public TO nholau_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON users, decks, cards, review_logs TO nholau_app;`),
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
