/**
 * Google Meet & Calendar Integration Service (Server-Side)
 * Generates genuine, live Google Meet rooms via Google Calendar API v3.
 */

export { generateGoogleCalendarUrl } from './calendar-url';
import { errorMessage } from '@/lib/utils/errors';

/** Shapes of the Google REST responses we read. Only the fields we use are typed. */
interface GoogleErrorBody {
  error?: { message?: string };
}
interface CalendarEventResponse extends GoogleErrorBody {
  id?: string;
  hangoutLink?: string;
  conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
}
interface ConferenceRecordsResponse extends GoogleErrorBody {
  conferenceRecords?: Array<{ name: string }>;
}
interface TranscriptsResponse extends GoogleErrorBody {
  transcripts?: Array<{ name: string }>;
}
interface TranscriptEntriesResponse extends GoogleErrorBody {
  transcriptEntries?: Array<{ text?: string; participant?: string }>;
  nextPageToken?: string;
}

async function getGoogleCalendarAccessToken(): Promise<string | null> {
  if (typeof window !== 'undefined') return null;

  // Option 1: Direct Bearer Token
  if (process.env.GOOGLE_CALENDAR_TOKEN) {
    return process.env.GOOGLE_CALENDAR_TOKEN;
  }

  // Option 2: Google OAuth 2.0 (Client ID + Client Secret + Refresh Token)
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (clientId && clientSecret && refreshToken) {
    try {
      const { OAuth2Client } = await import('google-auth-library');
      const oauth2Client = new OAuth2Client(clientId, clientSecret);
      oauth2Client.setCredentials({ refresh_token: refreshToken });
      const { token } = await oauth2Client.getAccessToken();
      if (token) return token;
    } catch (err: unknown) {
      console.error('[GMeet] Failed to refresh Google OAuth token:', errorMessage(err));
    }
  }

  // Option 3: Google Service Account
  const serviceAccountKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (serviceAccountKey || (clientEmail && privateKey)) {
    try {
      const { GoogleAuth } = await import('google-auth-library');
      const credentials = serviceAccountKey
        ? JSON.parse(serviceAccountKey)
        : { client_email: clientEmail, private_key: privateKey };

      const auth = new GoogleAuth({
        credentials,
        scopes: [
          'https://www.googleapis.com/auth/calendar',
          'https://www.googleapis.com/auth/calendar.events',
        ],
      });
      const client = await auth.getClient();
      const token = await client.getAccessToken();
      if (token.token) return token.token;
    } catch (err: unknown) {
      console.error('[GMeet] Failed to sign in with Google Service Account:', errorMessage(err));
    }
  }

  return null;
}

/**
 * Creates a genuine Google Meet video conference using Google Calendar API v3.
 */
export async function createGoogleMeetLink({
  patientName,
  doctorName,
  startTime,
  durationMinutes = 20,
}: {
  patientName: string;
  doctorName: string;
  startTime: Date;
  durationMinutes?: number;
}): Promise<{ meetLink: string; calendarEventId?: string }> {
  const token = await getGoogleCalendarAccessToken();
  const calendarId = encodeURIComponent(process.env.GOOGLE_CALENDAR_ID || 'primary');

  if (token) {
    try {
      const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
      const requestId = `cs_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const eventPayload = {
        summary: `CareSync: ${doctorName} & ${patientName}`,
        description: `CareSync Telehealth Video Consultation.\nDoctor: ${doctorName}\nPatient: ${patientName}`,
        start: {
          dateTime: startTime.toISOString(),
        },
        end: {
          dateTime: endTime.toISOString(),
        },
        conferenceData: {
          createRequest: {
            requestId,
            conferenceSolutionKey: {
              type: 'hangoutsMeet',
            },
          },
        },
      };

      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?conferenceDataVersion=1`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventPayload),
        }
      );

      const data = (await res.json()) as CalendarEventResponse;

      if (!res.ok) {
        console.error('[Google Calendar API Error]:', data);
        throw new Error(data.error?.message || 'Google Calendar API returned an error');
      }

      // Extract genuine Google Meet video link
      const liveMeetLink =
        data.hangoutLink ||
        data.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri;

      if (liveMeetLink) {
        console.log(`[GMeet] Successfully created official Google Meet room: ${liveMeetLink}`);
        return {
          meetLink: liveMeetLink,
          calendarEventId: data.id,
        };
      }
    } catch (err: unknown) {
      console.error('[GMeet] Error creating Google Meet event via Google Calendar API:', errorMessage(err));
    }
  } else {
    console.warn(
      '[GMeet] Google Calendar credentials not configured in .env. Falling back to configured CLINIC_MEET_LINK.'
    );
  }

  // Fallback 1: Clinic static/dedicated Google Meet room configured in .env
  const fallbackUrl = process.env.CLINIC_MEET_LINK || process.env.NEXT_PUBLIC_CLINIC_MEET_URL;
  if (fallbackUrl) {
    return {
      meetLink: fallbackUrl,
      calendarEventId: `static_${Date.now()}`,
    };
  }

  // Fallback 2: Generate link
  return {
    meetLink: 'https://meet.google.com/new',
    calendarEventId: `evt_${Date.now()}`,
  };
}

export interface MeetTranscriptResult {
  ok: boolean;
  transcript?: string;
  reason?: 'NO_MEETING_CODE' | 'NO_CREDENTIALS' | 'MISSING_SCOPE' | 'NO_CONFERENCE' | 'NO_TRANSCRIPT' | 'API_ERROR';
  error?: string;
}

/**
 * Fetches the spoken conversation transcript from Google Meet REST API v2
 * for a given Meet link (requires Google Workspace + Meet Transcription enabled
 * and OAuth scope `https://www.googleapis.com/auth/meetings.space.readonly`).
 */
export async function fetchGoogleMeetTranscript(meetLink?: string | null): Promise<MeetTranscriptResult> {
  if (!meetLink) {
    return { ok: false, reason: 'NO_MEETING_CODE', error: 'No Google Meet link is attached to this appointment.' };
  }

  const match = meetLink.match(/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/i);
  const meetingCode = match?.[1]?.toLowerCase();
  if (!meetingCode) {
    return {
      ok: false,
      reason: 'NO_MEETING_CODE',
      error: 'Could not extract a valid Google Meet room code (xxx-yyyy-zzz) from this link.',
    };
  }

  const token = await getGoogleCalendarAccessToken();
  if (!token) {
    return {
      ok: false,
      reason: 'NO_CREDENTIALS',
      error: 'Google OAuth credentials are not configured in .env.',
    };
  }

  const headers = { Authorization: `Bearer ${token}` };

  try {
    // 1. Find the conference record for this meeting code
    const confUrl = `https://meet.googleapis.com/v2/conferenceRecords?filter=${encodeURIComponent(
      `space.meeting_code="${meetingCode}"`
    )}`;
    const confRes = await fetch(confUrl, { headers });

    if (confRes.status === 401 || confRes.status === 403) {
      return {
        ok: false,
        reason: 'MISSING_SCOPE',
        error:
          'Google Meet REST API permission denied. Ensure your Google OAuth refresh token includes the `https://www.googleapis.com/auth/meetings.space.readonly` scope.',
      };
    }

    const confData = (await confRes.json()) as ConferenceRecordsResponse;
    if (!confRes.ok) {
      return {
        ok: false,
        reason: 'API_ERROR',
        error: confData.error?.message || 'Failed to query Google Meet conference records.',
      };
    }

    const records = confData.conferenceRecords || [];
    if (records.length === 0) {
      return {
        ok: false,
        reason: 'NO_CONFERENCE',
        error: 'No completed Google Meet session found for this room code yet.',
      };
    }

    // Use the most recent conference record
    const latestRecord = records[records.length - 1];

    // 2. List transcripts for that conference record
    const transRes = await fetch(`https://meet.googleapis.com/v2/${latestRecord.name}/transcripts`, { headers });
    const transData = (await transRes.json()) as TranscriptsResponse;
    if (!transRes.ok) {
      return {
        ok: false,
        reason: 'API_ERROR',
        error: transData.error?.message || 'Failed to fetch Google Meet transcripts.',
      };
    }

    const transcripts = transData.transcripts || [];
    if (transcripts.length === 0) {
      return {
        ok: false,
        reason: 'NO_TRANSCRIPT',
        error:
          'No transcript was recorded for this Google Meet call. (Meet Transcription must be enabled on a Google Workspace account during the call.)',
      };
    }

    const latestTranscript = transcripts[transcripts.length - 1];

    // 3. Paginate through all transcript entries
    const lines: string[] = [];
    let pageToken: string | undefined;

    do {
      const entriesUrl = new URL(`https://meet.googleapis.com/v2/${latestTranscript.name}/entries`);
      entriesUrl.searchParams.set('pageSize', '200');
      if (pageToken) entriesUrl.searchParams.set('pageToken', pageToken);

      const entriesRes = await fetch(entriesUrl.toString(), { headers });
      const entriesData = (await entriesRes.json()) as TranscriptEntriesResponse;
      if (!entriesRes.ok) break;

      for (const entry of entriesData.transcriptEntries || []) {
        if (entry.text) {
          const speaker = entry.participant ? entry.participant.split('/').pop() : 'Speaker';
          lines.push(`${speaker}: ${entry.text}`);
        }
      }
      pageToken = entriesData.nextPageToken;
    } while (pageToken);

    const fullTranscript = lines.join('\n').trim();
    if (!fullTranscript) {
      return {
        ok: false,
        reason: 'NO_TRANSCRIPT',
        error: 'The Google Meet transcript exists but contains no spoken entries yet.',
      };
    }

    return { ok: true, transcript: fullTranscript };
  } catch (err: unknown) {
    console.error('[GMeet] Transcript fetch error:', err);
    return {
      ok: false,
      reason: 'API_ERROR',
      error: errorMessage(err, 'Unexpected error fetching Google Meet transcript.'),
    };
  }
}
