/* eslint-disable @next/next/no-img-element -- pictures are already resized before upload and served by our own API */
import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import ArticleCard from '@/components/site/article-card';
import ClinicPhotos from '@/components/site/clinic-photos';
import Loader from '@/components/loader';
import { doctorNames } from '@/lib/hours';
import { getPublicDoctor } from '@/lib/services/doctor-service';
import { getPublicPage } from '@/lib/services/doctor-page';
import { imageUrl, lines, type EntryKind } from '@/lib/types/doctor-page';

export const metadata: Metadata = { title: 'About the doctor' };

export default function AboutPage() {
  return (
    <Suspense fallback={<Loader text="Getting the doctor’s profile ready…" className="min-h-[60dvh] justify-center" />}>
      <About />
    </Suspense>
  );
}

const RECORD: [EntryKind, string][] = [
  ['EDUCATION', 'Education'],
  ['EXPERIENCE', 'Experience'],
  ['AWARD', 'Awards'],
  ['MEMBERSHIP', 'Memberships'],
  ['RESEARCH', 'Research'],
];

async function About() {
  await connection();
  const doctor = await getPublicDoctor();
  if (!doctor) return <p className="mx-auto max-w-6xl px-6 py-24 text-soft">The clinic has not been set up yet.</p>;
  const page = await getPublicPage(doctor.id);
  const { name, qualifications } = doctorNames(doctor);
  const of = (kind: EntryKind) => page.entries.filter((e) => e.kind === kind);
  const treats = lines(page.treats);
  const certificates = of('CERTIFICATE');
  const articles = of('ARTICLE');
  const years = page.practisingSince ? new Date().getFullYear() - page.practisingSince : 0;
  const facts = [
    years > 0 && ['Experience', `${years} ${years === 1 ? 'year' : 'years'}`],
    page.languages && ['Speaks', page.languages],
    doctor.registrationNumber && ['Registration no.', doctor.registrationNumber],
  ].filter((f): f is [string, string] => Boolean(f));
  const heading = 'text-[34px] font-medium leading-10 tracking-[-0.01em] sm:text-[34px] sm:leading-[42px]';

  return (
    <article>
      <header className="bg-wall">
        <div className={`mx-auto grid max-w-6xl items-center gap-10 px-6 py-14 lg:gap-16 lg:py-20 ${page.photoId ? 'lg:grid-cols-[22rem_1fr]' : ''}`}>
          {page.photoId ? <img src={imageUrl(page.photoId)} alt={name} className="rise aspect-[4/5] w-full max-w-[22rem] rounded-[20px] object-cover" /> : null}
          <div className="rise">
            <h1 className="text-[44px] font-semibold leading-[1.04] tracking-[-0.025em] sm:text-[60px]">{name}</h1>
            <p className="mt-3 text-xl leading-8 text-ink/80">{[qualifications, doctor.specialization].filter(Boolean).join(', ')}</p>
            {doctor.bio ? <p className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-8">{doctor.bio}</p> : null}
            {facts.length ? (
              <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-soft">{label}</dt>
                    <dd className="text-xl font-medium leading-8">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <Link href="/#book" className="btn btn-primary btn-lg mt-8">Book a visit</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-16 px-6 py-16 lg:space-y-20 lg:py-20">
        {treats.length ? (
          <section>
            <h2 className={heading}>Treats</h2>
            <ul className="mt-6 grid gap-x-10 border-t border-ink/15 sm:grid-cols-2 lg:grid-cols-3">
              {treats.map((t) => (
                <li key={t} className="border-b border-ink/15 py-3 text-lg">
                  {t}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {RECORD.map(([kind, title]) => {
          const entries = of(kind);
          return entries.length ? (
            <section key={kind} className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
              <h2 className={heading}>{title}</h2>
              <ul className="divide-y divide-ink/15 border-y border-ink/15">
                {entries.map((e) => (
                  <li key={e.id} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-medium leading-7">{e.title}</h3>
                      {e.place ? <p className="text-soft">{e.place}</p> : null}
                      {e.body ? <p className="mt-2 max-w-2xl whitespace-pre-line">{e.body}</p> : null}
                      {e.link ? (
                        <a href={e.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-medium text-accent underline underline-offset-4">
                          Read the paper
                        </a>
                      ) : null}
                      {e.imageId ? <img src={imageUrl(e.imageId)} alt={e.title} loading="lazy" className="mt-4 max-h-64 rounded-[12px]" /> : null}
                    </div>
                    {e.period ? <p className="tabular-nums text-soft">{e.period}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null;
        })}

        {certificates.length ? (
          <section>
            <h2 className={heading}>Certificates</h2>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {certificates.map((c) => (
                <li key={c.id} className="overflow-hidden rounded-[16px] border border-ink/15 bg-card">
                  {c.imageId ? (
                    <a href={imageUrl(c.imageId)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${c.title}`}>
                      <img src={imageUrl(c.imageId)} alt={c.title} loading="lazy" className="aspect-[4/3] w-full bg-raised object-contain p-3" />
                    </a>
                  ) : null}
                  <div className="p-5">
                    <h3 className="text-lg font-medium leading-7">{c.title}</h3>
                    <p className="text-soft">{[c.place, c.period].filter(Boolean).join(', ')}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {page.clinicPhotos.length ? (
          <section>
            <h2 className={`${heading} mb-6`}>The clinic</h2>
            <ClinicPhotos photos={page.clinicPhotos} />
          </section>
        ) : null}

        {articles.length ? (
          <section id="articles">
            <h2 className={heading}>Articles</h2>
            <div className="mt-6 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((a) => (
                <ArticleCard key={a.id} article={a} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </article>
  );
}
