'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/** Native modal dialog: focus trapping and Escape come from the browser. */
export default function Dialog({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={`rise m-auto max-h-[92dvh] w-[calc(100%-32px)] overflow-y-auto rounded-panel bg-card text-ink shadow-[0_8px_24px_rgb(0_0_0/0.12)] backdrop:bg-ink/45 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
    >
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-medium leading-7">{title}</h2>
          <button type="button" className="btn btn-quiet -mr-2 size-9 px-0" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
