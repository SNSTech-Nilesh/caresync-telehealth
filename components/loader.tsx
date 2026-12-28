import { LoaderCircle } from 'lucide-react';

/** Shown while a screen waits for the server. The text says what is being prepared. */
export default function Loader({ text = 'Loading…', className = '' }: { text?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`rise flex min-h-32 flex-col items-center justify-center gap-3 py-10 text-center text-soft ${className}`}>
      <LoaderCircle size={22} strokeWidth={1.5} className="animate-spin text-accent" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
