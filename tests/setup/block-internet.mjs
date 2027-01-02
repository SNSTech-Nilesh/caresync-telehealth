// Loaded into the test server before anything else: it may only talk to this computer.
import { readKeys } from './keys.mjs';

const real = globalThis.fetch;
const guarded = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.href.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [readKeys().pub] });
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error(`Tests may not reach ${url.hostname}`);
  return real(input, init);
};
// Next.js replaces globalThis.fetch when the server starts, which silently removed this guard. The key lookup then went
// to Google and every test sign-in was refused. Keeping the guard in place makes the test key the one the site checks.
Object.defineProperty(globalThis, 'fetch', { configurable: true, get: () => guarded, set: () => {} });
