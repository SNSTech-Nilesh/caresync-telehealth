// Loaded into the test server before anything else: it may only talk to this computer.
import { readKeys } from './keys.mjs';

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.href.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [readKeys().pub] });
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error(`Tests may not reach ${url.hostname}`);
  return real(input, init);
};
