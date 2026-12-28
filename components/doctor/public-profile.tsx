'use client';

/* eslint-disable @next/next/no-img-element -- pictures are already resized before upload and served by our own API */

import { useEffect, useState } from 'react';
import { ImagePlus, Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import Dialog from '@/components/dialog';
import Loader from '@/components/loader';
import { api, errorText } from '@/lib/api';
import { shrinkImage } from '@/lib/shrink-image';
import { imageUrl, MAX_CLINIC_PHOTOS, type DoctorEntryView, type DoctorPageView, type EntryKind } from '@/lib/types/doctor-page';

type Form = { title: string; place?: string; period?: string; body?: string; link?: string; image?: string };

/** What each kind of entry is called, and the fields it asks for. */
const KINDS: { kind: EntryKind; heading: string; hint: string; add: string; fields: Form }[] = [
  { kind: 'EDUCATION', heading: 'Education', hint: 'Degrees and training', add: 'Add a degree', fields: { title: 'Degree, for example MBBS', place: 'College or university', period: 'Year' } },
  { kind: 'EXPERIENCE', heading: 'Experience', hint: 'Hospitals and clinics you have worked at', add: 'Add a position', fields: { title: 'Position', place: 'Hospital or clinic', period: 'Years, for example 2014 to 2019', body: 'What you did there' } },
  { kind: 'CERTIFICATE', heading: 'Certificates', hint: 'Fellowships, courses and licences, with a photo of each', add: 'Add a certificate', fields: { title: 'Name of the certificate', place: 'Issued by', period: 'Year', image: 'Photo or scan' } },
  { kind: 'AWARD', heading: 'Awards', hint: 'Honours and recognition', add: 'Add an award', fields: { title: 'Award', place: 'Given by', period: 'Year', image: 'Photo' } },
  { kind: 'MEMBERSHIP', heading: 'Memberships', hint: 'Medical councils and associations', add: 'Add a membership', fields: { title: 'Association or council', period: 'Since' } },
  { kind: 'RESEARCH', heading: 'Research', hint: 'Papers and studies', add: 'Add a paper', fields: { title: 'Title of the paper', place: 'Journal or conference', period: 'Year', body: 'Short summary', link: 'Link to the paper' } },
  { kind: 'ARTICLE', heading: 'Articles', hint: 'Health advice you write for patients', add: 'Write an article', fields: { title: 'Title', body: 'Article', link: 'Link, if it is published elsewhere', image: 'Cover picture' } },
];

async function upload(file: File, kind: 'PROFILE' | 'CLINIC' | 'ENTRY') {
  const form = new FormData();
  form.set('kind', kind);
  form.set('file', await shrinkImage(file, kind === 'PROFILE' ? 1200 : 1600), 'picture.jpg');
  const res = await fetch('/api/doctor/images', { method: 'POST', body: form }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (!res?.ok) throw new Error(data?.error || 'The picture was not uploaded. Check your internet and try again.');
  return data as { id: string; page: DoctorPageView };
}

export default function PublicProfile() {
  const [page, setPage] = useState<DoctorPageView | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [open, setOpen] = useState<{ kind: EntryKind; entry?: DoctorEntryView } | null>(null);

  useEffect(() => {
    api<{ page: DoctorPageView; onWebsite: boolean }>('/api/doctor/page')
      .then((r) => {
        setPage(r.page);
        setHidden(!r.onWebsite);
      })
      .catch((err) => setError(errorText(err)));
  }, []);

  const run = async (label: string, work: () => Promise<{ page: DoctorPageView }>) => {
    setWorking(label);
    setError(null);
    try {
      setPage((await work()).page);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setWorking(null);
    }
  };

  if (!page) return error ? <p className="mt-6 text-bad">{error}</p> : <Loader text="Getting your public profile ready…" />;

  const addPhotos = (files: File[]) =>
    run('Uploading photos…', async () => {
      let latest = page;
      for (const f of files) {
        latest = (await upload(f, 'CLINIC')).page;
        setPage(latest); // shown even when a later one fails
      }
      return { page: latest };
    });

  return (
    <div className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-medium leading-8">What patients see</h2>
          <p className="text-soft">Every patient can see this on the website. Empty sections stay hidden.</p>
        </div>
        <a className="btn btn-secondary" href="/about" target="_blank" rel="noopener noreferrer">
          View public profile
        </a>
      </div>
      {hidden ? <p className="mt-4 rounded-control bg-warn-wash px-3 py-2 text-sm text-warn">The website shows the clinic’s first doctor account, so this profile is saved but not shown yet.</p> : null}
      <p role="status" className={`mt-3 min-h-6 text-sm ${error ? 'text-bad' : 'text-soft'}`}>
        {error ?? working}
      </p>

      <div className="mt-3 space-y-6">
        <section className="panel p-6">
          <h3 className="text-lg font-medium">Your photo</h3>
          <div className="mt-4 flex items-center gap-5">
            {page.photoId ? (
              <img src={imageUrl(page.photoId)} alt="Your profile" className="size-28 rounded-[14px] object-cover" />
            ) : (
              <span className="grid size-28 place-items-center rounded-[14px] bg-raised text-muted">
                <UserRound size={36} strokeWidth={1.25} />
              </span>
            )}
            <div className="flex flex-wrap gap-2">
              <FileButton label={page.photoId ? 'Change photo' : 'Add photo'} disabled={!!working} onPick={([f]) => run('Uploading your photo…', () => upload(f, 'PROFILE'))} />
              {page.photoId ? (
                <button type="button" className="btn btn-quiet" disabled={!!working} onClick={() => run('Removing…', () => api(`/api/doctor/images/${page.photoId}`, { method: 'DELETE' }))}>
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <Details page={page} onSaved={setPage} />

        <section className="panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-medium">Clinic photos</h3>
              <p className="text-sm text-soft">
                {page.clinicPhotos.length} of {MAX_CLINIC_PHOTOS}. Show the entrance, waiting room and consulting room. Avoid photos with patients in them.
              </p>
            </div>
            <FileButton label="Add photos" multiple disabled={!!working || page.clinicPhotos.length >= MAX_CLINIC_PHOTOS} onPick={addPhotos} />
          </div>
          {page.clinicPhotos.length ? (
            <ul className="stagger mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {page.clinicPhotos.map((p) => (
                <li key={p.id}>
                  <div className="relative">
                    <img src={imageUrl(p.id)} alt={p.caption ?? 'Clinic'} className="aspect-[4/3] w-full rounded-[10px] object-cover" />
                    <button
                      type="button"
                      aria-label="Remove this photo"
                      disabled={!!working}
                      onClick={() => confirm('Remove this photo?') && run('Removing…', () => api(`/api/doctor/images/${p.id}`, { method: 'DELETE' }))}
                      className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center rounded-control bg-ink/70 text-white hover:bg-ink"
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                  <input
                    className="field mt-2 h-9 text-sm"
                    aria-label="Caption"
                    placeholder="Caption, for example Waiting room"
                    maxLength={120}
                    defaultValue={p.caption ?? ''}
                    onBlur={(e) => {
                      const caption = e.target.value.trim();
                      if (caption !== (p.caption ?? '')) void run('Saving…', () => api(`/api/doctor/images/${p.id}`, { method: 'PATCH', body: { caption } }));
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {KINDS.map(({ kind, heading, hint, add }) => {
          const entries = page.entries.filter((e) => e.kind === kind);
          return (
            <section key={kind} className="panel p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-medium">{heading}</h3>
                  <p className="text-sm text-soft">{hint}</p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => setOpen({ kind })}>
                  <Plus size={16} strokeWidth={1.5} /> {add}
                </button>
              </div>
              {entries.length ? (
                <ul className="mt-4 divide-y divide-line border-t border-line">
                  {entries.map((e) => (
                    <li key={e.id} className="flex items-center gap-4 py-3">
                      {e.imageId ? <img src={imageUrl(e.imageId)} alt="" className="size-12 shrink-0 rounded-[6px] object-cover" /> : null}
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-medium">{e.title}</p>
                        <p className="break-words text-sm text-soft">{[e.place, e.period].filter(Boolean).join(', ')}</p>
                      </div>
                      <button type="button" className="btn btn-quiet size-9 px-0" aria-label={`Edit ${e.title}`} onClick={() => setOpen({ kind, entry: e })}>
                        <Pencil size={16} strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet size-9 px-0"
                        aria-label={`Delete ${e.title}`}
                        disabled={!!working}
                        onClick={() => confirm(`Delete “${e.title}”?`) && run('Deleting…', () => api(`/api/doctor/entries/${e.id}`, { method: 'DELETE' }))}
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      {open ? (
        <EntryDialog
          {...open}
          onClose={() => setOpen(null)}
          onSaved={(p) => {
            setPage(p);
            setOpen(null);
          }}
        />
      ) : null}
    </div>
  );
}

function FileButton({ label, multiple, disabled, onPick }: { label: string; multiple?: boolean; disabled?: boolean; onPick: (files: File[]) => void }) {
  return (
    <label className={`btn btn-secondary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
      <ImagePlus size={16} strokeWidth={1.5} /> {label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) onPick(files);
        }}
      />
    </label>
  );
}

function Details({ page, onSaved }: { page: DoctorPageView; onSaved: (p: DoctorPageView) => void }) {
  const [form, setForm] = useState({ practisingSince: String(page.practisingSince ?? ''), languages: page.languages ?? '', treats: page.treats ?? '' });
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      onSaved((await api<{ page: DoctorPageView }>('/api/doctor/page', { method: 'PATCH', body: form })).page);
      setNote({ text: 'Saved' });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} onChange={() => setNote(null)} className="panel p-6">
      <fieldset disabled={busy}>
      <h3 className="text-lg font-medium">Details</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Practising since (year)</span>
          <input
            className="field tabular-nums"
            inputMode="numeric"
            maxLength={4}
            value={form.practisingSince}
            onChange={(e) => setForm({ ...form, practisingSince: e.target.value.replace(/\D/g, '') })}
          />
        </label>
        <label>
          <span className="label">Languages you speak</span>
          <input className="field" maxLength={200} value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} />
        </label>
        <label className="sm:col-span-2">
          <span className="label">What you treat, one on each line</span>
          <textarea className="field" rows={5} maxLength={2000} value={form.treats} onChange={(e) => setForm({ ...form, treats: e.target.value })} />
        </label>
      </div>
      <div className="mt-5 flex items-center gap-4">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save details'}
        </button>
        <span role="status" className={`text-sm ${note?.bad ? 'text-bad' : 'text-accent'}`}>
          {note?.text}
        </span>
      </div>
      </fieldset>
    </form>
  );
}

function EntryDialog({ kind, entry, onClose, onSaved }: { kind: EntryKind; entry?: DoctorEntryView; onClose: () => void; onSaved: (p: DoctorPageView) => void }) {
  const { add, fields, heading } = KINDS.find((k) => k.kind === kind)!;
  const [form, setForm] = useState({
    title: entry?.title ?? '',
    place: entry?.place ?? '',
    period: entry?.period ?? '',
    body: entry?.body ?? '',
    link: entry?.link ?? '',
    imageId: entry?.imageId ?? null,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void attempt('Saving…', async () => {
      const r = await api<{ page: DoctorPageView }>(entry ? `/api/doctor/entries/${entry.id}` : '/api/doctor/entries', {
        method: entry ? 'PATCH' : 'POST',
        body: { kind, ...form },
      });
      onSaved(r.page);
    });
  };
  const input = (key: 'place' | 'period' | 'link') =>
    fields[key] ? (
      <label key={key} className="block">
        <span className="label">{fields[key]}</span>
        <input className="field" inputMode={key === 'link' ? 'url' : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      </label>
    ) : null;

  return (
    <Dialog title={entry ? `Edit ${heading.toLowerCase()}` : add} wide={kind === 'ARTICLE'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <label className="block">
          <span className="label">{fields.title}</span>
          <input className="field" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        {input('place')}
        {input('period')}
        {fields.body ? (
          <label className="block">
            <span className="label">{fields.body}</span>
            <textarea
              className="field"
              rows={kind === 'ARTICLE' ? 12 : 4}
              maxLength={kind === 'ARTICLE' ? 20_000 : 2000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
        ) : null}
        {input('link')}
        {fields.image ? (
          <div>
            <p className="label">{fields.image}</p>
            <div className="flex items-center gap-3">
              {form.imageId ? <img src={imageUrl(form.imageId)} alt="" className="h-20 w-28 rounded-[8px] object-cover" /> : null}
              <FileButton
                label={form.imageId ? 'Change' : 'Add picture'}
                disabled={!!busy}
                onPick={([f]) =>
                  attempt('Uploading…', async () => {
                    const { id } = await upload(f, 'ENTRY');
                    setForm((now) => ({ ...now, imageId: id }));
                  })
                }
              />
              {form.imageId ? (
                <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => setForm({ ...form, imageId: null })}>
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <button className="btn btn-primary h-11 w-full" disabled={!!busy}>
          {busy ?? 'Save'}
        </button>
      </form>
    </Dialog>
  );
}
