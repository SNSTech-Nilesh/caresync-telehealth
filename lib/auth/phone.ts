/**
 * Normalises an Indian mobile number to E.164 (+91XXXXXXXXXX).
 * Accepts "+91 98765 43210", "9876543210", "09876543210", etc.
 * Returns null for anything that is not an Indian mobile number.
 */
export function toIndianE164(input: string): string | null {
  const match = input.replace(/[\s().-]/g, '').match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return match ? `+91${match[1]}` : null;
}
