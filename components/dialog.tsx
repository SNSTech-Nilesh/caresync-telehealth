'use client';

import { createContext, useContext, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const Close = createContext<() => void>(() => {});

/** The "Close" button at the bottom of a dialog. */
export function CloseButton() {
  return (
    <button type="button" className="btn btn-secondary" onClick={useContext(Close)}>
      Close
    </button>
  );
}

/** Native modal dialog: focus trapping and Escape come from the browser. Asks before typed work is thrown away. */
export default function Dialog({
  title,
  onClose,
  wide,
  askFirst = true,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  /** Set to false when nothing typed here is worth keeping. */
  askFirst?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const typed = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  const close = () => {
    if (askFirst && typed.current && !confirm('Close without saving? What you typed will be lost.')) return false;
    onClose();
    return true;
  };
  const outside = (e: React.MouseEvent) => {
    if (e.target !== ref.current) return false;
    const box = ref.current.getBoundingClientRect(); // the scroll bar belongs to the dialog too
    return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== ref.current) return; // closing a file chooser inside the dialog
        e.preventDefault();
        close();
      }}
      // Pressing Escape twice closes it in the browser without asking us first.
      onClose={(e) => {
        if (e.target === ref.current && !close()) ref.current.showModal();
      }}
      onMouseDown={(e) => outside(e) && close()}
      onChange={() => {
        typed.current = true;
      }}
      className={`rise m-auto max-h-[92dvh] w-[calc(100%-32px)] overflow-y-auto rounded-panel bg-card text-ink shadow-[0_8px_24px_rgb(0_0_0/0.12)] backdrop:bg-ink/45 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
    >
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-medium leading-7">{title}</h2>
          <button type="button" className="btn btn-quiet -mr-2 size-9 px-0" onClick={close} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <Close value={close}>{children}</Close>
      </div>
    </dialog>
  );
}
