import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { postgresCommand, startLocalDatabase } from './postgres-local.js';

const run = promisify(execFile);
const image = 'postgres:16-alpine';
const compose = process.env.TEST_POSTGRES_COMPOSE === '1';

// npm test không tải image. CI đặt REQUIRE_TEST_POSTGRES=1 để thiếu DB sẽ báo lỗi.
export async function postgresUnavailable() {
  if (compose && process.env.TEST_POSTGRES_BIN) throw new Error('Chỉ chọn một cách chạy PostgreSQL test.');
  try {
    if (process.env.TEST_POSTGRES_BIN) {
      const { stdout } = await run(postgresCommand('postgres'), ['--version'], { timeout: 10_000 });
      if (!/PostgreSQL\) 16\./.test(stdout)) throw new Error('Cần PostgreSQL 16.');
      return false;
    }
    await run('docker', ['image', 'inspect', '--format', '{{.Id}}', image], { timeout: 10_000 });
    if (compose) await run('docker', ['compose', 'version'], { timeout: 10_000 });
    return false;
  } catch {
    if (compose) throw new Error('BE14 cần Docker Compose và image postgres:16-alpine.');
    const reason = 'Cần Docker với image postgres:16-alpine, hoặc TEST_POSTGRES_BIN trỏ đến bin PostgreSQL 16.';
    if (process.env.REQUIRE_TEST_POSTGRES === '1') throw new Error(reason);
    return reason;
  }
}

// Dùng service db của BE1 trong project riêng. Không đọc .env, .env.db hay volume của app.
async function startCompose(name, password) {
  const cwd = await mkdtemp(join(tmpdir(), 'nholau-compose-'));
  const command = (...args) => run('docker', ['compose', '-p', name, '-f', 'docker-compose.yml',
    '-f', 'test.yml', ...args], {
    cwd, env: { ...process.env, POSTGRES_PASSWORD: password, DATABASE_URL: 'unused' },
  });
  let started = false;
  async function stop() {
    try {
      if (started) await command('down', '--timeout', '2');
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
  try {
    await copyFile(new URL('../../docker-compose.yml', import.meta.url), join(cwd, 'docker-compose.yml'));
    await copyFile(new URL('./compose.test.yml', import.meta.url), join(cwd, 'test.yml'));
    await writeFile(join(cwd, '.env'), '');
    await writeFile(join(cwd, '.env.db'), '');
    started = true;
    await command('up', '--wait', '--wait-timeout', '60', '--pull', 'never', 'db');
    const { stdout } = await command('ps', '-q', 'db');
    return { container: stdout.trim(), stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

async function startContainer(name, password) {
  const { stdout } = await run('docker', [
    'run', '--detach', '--rm', '--pull=never', '--name', name,
    '--tmpfs', '/var/lib/postgresql/data', '--publish', '127.0.0.1::5432',
    '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_USER=migrator', '--env', 'POSTGRES_DB=nholau_test', image,
  ], { env: { ...process.env, POSTGRES_PASSWORD: password } });
  const container = stdout.trim();
  return { container, stop: () => run('docker', ['rm', '--force', container]) };
}

/** Mỗi bộ test có một PostgreSQL riêng trên loopback, dữ liệu ở tmpfs. Không đọc DATABASE_URL của máy. */
export async function startTestDatabase() {
  if (process.env.TEST_POSTGRES_BIN) return startLocalDatabase();
  const name = 'nholau-test-' + randomUUID();
  const password = randomBytes(32).toString('hex');
  const appPassword = randomBytes(32).toString('hex');
  const dbName = compose ? 'nholau' : 'nholau_test';
  const user = compose ? 'nholau_admin' : 'migrator';
  const { container, stop: stopContainer } = await (compose ? startCompose : startContainer)(name, password);
  let admin;
  async function stop() {
    try {
      await admin?.end();
    } finally {
      await stopContainer();
    }
  }
  try {
    const published = await run('docker', ['port', container, '5432/tcp']);
    const port = /^127\.0\.0\.1:(\d+)$/.exec(published.stdout.trim())?.[1];
    if (!port) throw new Error('Không tìm được port PostgreSQL trên loopback.');
    const database = '@127.0.0.1:' + port + '/' + dbName;
    const migrationUrl = 'postgres://' + user + ':' + password + database;
    const appUrl = 'postgres://nholau_app:' + appPassword + database;
    for (let attempt = 0; ; attempt++) {
      try {
        await run('docker', ['exec', container, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', user, '-d', dbName]);
        break;
      } catch {
        if (attempt >= 100) throw new Error('PostgreSQL test không khởi động được.');
        await delay(200);
      }
    }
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
