'use client';

import { useState } from 'react';

interface Message {
  from: 'patient' | 'clinic';
  text: string;
}

/** Staff test page: talks to the WhatsApp assistant without a phone. Bookings made here are real. */
export default function WhatsAppTestPage() {
  const [phone, setPhone] = useState('+919999900001');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setMessages((m) => [...m, { from: 'patient', text: message }]);
    setText('');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/webhooks/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: phone, message }),
      });
      if (res.status === 401) return setError('Sign in as the doctor or reception first.');
      const data = await res.json();
      if (!data.reply) throw new Error();
      setMessages((m) => [...m, { from: 'clinic', text: data.reply }]);
    } catch {
      setError('The assistant did not reply. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-[34px] font-medium leading-10">Test the WhatsApp assistant</h1>
      <p className="mt-2 text-soft">Replies come from the live assistant, and times held here are real. A visit is booked once its payment link is paid.</p>
      <label className="mt-6 block max-w-60">
        <span className="label">Patient’s mobile number</span>
        <input className="field tabular-nums" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <div className="panel mt-6 flex min-h-80 flex-col">
        <div className="flex-1 space-y-2 p-4" aria-live="polite">
          {messages.map((m, i) => (
            <p
              key={i}
              className={`w-fit max-w-[80%] whitespace-pre-line rounded-[10px] px-3 py-2 ${m.from === 'patient' ? 'ml-auto bg-accent-wash' : 'bg-raised'}`}
            >
              {m.text}
            </p>
          ))}
          {busy ? <p className="text-sm text-muted">Waiting for a reply…</p> : null}
          {error ? <p className="text-sm text-bad">{error}</p> : null}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
          <input className="field" aria-label="Message" placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-primary h-10" disabled={busy}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
