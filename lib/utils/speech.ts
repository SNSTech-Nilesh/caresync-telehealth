/**
 * Minimal typings for the Web Speech API as used by the hero components.
 * The browser DOM lib does not ship SpeechRecognition, and these components only use these members.
 */

export interface SpeechResultAlternative {
  transcript: string;
  confidence?: number;
}

export interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<SpeechResultAlternative> & { isFinal?: boolean }>;
  resultIndex?: number;
}

export interface SpeechErrorEvent {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** Returns the browser's SpeechRecognition constructor (standard or WebKit-prefixed), or null if unsupported. */
export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Keeps a reference to the current Maya utterance on window (used by the voice UI). */
export function setMayaUtterance(utterance: SpeechSynthesisUtterance | null): void {
  (window as unknown as { __mayaUtterance?: SpeechSynthesisUtterance | null }).__mayaUtterance = utterance;
}
