import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { Pool } from "pg";

const require = createRequire(import.meta.url);
const testing = process.argv.includes('--test');
let EmbeddedPostgres;
try { ({ default: EmbeddedPostgres } = await import("../.local-tools/node_modules/embedded-postgres/dist/index.js")); }
catch { throw new Error("First install the isolated demo tool: npm install --prefix .local-tools --no-save --package-lock=false embedded-postgres@19.0.0-beta.20"); }
mkdirSync('.local-demo', { recursive: true });
const configFile = resolve('.local-demo/config.json');
if (!existsSync(configFile)) writeFileSync(configFile, JSON.stringify({ password: randomBytes(24).toString('hex'), secret: randomBytes(32).toString('hex'), qr: randomBytes(32).toString('hex') }));
const config = JSON.parse(readFileSync(configFile, 'utf8'));
const pg = new EmbeddedPostgres({ databaseDir: resolve('.local-demo/postgres'), user: 'demo', password: config.password, port: 55432, persistent: true, initdbFlags: ['--encoding=UTF8'], postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: (e) => console.error(String(e)) });
const binaries = await import(`../.local-tools/node_modules/@embedded-postgres/${process.platform === 'win32' ? 'windows' : process.platform}-${process.arch}/dist/index.js`);
let ownsDatabase = false;
const stopDatabase = async () => {
  if (!ownsDatabase) return;
  ownsDatabase = false;
  // Windows child.kill() does not send PostgreSQL a graceful shutdown signal.
  execFileSync(binaries.pg_ctl, ['stop', '-D', resolve('.local-demo/postgres'), '-m', 'fast', '-w'], { stdio: 'ignore' });
};
if (!existsSync('.local-demo/postgres/PG_VERSION')) await pg.initialise();
const probe = new Pool({ host: '127.0.0.1', port: 55432, user: 'demo', password: config.password, database: 'postgres', connectionTimeoutMillis: 1500 });
try { await probe.query('select 1'); }
catch {
  try { await pg.start(); ownsDatabase = true; }
  catch { throw new Error('Could not start the local demo database on port 55432. Check whether another demo is already using that port.'); }
} finally { await probe.end(); }
const env = { ...process.env, NODE_ENV: 'development', LOCAL_DEMO_MODE: 'true', NEXT_PUBLIC_BETA_MODE: 'true', NEXT_PUBLIC_APP_URL: 'http://localhost:3100', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: config.secret, QR_SIGNING_SECRET: config.qr, ADMIN_EMAILS: 'admin@example.test', DATABASE_URL: `postgresql://demo:${config.password}@127.0.0.1:55432/hackathon_demo`, VALKEY_URL: '', SMTP_HOST: '', NEXT_PUBLIC_RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', S3_ENDPOINT: '', S3_ACCESS_KEY_ID: '', S3_SECRET_ACCESS_KEY: '', NEXT_PUBLIC_YRC_SITE_URL: 'https://www.yrceec.org.in' };
const pool = new Pool({ connectionString: env.DATABASE_URL.replace('/hackathon_demo', '/postgres') });
for (const name of testing ? ['hackathon_demo_test'] : ['hackathon_demo']) {
  const exists = await pool.query('select 1 from pg_database where datname=$1', [name]);
  if (!exists.rowCount) await pool.query(`create database ${name} encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'`);
  const encoding = await pool.query('select pg_encoding_to_char(encoding) as encoding from pg_database where datname=$1', [name]);
  if (encoding.rows[0].encoding !== 'UTF8') throw new Error(`${name} must use UTF8. Preserve or migrate existing demo data before recreating it with UTF8.`);
}
await pool.end();
const run = (args) => new Promise((resolveRun, reject) => { const p = spawn(process.execPath, args, { stdio: 'inherit', env }); p.on('error', reject); p.on('exit', (code) => code === 0 ? resolveRun() : reject(new Error(`Demo command failed (${code})`))); });
let app;
const shutdown = async () => { app?.kill(); await stopDatabase(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
try {
  if (testing) {
    const testEnv = { ...env, TEST_DATABASE_URL: env.DATABASE_URL.replace('/hackathon_demo', '/hackathon_demo_test'), NEXT_PUBLIC_BETA_MODE: 'false', LOCAL_DEMO_MODE: 'false' };
    const result = await new Promise((done) => { const p = spawn(process.execPath, ['scripts/test-integration.mjs'], { stdio: 'inherit', env: testEnv }); p.on('exit', done); p.on('error', () => done(1)); });
    await stopDatabase(); process.exit(result ?? 1);
  }
  await run(['node_modules/tsx/dist/cli.mjs', 'src/db/migrate-cli.ts']);
  await run(['node_modules/tsx/dist/cli.mjs', 'src/db/demo-cli.ts']);
  console.log('Local demo: http://localhost:3100 · fake data · no real payments');
  const running = await fetch('http://localhost:3100/api/health', { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false);
  if (running) { console.log('The existing local demo is already running.'); process.exit(0); }
  app = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', '3100'], { stdio: 'inherit', env });
  app.on('exit', async (code) => { await stopDatabase(); process.exit(code ?? 1); });
} catch (error) { await stopDatabase(); throw error; }
