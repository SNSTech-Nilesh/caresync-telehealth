/* eslint-disable @next/next/no-img-element -- pictures are already resized before upload and served by our own API */
import Link from 'next/link';
import { formatDate } from '@/lib/clinic-time';
import { imageUrl, type DoctorEntryView } from '@/lib/types/doctor-page';

/** Opens the article here, or on the site it was published on when only a link was given. */
export default function ArticleCard({ article }: { article: DoctorEntryView }) {
  const inner = (
    <>
      {article.imageId ? <img src={imageUrl(article.imageId)} alt="" loading="lazy" className="mb-4 aspect-[3/2] w-full rounded-[14px] object-cover" /> : null}
      <h3 className="text-xl font-medium leading-7 group-hover:text-accent">{article.title}</h3>
      {article.body ? <p className="mt-2 line-clamp-3 text-soft">{article.body}</p> : null}
      <p className="mt-3 text-sm text-muted">{article.body ? formatDate(article.createdAt) : `Read on ${new URL(article.link!).hostname.replace(/^www\./, '')}`}</p>
    </>
  );
  return article.body ? (
    <Link href={`/articles/${article.id}`} className="group block">
      {inner}
    </Link>
  ) : (
    <a href={article.link!} target="_blank" rel="noopener noreferrer" className="group block">
      {inner}
    </a>
  );
}
