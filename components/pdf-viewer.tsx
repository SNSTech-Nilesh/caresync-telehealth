'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Dialog from '@/components/dialog';
import { errorText, fetchPdf, printBlob, type PdfRequest } from '@/lib/api';

/**
 * Shows prescriptions inside the page. Pages are drawn on canvases, so it does not depend on pop-ups
 * or on the browser having its own PDF viewer. Open it with `openPdf()`.
 */
export default function PdfViewer() {
  const [request, setRequest] = useState<(PdfRequest & { key: number }) | null>(null);

  useEffect(() => {
    let key = 0;
    const open = (e: Event) => setRequest({ ...(e as CustomEvent<PdfRequest>).detail, key: ++key });
    window.addEventListener('caresync_open_pdf', open);
    return () => window.removeEventListener('caresync_open_pdf', open);
  }, []);

  if (!request) return null;
  return <Viewer key={request.key} request={request} onClose={() => setRequest(null)} />;
}

function Viewer({ request, onClose }: { request: PdfRequest; onClose: () => void }) {
  const pages = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      // The viewer loads while the server makes the PDF, not after it.
      const viewer = import('pdfjs-dist/legacy/build/pdf.mjs');
      viewer.catch(() => {}); // reported where it is awaited
      const url = typeof request.url === 'string' ? request.url : await request.url();
      const file = await fetchPdf(url);
      setBlob(file);
      const pdfjs = await viewer;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (900 / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.className = 'block w-full border border-line bg-white';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
        await page.render({ canvas, viewport }).promise;
        pages.current?.appendChild(canvas);
      }
      setDrawn(true);
    } catch (err) {
      setError(errorText(err));
    }
  }, [request]);

  useEffect(() => {
    if (started.current) return; // a preview saves the draft first, so it must run once
    started.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob!);
    a.download = `${request.title}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  };

  return (
    <Dialog title={request.title} onClose={onClose} wide>
      {error ? (
        <p role="alert" className="mb-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : !drawn ? (
        <p className="mb-4 text-soft" role="status">
          Preparing the PDF…
        </p>
      ) : null}
      {blob ? (
        <div className="mb-4 flex gap-2">
          <button type="button" className="btn btn-primary" onClick={() => printBlob(blob)}>
            Print
          </button>
          <button type="button" className="btn btn-secondary" onClick={download}>
            Download
          </button>
        </div>
      ) : null}
      <div ref={pages} className="space-y-4" />
    </Dialog>
  );
}
