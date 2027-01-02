// Builds the site with the test settings using webpack. Use this when setup/build.mjs (Turbopack) stalls on the computer.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
process.exit(spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], { cwd: root, env, stdio: 'inherit' }).status ?? 1);
