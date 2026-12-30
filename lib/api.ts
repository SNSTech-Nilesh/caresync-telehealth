'use client';

import { setStoredUser } from '@/lib/hooks/use-auth';

/** JSON fetch that throws readable errors, and signs the browser out when the session has ended. */
export async function api<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? (init?.body !== undefined ? 'POST' : 'GET'),
      headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) setStoredUser(null);
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data as T;
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

export interface PdfRequest {
  title: string;
  /** The PDF's address, or work that ends with it (a preview saves the draft first). */
  url: string | (() => Promise<string>);
}

/** Shows a PDF in the page's viewer. */
export function openPdf(request: PdfRequest) {
  window.dispatchEvent(new CustomEvent('caresync_open_pdf', { detail: request }));
}

export async function fetchPdf(url: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  if (res.status === 401) setStoredUser(null);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not open the PDF.');
  return res.blob();
}

/** Opens the print dialog for a PDF without leaving the page. */
export function printBlob(blob: Blob): void {
  const src = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.src = src;
  frame.onload = () => {
    try {
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
    } catch {
      window.open(src, '_blank');
    }
  };
  document.body.appendChild(frame);
  setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(src);
  }, 10 * 60_000);
}

export const printPdf = async (url: string) => printBlob(await fetchPdf(url));

/** Saves a file from the server to this computer, under the given name. */
export async function downloadFile(url: string, name: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  if (res.status === 401) setStoredUser(null);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not download the file.');
  const src = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = src;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(src), 60_000);
}
