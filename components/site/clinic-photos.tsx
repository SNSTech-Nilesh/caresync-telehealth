/* eslint-disable @next/next/no-img-element -- pictures are already resized before upload and served by our own API */
import { imageUrl, type DoctorPicture } from '@/lib/types/doctor-page';

/** The clinic in pictures: the first one large, the rest beside and below it. */
export default function ClinicPhotos({ photos }: { photos: DoctorPicture[] }) {
  if (!photos.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {photos.map((p, i) => (
        <li key={p.id} className={i === 0 ? 'col-span-2 lg:row-span-2' : ''}>
          <figure className="relative h-full overflow-hidden rounded-[16px] bg-raised">
            <img src={imageUrl(p.id)} alt={p.caption ?? 'The clinic'} loading="lazy" className={`w-full object-cover ${i === 0 ? 'aspect-[4/3] lg:h-full' : 'aspect-[4/3]'}`} />
            {p.caption ? <figcaption className="absolute bottom-3 left-3 rounded-[6px] bg-ink/75 px-2.5 py-1 text-sm text-white">{p.caption}</figcaption> : null}
          </figure>
        </li>
      ))}
    </ul>
  );
}
