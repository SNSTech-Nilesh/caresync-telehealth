// The key pair that stands in for Google's when the site checks a sign-in. Made fresh for every run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';

const file = join(tmpdir(), 'caresync-test-signin-key.json');
export function makeKeys() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(file, JSON.stringify({ pub: { ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }, priv: privateKey.export({ format: 'jwk' }) }), { mode: 0o600 });
}
export const readKeys = () => {
  if (!existsSync(file)) throw new Error('The test site is not running.');
  return JSON.parse(readFileSync(file, 'utf8'));
};
