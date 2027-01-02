// Starts a throwaway database, a stand-in for Razorpay and the built site, and removes them when the tests end.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';
import { DATABASE_URL, DB_PORT, env, PORT } from './env.mjs';
import { makeKeys } from './keys.mjs';
import { startRazorpay } from './razorpay.mjs';
import { seed } from './seed.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = mkdtempSync(join(tmpdir(), 'caresync-test-db-'));
const pg = new EmbeddedPostgres({ databaseDir: join(dir, 'data'), port: DB_PORT, user: 'postgres', password: 'postgres', persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {} });
let site;
let stopping = false;
const stop = async (code = 0) => {
  if (stopping) return;
  stopping = true;
  site?.kill('SIGTERM');
  await pg.stop().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
  process.exit(code);
};
process.on('SIGTERM', () => stop());
process.on('SIGINT', () => stop());

try {
  makeKeys();
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('caresync_test');
  const sh = (file, args) => execFileSync(process.execPath, [join(root, file), ...args], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
  sh('node_modules/prisma/build/index.js', ['db', 'push', '--skip-generate']);
  await seed(DATABASE_URL);
  await startRazorpay();
  // Through NODE_OPTIONS so every process the site starts (including its render workers) keeps the same internet rules.
  const guard = pathToFileURL(join(root, 'tests/setup/block-internet.mjs')).href;
  site = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT)], {
    cwd: root,
    env: { ...env, NODE_OPTIONS: [env.NODE_OPTIONS, `--import=${guard}`].filter(Boolean).join(' ') },
    stdio: 'inherit',
  });
  site.on('exit', () => stop(1));
} catch (err) {
  console.error(err);
  await stop(1);
}
