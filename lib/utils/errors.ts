/** Returns a readable message from any thrown value without assuming its shape. */
export function errorMessage(err: unknown, fallback = 'Unexpected error'): string {
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'string') return err || fallback;
  return fallback;
}

/** Reads one property from an unknown thrown value (for example an HTTP `status`), or undefined. */
export function readProp(err: unknown, key: string): unknown {
  if (typeof err === 'object' && err !== null) return (err as Record<string, unknown>)[key];
  return undefined;
}
