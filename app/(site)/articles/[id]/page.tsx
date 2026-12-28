/* eslint-disable @next/next/no-img-element -- pictures are already resized before upload and served by our own API */
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import Loader from '@/components/loader';
import { formatDate } from '@/lib/clinic-time';
import { doctorNames } from '@/lib/hours';
import { getPublicDoctor } from '@/lib/services/doctor-service';
import { getPublicPage } from '@/lib/services/doctor-page';
import { imageUrl } from '@/lib/types/doctor-page';

type Props = { params: Promise<{ id: string }> };

export default function ArticlePage({ params }: Props) {
  return (
    <Suspense fallback={<Loader text="Opening the article…" className="min-h-[60dvh] justify-center" />}>
      <Article params={params} />
    </Suspense>
  );
}

async function Article({ params }: Props) {
  await connection();
  const { id } = await params;
  const doctor = await getPublicDoctor();
  const article = doctor && (await getPublicPage(doctor.id)).entries.find((e) => e.id === id && e.kind === 'ARTICLE' && e.body);
  if (!doctor || !article) notFound();
  return (
    <article className="mx-auto max-w-2xl px-6 py-14 lg:py-20">
      <h1 className="text-balance text-[38px] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[52px]">{article.title}</h1>
      <p className="mt-4 text-soft">
        <Link href="/about" className="font-medium text-accent underline underline-offset-4">
          {doctorNames(doctor).name}
        </Link>
        , {formatDate(article.createdAt)}
      </p>
      {article.imageId ? <img src={imageUrl(article.imageId)} alt="" className="mt-8 w-full rounded-[16px]" /> : null}
      <div className="mt-8 space-y-5 text-lg leading-8">
        {article.body!.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="whitespace-pre-line break-words">
            {p}
          </p>
        ))}
      </div>
      {article.link ? (
        <a href={article.link} target="_blank" rel="noopener noreferrer" className="mt-8 inline-block font-medium text-accent underline underline-offset-4">
          Also published on {new URL(article.link).hostname.replace(/^www\./, '')}
        </a>
      ) : null}
      <p className="mt-12 border-t border-ink/15 pt-6 text-soft">This article is general advice. See a doctor about your own symptoms.</p>
      <Link href="/#book" className="btn btn-primary btn-lg mt-6">Book a visit</Link>
    </article>
  );
}
