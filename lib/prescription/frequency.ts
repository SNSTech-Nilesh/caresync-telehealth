/** "1-0-1" → ["1","0","1"]; anything else (SOS, once a week) → null. */
export function parseDoses(frequency: string): [string, string, string] | null {
  const parts = frequency.split('-').map((p) => p.trim());
  return parts.length === 3 && parts.every((p) => /^(\d{1,2}(\.\d)?|½|\d½)$/.test(p)) ? (parts as [string, string, string]) : null;
}

export const rxNumber = (n: number) => `RX-${String(n).padStart(5, '0')}`;
