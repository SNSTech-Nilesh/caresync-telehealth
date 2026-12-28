'use client';

import { useRef, useState } from 'react';
import { errorText } from '@/lib/api';

/** Summarises a video call into the notes, from Google Meet, a pasted transcript or a recording. */
export default function MeetSummary({ visitId, onSummary }: { visitId: string; onSummary: (text: string) => void }) {
  const [transcript, setTranscript] = useState('');
  const [audio, setAudio] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  const record = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || 'audio/webm';
        setAudio(new File(chunks, 'visit.webm', { type }));
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError('The microphone is not available. Check the browser permission.');
    }
  };

  const summarise = async (fromMeet: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (audio) form.append('audio', audio);
      if (transcript.trim()) form.append('transcript', transcript.trim());
      const res = await fetch(`/api/appointments/${visitId}/summarize-meet`, {
        method: 'POST',
        ...(fromMeet ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fetchFromMeet: true }) } : { body: form }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not summarise the call.');
      onSummary(data.summary);
      setTranscript('');
      setAudio(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm text-soft hover:text-ink">Summarise the video call</summary>
      <div className="mt-3 space-y-2">
        <button type="button" className="btn btn-secondary w-full" disabled={busy} onClick={() => summarise(true)}>
          Get transcript from Google Meet
        </button>
        <button type="button" className="btn btn-secondary w-full" disabled={busy} onClick={() => (recording ? recorder.current?.stop() : record())}>
          {recording ? 'Stop recording' : audio ? 'Record again' : 'Record the conversation'}
        </button>
        <textarea
          className="field"
          rows={3}
          placeholder="Or paste the transcript"
          aria-label="Call transcript"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
        />
        <button type="button" className="btn btn-primary w-full" disabled={busy || recording || (!audio && !transcript.trim())} onClick={() => summarise(false)}>
          {busy ? 'Summarising…' : 'Add summary to notes'}
        </button>
        {error ? <p className="text-sm text-bad">{error}</p> : null}
      </div>
    </details>
  );
}
