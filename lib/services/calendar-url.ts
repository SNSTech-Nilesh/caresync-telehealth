/**
 * Client-safe Google Calendar URL Generator
 * Safe for use in Client Components ('use client') - zero Node.js dependencies.
 */

export interface GoogleCalendarUrlParams {
  title: string;
  description: string;
  location: string;
  startTime: Date;
  endTime: Date;
}

export function generateGoogleCalendarUrl({
  title,
  description,
  location,
  startTime,
  endTime,
}: GoogleCalendarUrlParams): string {
  const formatTime = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  const start = formatTime(startTime);
  const end = formatTime(endTime);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details: description,
    location: location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

