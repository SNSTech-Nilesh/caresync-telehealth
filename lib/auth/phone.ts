/**
 * Normalises an Indian mobile number to E.164 (+91XXXXXXXXXX).
 * Accepts "+91 98765 43210", "9876543210", "09876543210", etc.
 * Returns null when there are not 10 usable digits.
 */
export function toIndianE164(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');
  const last10 = digits.slice(-10);
  if (last10.length !== 10) return null;
  if (trimmed.startsWith('+91') || digits.length === 10 || digits.length === 11 || digits.length === 12) {
    return `+91${last10}`;
  }
  return null;
}
