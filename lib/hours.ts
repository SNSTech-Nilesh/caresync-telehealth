import { clinicInstant, formatTime } from '@/lib/clinic-time';
import type { DoctorProfileView } from '@/lib/types/booking';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (hhmm: string) => formatTime(clinicInstant('2026-01-01', hhmm));

/** Weekly hours with equal neighbouring days merged, Monday first: "Monday to Saturday, 9:00 AM – 5:00 PM". */
export function weeklyHours(schedules: DoctorProfileView['schedules']) {
  const groups: { from: number; to: number; hours: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const s = schedules.find((x) => x.dayOfWeek === d);
    const hours = s ? `${clock(s.startTime)} – ${clock(s.endTime)}` : 'Closed';
    const last = groups.at(-1);
    if (last && last.hours === hours) last.to = d;
    else groups.push({ from: d, to: d, hours });
  }
  return groups.map((g) => ({
    days: g.from === g.to ? DAYS[g.from] : `${DAYS[g.from]} to ${DAYS[g.to]}`,
    hours: g.hours,
  }));
}

export const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** "Dr. Priya Sharma, MD" is stored as one field until qualifications are filled in. */
export function doctorNames(d: Pick<DoctorProfileView, 'fullName' | 'qualifications'>) {
  const [name, ...rest] = d.fullName.split(',');
  return { name: name.trim(), qualifications: d.qualifications || rest.join(',').trim() };
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
