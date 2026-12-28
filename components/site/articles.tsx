import Link from 'next/link';
import ArticleCard from '@/components/site/article-card';
import type { DoctorPageView } from '@/lib/types/doctor-page';

/** The latest three articles. Hidden until the doctor writes one. */
export default function Articles({ page }: { page: DoctorPageView }) {
  const articles = page.entries.filter((e) => e.kind === 'ARTICLE');
  if (!articles.length) return null;
  return (
    <section id="articles" className="bg-raised">
      <div className="mx-auto max-w-6xl px-6 py-20 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">From the doctor</h2>
          {articles.length > 3 ? (
            <Link href="/about#articles" className="btn btn-secondary btn-lg">
              All articles
            </Link>
          ) : null}
        </div>
        <div className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {articles.slice(0, 3).map((a) => (
            <ArticleCard key={a.id} article={a} />
          ))}
        </div>
      </div>
    </section>
  );
}
