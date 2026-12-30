import Link from 'next/link';

const PLACES = [
  { role: 'PATIENT', href: '/login', label: 'Patient' },
  { role: 'DOCTOR', href: '/doctor', label: 'Doctor' },
  { role: 'RECEPTIONIST', href: '/reception', label: 'Reception' },
  { role: 'CHEMIST', href: '/chemist', label: 'Chemist' },
  { role: 'LAB', href: '/lab', label: 'Laboratory' },
] as const;

/** The other sign-in pages, in the bottom right corner of each sign-in page. */
export default function OtherSignIns({ except }: { except: (typeof PLACES)[number]['role'] }) {
  return (
    <nav aria-label="Other sign in" className="mt-auto self-end px-6 pb-8 pt-10 text-right text-sm text-soft">
      <p className="mb-2">Sign in as</p>
      <ul className="flex flex-wrap justify-end gap-x-5 gap-y-2">
        {PLACES.filter((p) => p.role !== except).map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="font-medium text-ink underline-offset-4 transition-colors duration-150 hover:text-accent hover:underline">
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
