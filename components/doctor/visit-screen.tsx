'use client';

import Loader from '@/components/loader';
import TestPicker from '@/components/doctor/test-picker';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { HistoryEntry } from '@/components/doctor/history';
import MeetSummary from '@/components/doctor/meet-summary';
import { queueOrder } from '@/components/doctor/today';
import Token from '@/components/token';
import { StatusTag, VitalsFields, VitalsLine, ageSex, mobile, visitName, vitalsOf } from '@/components/staff/visit-bits';
import { api, errorText, openPdf, printPdf } from '@/lib/api';
import { medicineKey } from '@/lib/chemist/medicine';
import { getStoredUser } from '@/lib/hooks/use-auth';
import { addDays, clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { parseDoses, rxNumber } from '@/lib/prescription/frequency';
import type { Medicine, PrescriptionFull, Visit, Vitals } from '@/lib/types/booking';

interface Data {
  visit: Visit<PrescriptionFull>;
  history: Visit<PrescriptionFull>[];
  medicineNames: string[];
  letterheadComplete: boolean;
}
interface Sheet {
  complaints: string;
  diagnosis: string;
  investigations: string;
  advice: string;
  followUpDate: string;
  items: (Medicine & { key: number })[];
}

const DOSES = ['0', '½', '1', '1½', '2', '3'];
const FREE_TEXT = ['SOS', 'At bedtime', 'Once a week', 'Every 4 hours', 'Every 6 hours', 'Every 8 hours', 'Apply twice a day', 'Single dose'];
let nextKey = 1;
/** "For" is a whole number of days; the word "days" is added here, so the stored text stays "3 days". */
const daysOf = (duration: string | null | undefined) => duration?.match(/^\s*(\d{1,3})\b/)?.[1] ?? '';
const daysText = (typed: string) => (typed.trim() === '' ? '' : `${Math.min(365, Math.max(1, Math.trunc(Number(typed))))} days`);

const row = (m?: Medicine) => ({
  key: nextKey++,
  name: m?.name ?? '',
  frequency: m?.frequency ?? '1-0-1',
  timing: m?.timing ?? 'After food',
  duration: m?.duration ?? '5 days',
  note: m?.note ?? '',
});

function toSheet(v: Visit<PrescriptionFull>): Sheet {
  const rx = v.prescription;
  return {
    complaints: rx ? (rx.complaints ?? '') : (v.chiefComplaint ?? ''),
    diagnosis: rx?.diagnosis ?? '',
    investigations: rx?.investigations ?? '',
    advice: rx?.advice ?? '',
    followUpDate: rx?.followUpDate ?? '',
    items: rx?.items.length ? rx.items.map(row) : [row()],
  };
}

type VitalEdits = Partial<Record<keyof Vitals, string>>;
interface Unsaved {
  sheet: Sheet;
  notes: string;
  vitals: VitalEdits;
  /** The visit as it was when the writing began. */
  from: string;
}
/** Writing that has not been saved, kept while the doctor looks at another page or signs in again. Never stored on disk. */
const unsaved = new Map<string, Unsaved>();
const unsavedKey = (visitId: string) => `${getStoredUser()?.id}|${visitId}`;
const fingerprint = (v: Visit<PrescriptionFull>) => JSON.stringify([v.prescription, v.doctorNotes ?? null]);

export default function VisitScreen({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [notes, setNotes] = useState('');
  const [vitalEdits, setVitalEdits] = useState<VitalEdits>({});
  const [editVitals, setEditVitals] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<Visit | null | undefined>(undefined);
  const [revising, setRevising] = useState(false);
  const dirty = useRef(false);
  const closed = useRef(false);

  const load = useCallback(async () => {
    const d = await api<Data>(`/api/appointments/${id}`);
    setData(d);
    setSheet(toSheet(d.visit));
    setNotes(d.visit.doctorNotes ?? '');
    setVitalEdits({});
    dirty.current = false;
    return d.visit;
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    load()
      .then((visit) => {
        setNext(undefined);
        const kept = unsaved.get(unsavedKey(id));
        const open = visit.status !== 'CANCELLED' && visit.status !== 'NO_SHOW';
        if (!kept || !open || kept.from !== fingerprint(visit)) {
          unsaved.delete(unsavedKey(id));
          setRevising(false);
          setMessage(kept ? { text: 'This visit was changed somewhere else, so your unsaved changes were not kept.', bad: true } : null);
          return;
        }
        setSheet(kept.sheet);
        setNotes(kept.notes);
        setVitalEdits(kept.vitals);
        setRevising(visit.prescription?.status === 'ISSUED');
        dirty.current = true;
        setMessage({ text: 'Your unsaved changes are back. Save or send them when you are ready.' });
      })
      .catch((err) => setMessage({ text: errorText(err), bad: true }));
  }, [load, id]);

  // Following a link keeps what was typed.
  useEffect(() => {
    if (data && sheet && dirty.current) unsaved.set(unsavedKey(id), { sheet, notes, vitals: vitalEdits, from: fingerprint(data.visit) });
  }, [data, sheet, notes, vitalEdits, id]);

  // Unsaved writing is easy to lose by closing the tab mid-visit.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const gone = data?.visit.status === 'CANCELLED' || data?.visit.status === 'NO_SHOW';
  const locked = (data?.visit.prescription?.status === 'ISSUED' && !revising) || gone;
  useEffect(() => {
    closed.current = locked;
  }, [locked]);

  if (!data || !sheet) {
    return message ? <p className={message.bad ? 'text-bad' : 'text-soft'}>{message.text}</p> : <Loader text="Opening the visit…" />;
  }

  const { visit, history } = data;
  const rx = visit.prescription;
  const sent = rx?.status === 'ISSUED';
  const vitals = { ...vitalsOf(visit), ...vitalEdits };
  const saved = () => {
    dirty.current = false;
    unsaved.delete(unsavedKey(id));
  };
  const touch = () => {
    dirty.current = true;
    setMessage((m) => (m?.bad ? m : null)); // "Draft saved" is no longer true
  };
  const edit = (patch: Partial<Sheet>) => {
    touch();
    setSheet((s) => ({ ...s!, ...patch }));
  };
  const editRow = (key: number, patch: Partial<Medicine>) => edit({ items: sheet.items.map((m) => (m.key === key ? { ...m, ...patch } : m)) });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    setNext(undefined);
    try {
      await fn();
    } catch (err) {
      setMessage({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };
  // Only the vitals changed here, so newer ones from reception are kept.
  const details = { ...vitalEdits, doctorNotes: notes };
  const save = async (issue: boolean) => {
    // Vitals and notes first: the printed sheet includes the vitals.
    await api(`/api/appointments/${id}`, { method: 'PATCH', body: details });
    const { prescription } = await api<{ prescription: { id: string } }>(`/api/appointments/${id}/prescription`, {
      method: 'PUT',
      body: { ...sheet, issue },
    });
    saved();
    return prescription.id;
  };
  const findNext = async () => {
    const { appointments } = await api<{ appointments: Visit[] }>(`/api/appointments?date=${clinicDate()}`);
    setNext(queueOrder(appointments).waiting.find((v) => v.id !== id) ?? null);
  };

  const saveDraft = () =>
    run(async () => {
      await save(false);
      await load();
      setMessage({ text: 'Draft saved' });
    });
  const preview = () =>
    openPdf({
      title: rx ? `Prescription ${rxNumber(rx.number)}` : 'Prescription preview',
      url: async () => {
        // A sent prescription opens as it was sent; a draft is saved first so the preview matches the screen.
        if (sent) return `/api/prescriptions/${rx!.id}/pdf`;
        setBusy(true);
        try {
          const rxId = await save(false);
          await load();
          return `/api/prescriptions/${rxId}/pdf`;
        } finally {
          setBusy(false);
        }
      },
    });
  const send = () =>
    run(async () => {
      await save(true);
      setRevising(false);
      await load();
      await findNext();
      setMessage({ text: 'Sent to reception for printing' });
      window.scrollTo({ top: 0 });
    });
  const finishWithout = () =>
    run(async () => {
      if (!confirm('Finish this visit without a prescription?')) return;
      await api(`/api/appointments/${id}`, { method: 'PATCH', body: { ...details, status: 'COMPLETED' } });
      saved();
      router.push('/doctor/dashboard');
    });

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        {visit.tokenNumber ? <Token n={visit.tokenNumber} /> : null}
        <div className="mr-auto">
          <h1 className="text-[34px] font-medium leading-10">{visitName(visit)}</h1>
          <p className="tabular-nums text-soft">
            {[ageSex(visit), mobile(visit.patient.phoneNumber), `${formatDate(visit.scheduledAt)}, ${formatTime(visit.scheduledAt)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <StatusTag status={visit.status} />
        {visit.appointmentType === 'ONLINE' && visit.meetLink && visit.status !== 'COMPLETED' ? (
          <a className="btn btn-secondary" href={visit.meetLink} target="_blank" rel="noopener noreferrer">
            Join call
          </a>
        ) : null}
        <Link className="btn btn-secondary" href={`/doctor/patients/${visit.patient.id}`}>
          Full record
        </Link>
      </header>

      <div role="status" aria-live="polite">
        {message ? (
          <div
            className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-control px-4 py-2.5 ${message.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}
          >
            <span>{message.text}</span>
            {next ? (
              <Link className="btn btn-primary" href={`/doctor/visits/${next.id}`}>
                Next: token {next.tokenNumber}, {visitName(next)}
              </Link>
            ) : next === null ? (
              <Link className="btn btn-secondary" href="/doctor/dashboard">
                Nobody waiting, back to today
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
      {!data.letterheadComplete ? (
        <p className="mt-5 rounded-control bg-warn-wash px-4 py-2.5 text-sm text-warn">
          Your qualifications or registration number are missing from the printed prescription.{' '}
          <Link className="font-medium underline underline-offset-4" href="/doctor/profile">
            Add them in Profile
          </Link>
        </p>
      ) : null}

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* The writing sheet follows the printed page from top to bottom. */}
        <section className="panel" aria-label="Prescription">
          <div className="border-b border-line p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-medium">Vitals</h2>
              {locked ? null : (
                <button type="button" className="btn btn-quiet h-8" onClick={() => setEditVitals(!editVitals)}>
                  {editVitals ? 'Done' : 'Edit'}
                </button>
              )}
            </div>
            {editVitals && !locked ? (
              <fieldset disabled={busy} className="mt-3">
                <VitalsFields
                  value={vitals}
                  onChange={(k, v) => {
                    touch();
                    setVitalEdits({ ...vitalEdits, [k]: v });
                  }}
                />
              </fieldset>
            ) : Object.values(vitals).some(Boolean) ? (
              <div className="mt-1">
                <VitalsLine v={vitals} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted">Not recorded</p>
            )}
          </div>

          <fieldset disabled={locked || busy} className="space-y-5 p-6">
            <Line label="Complaints">
              <textarea className="field" rows={2} value={sheet.complaints} onChange={(e) => edit({ complaints: e.target.value })} />
            </Line>
            <Line label="Diagnosis">
              <input className="field" value={sheet.diagnosis} onChange={(e) => edit({ diagnosis: e.target.value })} />
            </Line>

            <div>
              <h2 className="mb-2 text-2xl font-semibold text-accent">Rx</h2>
              <datalist id="medicine-names">
                {data.medicineNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
              <ol className="divide-y divide-line border-y border-line">
                {sheet.items.map((m, i) => (
                  <MedicineRow
                    key={m.key}
                    n={i + 1}
                    m={m}
                    onChange={(patch) => editRow(m.key, patch)}
                    onRemove={() => edit({ items: sheet.items.filter((x) => x.key !== m.key) })}
                  />
                ))}
              </ol>
              {locked ? null : (
                <button type="button" className="btn btn-secondary mt-3" onClick={() => edit({ items: [...sheet.items, row()] })}>
                  <Plus size={16} strokeWidth={1.5} /> Add medicine
                </button>
              )}
            </div>

            <Line label="Tests">
              <TestPicker value={sheet.investigations} onChange={(investigations) => edit({ investigations })} />
            </Line>
            <Line label="Advice">
              <textarea className="field" rows={3} value={sheet.advice} onChange={(e) => edit({ advice: e.target.value })} />
            </Line>
            <Line label="Next visit">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  className="field w-44"
                  aria-label="Next visit date"
                  min={clinicDate()}
                  value={sheet.followUpDate}
                  onChange={(e) => edit({ followUpDate: e.target.value })}
                />
                {([['1 week', 7], ['2 weeks', 14], ['1 month', 30]] as const).map(([label, d]) => (
                  <button key={d} type="button" className="btn btn-quiet" onClick={() => edit({ followUpDate: addDays(clinicDate(), d) })}>
                    {label}
                  </button>
                ))}
              </div>
            </Line>
          </fieldset>

          <div className="bottom-0 flex flex-wrap items-center gap-2 rounded-b-panel border-t border-line bg-card px-6 py-4 sm:sticky">
            {locked ? (
              sent ? (
                <>
                  <span className="mr-auto text-sm text-soft">
                    {rxNumber(rx!.number)}, sent {formatDate(rx!.issuedAt!)}, {formatTime(rx!.issuedAt!)}
                  </span>
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => {
                    setRevising(true);
                    setMessage(null);
                    setNext(undefined);
                  }}>
                    Change
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={preview}>
                    Open PDF
                  </button>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(() => printPdf(`/api/prescriptions/${rx!.id}/pdf`))}>
                    Print
                  </button>
                </>
              ) : (
                <span className="text-sm text-soft">This visit was cancelled or missed.</span>
              )
            ) : (
              <>
                {revising ? (
                  <>
                    <span className="mr-auto text-sm text-warn">Reception will be asked to print it again</span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        setRevising(false);
                        setSheet(toSheet(visit));
                        setNotes(visit.doctorNotes ?? '');
                        setVitalEdits({});
                        setEditVitals(false);
                        setMessage(null);
                        saved();
                      }}
                    >
                      Discard changes
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-secondary" disabled={busy} onClick={saveDraft}>
                      Save draft
                    </button>
                    <button type="button" className="btn btn-secondary" disabled={busy} onClick={preview}>
                      Preview PDF
                    </button>
                    {visit.status !== 'COMPLETED' ? (
                      <button type="button" className="btn btn-quiet" disabled={busy} onClick={finishWithout}>
                        No prescription needed
                      </button>
                    ) : null}
                  </>
                )}
                <button type="button" className={`btn btn-primary ${revising ? '' : 'ml-auto'}`} disabled={busy} onClick={send}>
                  {busy ? 'Please wait…' : revising ? 'Send new version' : 'Finish and send to reception'}
                </button>
              </>
            )}
          </div>
        </section>

        <aside className="space-y-6">
          <section className="panel p-5">
            <h2 className="text-xl font-medium">Notes</h2>
            <p className="mb-2 text-sm text-soft">Not printed and not shown to reception. The patient can receive them on WhatsApp if they booked there.</p>
            <textarea
              className="field"
              rows={5}
              aria-label="Notes"
              value={notes}
              disabled={locked || busy}
              onChange={(e) => {
                touch();
                setNotes(e.target.value);
              }}
            />
            {visit.appointmentType === 'ONLINE' && !locked ? (
              <MeetSummary
                visitId={id}
                onSummary={(text) => {
                  if (closed.current) return; // it was sent while the call was being summarised
                  touch();
                  setNotes((n) => (n.trim() ? `${n.trim()}\n\n${text}` : text));
                }}
              />
            ) : null}
          </section>
          <section className="panel p-5">
            <h2 className="text-xl font-medium">Earlier visits</h2>
            {history.length ? (
              <div className="mt-3 divide-y divide-line">
                {history.map((v) => (
                  <div key={v.id} className="py-4 first:pt-0 last:pb-0">
                    <HistoryEntry
                      v={v}
                      onRepeat={
                        locked ? undefined : (items) => {
                              const have = new Set(sheet.items.map((m) => medicineKey(m.name)));
                              const fresh = items.filter((m) => !have.has(medicineKey(m.name)));
                              if (fresh.length) edit({ items: [...sheet.items.filter((m) => m.name.trim()), ...fresh.map(row)] });
                            }
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-soft">First visit</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-4">
      <span className="text-soft sm:pt-2.5">{label}</span>
      {children}
    </label>
  );
}

function MedicineRow({ n, m, onChange, onRemove }: { n: number; m: Medicine; onChange: (patch: Partial<Medicine>) => void; onRemove: () => void }) {
  const doses = parseDoses(m.frequency);
  return (
    <li className="grid grid-cols-[20px_minmax(0,1fr)_36px] gap-x-2 gap-y-2 py-4">
      <span className="pt-2.5 tabular-nums text-muted">{n}</span>
      <div className="space-y-2">
        <input
          className="field font-medium"
          list="medicine-names"
          placeholder="Medicine and strength, e.g. Tab. Amlodipine 5 mg"
          aria-label={`Medicine ${n}`}
          maxLength={160}
          value={m.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
        <div className="flex flex-wrap items-end gap-2">
          {doses ? (
            (['Morning', 'Noon', 'Night'] as const).map((label, k) => (
              <label key={label}>
                <span className="label mb-0.5">{label}</span>
                <select
                  className="field w-[68px] px-2 tabular-nums"
                  value={doses[k]}
                  onChange={(e) => onChange({ frequency: doses.map((d, x) => (x === k ? e.target.value : d)).join('-') })}
                >
                  {[...new Set([...DOSES, doses[k]])].map((d) => (
                    <option key={d} value={d}>
                      {d === '0' ? '–' : d}
                    </option>
                  ))}
                </select>
              </label>
            ))
          ) : (
            <label>
              <span className="label mb-0.5">How often</span>
              <input
                className="field w-[220px]"
                list="frequency-text"
                maxLength={60}
                value={m.frequency}
                onChange={(e) => onChange({ frequency: e.target.value })}
              />
              <datalist id="frequency-text">
                {FREE_TEXT.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </label>
          )}
          <label>
            <span className="label mb-0.5">When</span>
            <select className="field w-36 px-2" value={m.timing ?? ''} onChange={(e) => onChange({ timing: e.target.value })}>
              {[...new Set(['', 'After food', 'Before food', 'With food', 'Empty stomach', m.timing ?? ''])].map((t) => (
                <option key={t} value={t}>
                  {t || 'Any time'}
                </option>
              ))}
            </select>
          </label>
          <div>
            <label className="label mb-0.5" htmlFor={`days-${n}`}>
              For
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`days-${n}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                step={1}
                className="field w-24 tabular-nums"
                value={daysOf(m.duration)}
                onChange={(e) => onChange({ duration: daysText(e.target.value) })}
              />
              <span className="text-soft">days</span>
            </div>
          </div>
          <button type="button" className="btn btn-quiet h-10" onClick={() => onChange({ frequency: doses ? 'SOS' : '1-0-1' })}>
            {doses ? 'Other timing' : 'Morning, noon, night'}
          </button>
        </div>
        <input
          className="field"
          placeholder="Instruction for the patient (optional)"
          aria-label={`Instruction for medicine ${n}`}
          maxLength={200}
          value={m.note ?? ''}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </div>
      <button type="button" className="btn btn-quiet mt-0.5 size-9 px-0" aria-label={`Remove medicine ${n}`} onClick={onRemove}>
        <Trash2 size={16} strokeWidth={1.5} />
      </button>
    </li>
  );
}
