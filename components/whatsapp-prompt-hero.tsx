'use client';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Video,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Clock,
  Mic,
  Volume2,
  Stethoscope,
  X,
  ShieldCheck,
  ChevronRight,
  AlertCircle,
  RotateCcw,
  Globe,
  Radio,
} from 'lucide-react';
import AudioWaveVisualizer from '@/components/audio-wave-visualizer';
import { prepareConversationalSpeech } from '@/lib/ai/speech-cleaner';
import { getSpeechRecognitionCtor, setMayaUtterance, type SpeechRecognitionLike, type SpeechResultEvent, type SpeechErrorEvent } from '@/lib/utils/speech';
import { useAuth, openAuthModal } from '@/lib/hooks/use-auth';

interface WhatsAppPromptHeroProps {
  onBookingSuccess?: () => void;
}

type VoiceState = 'idle' | 'listening' | 'maya_speaking' | 'processing';

interface ClinicalResponse {
  query: string;
  reply: string;
  spokenReply?: string;
  meetLink?: string | null;
  suggestedSlots: string[];
  isConfirmed: boolean;
  timestamp: string;
}

export default function WhatsAppPromptHero({ onBookingSuccess }: WhatsAppPromptHeroProps) {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [guestSessionPhone, setGuestSessionPhone] = useState<string>('');

  // Generate an isolated per-session guest phone when logged out so we never leak another user's name/history
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = 'caresync_guest_chat_phone';
    let stored = sessionStorage.getItem(key);
    if (!stored) {
      const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
      stored = `+9199${randomDigits}`;
      sessionStorage.setItem(key, stored);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    setGuestSessionPhone(stored);
  }, []);

  const simulatedPhone = user?.phoneNumber || guestSessionPhone || '+919900000000';

  // Active Clinical Response (Rendered cleanly INSIDE the main box, never detached underneath)
  const [activeResponse, setActiveResponse] = useState<ClinicalResponse | null>(null);

  // Conversational Voice State
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speechLanguage, setSpeechLanguage] = useState<'hi-IN' | 'en-IN'>('hi-IN');

  // Critical Refs to prevent Chrome GC and stale closure bugs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // Lets startListening call itself (retry loop) without referencing itself before it is declared.
  const startListeningRef = useRef<() => void>(() => {});
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const utteranceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const voiceModeRef = useRef(false);
  const voiceStateRef = useRef<VoiceState>('idle');
  const speechLanguageRef = useRef<'hi-IN' | 'en-IN'>('hi-IN');
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const handleSendRef = useRef<(messageText?: string) => Promise<void>>(async () => {});

  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  useEffect(() => {
    voiceStateRef.current = voiceState;
  }, [voiceState]);

  useEffect(() => {
    speechLanguageRef.current = speechLanguage;
  }, [speechLanguage]);

  // Preload browser speech synthesis voices reliably (Chrome/Safari load asynchronously)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const loadVoices = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length > 0) {
        voicesRef.current = v;
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const cleanForSpeech = (text: string) => prepareConversationalSpeech(text);

  const resolvePreferredVoice = (cleaned: string): { voice: SpeechSynthesisVoice | null; lang: string } => {
    const voices =
      voicesRef.current.length > 0
        ? voicesRef.current
        : typeof window !== 'undefined' && window.speechSynthesis
        ? window.speechSynthesis.getVoices()
        : [];

    const hasDevanagari = /[\u0900-\u097F]/.test(cleaned);
    const hasRomanHindi = /\b(namaste|hai|hain|karna|chahiye|naam|kripya|bataiye|kal|subah|shaam|mujhe|aapki|aapka|aap|kya|hui|dard|pet|bukhar|baje|haan|nahi|theek|ji|mein|se|ke|ko|ka|ki|maafi|chahti|hoon|gayi)\b/i.test(
      cleaned
    );
    const isHindi = hasDevanagari || hasRomanHindi || speechLanguageRef.current === 'hi-IN';

    const excludedVoices =
      /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Fred|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/i;

    const cleanVoices = voices.filter((v) => !excludedVoices.test(v.name));
    const pool = cleanVoices.length > 0 ? cleanVoices : voices;

    if (isHindi) {
      const hindiVoice =
        pool.find((v) => /Google\s*हिन्दी|Google\s*hi/i.test(v.name)) ||
        pool.find((v) => /Lekha|Kiyara|Neerja/i.test(v.name)) ||
        pool.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith('hi') && /Google|Natural|Siri/i.test(v.name)) ||
        pool.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith('hi'));

      if (hindiVoice) return { voice: hindiVoice, lang: hindiVoice.lang };
    }

    const englishVoice =
      pool.find(
        (v) =>
          v.lang.startsWith('en') &&
          /Google/i.test(v.name) &&
          /Female|UK English|US English|India|Natural/i.test(v.name)
      ) ||
      pool.find((v) => v.lang.startsWith('en') && /Google/i.test(v.name)) ||
      pool.find((v) => /Samantha|Karen|Tara|Moira|Tessa|Veena|Isha|Siri/i.test(v.name)) ||
      pool.find((v) => v.lang.replace('_', '-').toLowerCase() === 'en-in') ||
      pool.find((v) => v.lang.startsWith('en'));

    return {
      voice: englishVoice || null,
      lang: englishVoice?.lang || (isHindi ? 'hi-IN' : 'en-IN'),
    };
  };

  const extractSlotsFromText = (text: string): string[] => {
    const slotRegex = /\b(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm))\b/gi;
    const matches = text.match(slotRegex) || [];
    return Array.from(new Set(matches.map((s) => s.toUpperCase())));
  };

  const extractMeetLink = (text: string): string | null => {
    const meetMatch = text.match(/https:\/\/meet\.google\.com\/[a-z0-9\-]+/i);
    return meetMatch ? meetMatch[0] : null;
  };

  /**
   * Start listening using Web Speech API with auto-reconnection and robust state guards
   */
  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;

    // If speech synthesis is somehow still talking, stop it cleanly
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const SpeechRecognition = getSpeechRecognitionCtor();

    if (!SpeechRecognition) {
      setVoiceError('Speech recognition requires Google Chrome or Safari.');
      setVoiceMode(false);
      setVoiceState('idle');
      return;
    }

    // Stop existing instance safely
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      } catch (_) {}
      recognitionRef.current = null;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false; // continuous: false + auto-restart on end is far more stable across Chrome versions
      recognition.interimResults = true;
      recognition.lang = speechLanguageRef.current; // 'hi-IN' or 'en-IN'

      recognition.onstart = () => {
        isSpeakingRef.current = false;
        setVoiceState('listening');
        setVoiceError(null);
      };

      recognition.onresult = (event: SpeechResultEvent) => {
        if (isSpeakingRef.current) return;

        let currentTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }

        const trimmed = currentTranscript.trim();
        if (trimmed) {
          setPrompt(trimmed);

          // Debounce 1.4s of silence before auto-sending
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            if (trimmed && voiceModeRef.current && !isProcessingRef.current) {
              try {
                recognition.onend = null;
                recognition.stop();
              } catch (_) {}
              handleSendRef.current(trimmed);
            }
          }, 1400);
        }
      };

      recognition.onerror = (event: SpeechErrorEvent) => {
        // 'no-speech' happens naturally when user pauses; do NOT crash or exit voice mode
        if (event.error === 'no-speech') {
          return;
        }

        if (event.error === 'not-allowed') {
          setVoiceError('Microphone access denied. Please click Allow in your browser address bar.');
          setVoiceMode(false);
          setVoiceState('idle');
          return;
        }

        if (event.error === 'audio-capture') {
          setVoiceError('Microphone is busy. Retrying in a moment...');
        }
      };

      recognition.onend = () => {
        // If Voice Mode is active and neither Maya is speaking nor backend is processing, keep listening!
        if (voiceModeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
          setTimeout(() => {
            if (voiceModeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
              startListeningRef.current();
            }
          }, 250);
        }
      };

      recognition.start();
    } catch (err: unknown) {
      console.warn('SpeechRecognition start warning:', err);
      // Retry in 500ms if voice mode is still desired
      if (voiceModeRef.current && !isSpeakingRef.current) {
        setTimeout(() => {
          if (voiceModeRef.current && !isSpeakingRef.current) startListeningRef.current();
        }, 500);
      }
    }
  }, []);

  /**
   * Speak response using Web Speech Synthesis with Chrome GC preservation and reliable completion hook
   */
  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        if (voiceModeRef.current) startListening();
        return;
      }

      // Stop recognition while Maya is speaking to avoid hearing her own audio
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch (_) {}
      }

      window.speechSynthesis.cancel();
      if (utteranceTimeoutRef.current) clearTimeout(utteranceTimeoutRef.current);

      const cleaned = cleanForSpeech(text);
      if (!cleaned) {
        if (voiceModeRef.current) {
          setTimeout(() => startListening(), 300);
        }
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.rate = 1.02;
      utterance.pitch = 1.0;

      // Keep reference to prevent Chrome garbage collector bug
      activeUtteranceRef.current = utterance;
      setMayaUtterance(utterance);

      const { voice, lang } = resolvePreferredVoice(cleaned);
      if (voice) {
        utterance.voice = voice;
      }
      utterance.lang = lang;

      // Mark speaking BEFORE calling speak() so recognition.onend cannot race and cancel TTS
      isSpeakingRef.current = true;
      setVoiceState('maya_speaking');

      const finishSpeaking = () => {
        isSpeakingRef.current = false;
        activeUtteranceRef.current = null;
        setMayaUtterance(null);
        if (utteranceTimeoutRef.current) clearTimeout(utteranceTimeoutRef.current);

        if (voiceModeRef.current) {
          // Pause 350ms to allow audio pipeline to switch smoothly before listening
          setTimeout(() => {
            if (voiceModeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
              startListening();
            }
          }, 350);
        } else {
          setVoiceState('idle');
        }
      };

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setVoiceState('maya_speaking');
      };

      utterance.onend = finishSpeaking;
      utterance.onerror = finishSpeaking;

      // Chrome safety fallback: if onend never fires for any reason, force transition after estimated reading time
      const estimatedDurationMs = Math.max(3000, (cleaned.length / 12) * 1000 + 1500);
      utteranceTimeoutRef.current = setTimeout(() => {
        if (isSpeakingRef.current) {
          finishSpeaking();
        }
      }, estimatedDurationMs);

      window.speechSynthesis.speak(utterance);
    },
    [startListening]
  );

  /**
   * Toggle Voice Mode on/off
   */
  const handleToggleVoiceMode = () => {
    if (voiceMode) {
      // Turn off voice mode
      setVoiceMode(false);
      setVoiceState('idle');
      voiceModeRef.current = false;
      isSpeakingRef.current = false;
      isProcessingRef.current = false;
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (utteranceTimeoutRef.current) clearTimeout(utteranceTimeoutRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch (_) {}
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } else {
      // Turn on voice mode
      setVoiceMode(true);
      voiceModeRef.current = true;
      setVoiceError(null);

      // Clean, polite opener in Hindi/Rajasthani/English
      const opener =
        speechLanguage === 'en-IN'
          ? 'Hello! I am Maya, Doctor Priya Sharma’s receptionist. What time or symptoms would you like to share?'
          : 'नमस्ते! मैं डॉक्टर प्रिया शर्मा की रिसेप्शनिस्ट माया हूँ। आप कौन सा समय या लक्षण बताना चाहते हैं?';
      speakText(opener);
    }
  };

  /**
   * Send prompt to Maya AI webhook
   */
  const handleSend = async (messageText?: string) => {
    const textToSend = (messageText || prompt).trim();
    if (!textToSend || isProcessingRef.current) return;

    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    setLoading(true);
    isProcessingRef.current = true;
    setVoiceState('processing');
    setVoiceError(null);

    try {
      const res = await fetch('/api/webhooks/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: simulatedPhone,
          channel: 'WEB_CHAT',
          isAuthenticated: Boolean(user),
          authenticatedUserId: user?.id,
          authenticatedPhone: user?.phoneNumber,
          authenticatedName: user?.name,
          message: textToSend,
        }),
      });

      const data = await res.json();
      if (res.ok && data.reply) {
        if (data.authRequired) {
          openAuthModal('LOGIN', 'PATIENT', {
            reason: 'Please log in to confirm your booking or view your appointments.',
          });
        }
        const meetLink = extractMeetLink(data.reply);
        const slots = extractSlotsFromText(data.reply);
        const isConfirmed =
          data.reply.includes('Confirmed') ||
          data.reply.includes('confirm ho gayi') ||
          data.reply.includes('confirmed!') ||
          data.reply.includes('बुक हो गया') ||
          data.reply.includes('पक्को व्हे गयो') ||
          data.reply.includes('सफलतापूर्वक') ||
          Boolean(meetLink);

        const newResponse: ClinicalResponse = {
          query: textToSend,
          reply: data.reply,
          spokenReply: data.spokenReply,
          meetLink,
          suggestedSlots: slots,
          isConfirmed,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        setActiveResponse(newResponse);
        setPrompt('');

        if (isConfirmed) {
          onBookingSuccess?.();
        }

        isProcessingRef.current = false;

        // If Voice Mode is active, read the clinical reply and continue listening!
        if (voiceModeRef.current) {
          speakText(data.spokenReply || data.reply);
        } else {
          setVoiceState('idle');
        }
      } else {
        isProcessingRef.current = false;
        setVoiceError(data?.error || 'Could not get a response from Maya. Please try again.');
        if (voiceModeRef.current) {
          startListening();
        } else {
          setVoiceState('idle');
        }
      }
    } catch (err) {
      console.error('Error contacting Maya:', err);
      isProcessingRef.current = false;
      setVoiceError('Connection error while contacting Maya. Please try again.');
      if (voiceModeRef.current) {
        startListening();
      } else {
        setVoiceState('idle');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  return (
    <div className="w-full max-w-[92vw] sm:max-w-[85vw] lg:w-[65vw] lg:max-w-[960px] mx-auto shrink-0 transition-none">
      {/* THE HERO CLINICAL BOX - Organic Living Glass Chassis, strictly 65% width on laptop, locked 260px height */}
      <div className="relative w-full rounded-3xl organic-prompt-chassis overflow-hidden h-[260px] min-h-[260px] max-h-[260px] flex flex-col justify-between text-left">
        {/* Top Header Bar */}
        <div className="bg-white/80 px-5 py-2.5 border-b border-slate-200/70 flex items-center justify-between text-xs text-[#64748b] h-11 shrink-0 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-beacon" />
            <span className="font-bold text-[#0f172a]">Dr. Priya Sharma Clinic</span>
            <span className="text-[#94a3b8]">•</span>
            <span className="text-slate-600">AI Receptionist Maya</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Telehealth & In-Clinic Visits</span>
          </div>
        </div>

        {/* VOICE ACTIVE LIVE STATUS STRIP (When Voice Mode is turned on) */}
        {voiceMode && (
          <div
            className={`px-4 py-1.5 border-b text-xs flex items-center justify-between transition-colors shrink-0 ${
              voiceState === 'listening'
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                : voiceState === 'maya_speaking'
                ? 'bg-blue-50/90 border-blue-200 text-blue-900'
                : 'bg-amber-50/90 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <Mic
                className={`w-3.5 h-3.5 ${
                  voiceState === 'listening'
                    ? 'text-emerald-600 animate-pulse'
                    : voiceState === 'maya_speaking'
                    ? 'text-blue-600'
                    : 'text-amber-600'
                }`}
              />
              <span className="font-semibold text-[11px]">
                {voiceState === 'listening'
                  ? 'Listening... Speak in Hindi, English, or Rajasthani'
                  : voiceState === 'maya_speaking'
                  ? 'Maya is speaking...'
                  : voiceState === 'processing'
                  ? 'Processing request...'
                  : 'Voice Active'}
              </span>
            </div>

            <AudioWaveVisualizer
              active={voiceState === 'listening' || voiceState === 'maya_speaking'}
              barCount={5}
              color={voiceState === 'listening' ? 'bg-emerald-500' : 'bg-blue-500'}
              size="sm"
            />
          </div>
        )}

        {/* MAIN BODY: Shows Maya's answer directly INSIDE when active, or the clean prompt input */}
        {activeResponse ? (
          /* ACTIVE RESPONSE PANE (In-Place Transition - NO box below!) */
          <div className="p-4 flex-1 overflow-y-auto space-y-2.5 text-left animate-fadeIn">
            {/* Top row: Patient Query & Quick Actions */}
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-xs">
              <div className="flex items-center gap-2 text-slate-600 truncate max-w-[70%]">
                <span className="font-bold text-slate-900">You:</span>
                <span className="italic truncate">&ldquo;{activeResponse.query}&rdquo;</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakText(activeResponse.spokenReply || activeResponse.reply)}
                  title="Listen aloud"
                  className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveResponse(null)}
                  title="Ask new question"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>New</span>
                </button>
              </div>
            </div>

            {/* Maya's Clean Response */}
            <div className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line font-normal bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
              {activeResponse.reply}
            </div>

            {/* Recommended Slot Pills (Tap to confirm) */}
            {activeResponse.suggestedSlots.length > 0 && !activeResponse.isConfirmed && (
              <div className="pt-0.5 space-y-1">
                <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wide block">
                  Select a slot to confirm:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activeResponse.suggestedSlots.map((slot, sIdx) => (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() => handleSend(`Book slot for ${slot}`)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0a0a0c] hover:bg-blue-600 text-white font-semibold text-xs transition-colors shadow-2xs cursor-pointer active:scale-95"
                    >
                      <Clock className="w-3 h-3 text-blue-300" />
                      <span>{slot}</span>
                      <ChevronRight className="w-3 h-3 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Google Meet Confirmation Banner (if booked) */}
            {activeResponse.meetLink && (
              <div className="p-2.5 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Appointment Confirmed</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Encrypted Google Meet room generated.
                  </p>
                </div>

                <a
                  href={activeResponse.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Join Google Meet</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              </div>
            )}
          </div>
        ) : (
          /* IDLE PROMPT TEXTAREA - Generous fixed height & spacious typography */
          <div className="p-4 sm:p-5 flex-1 flex flex-col">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Describe symptoms or request a consultation (Hindi, English, or Rajasthani)..."
              className="w-full flex-1 resize-none text-base sm:text-lg text-[#0f172a] placeholder:text-slate-400 focus:outline-none bg-transparent leading-relaxed"
            />
          </div>
        )}

        {/* BOTTOM ACTION BAR - Deep Midnight Slate Bar with Voice Mode */}
        <div className="bg-[#0f172a] px-5 py-2.5 flex items-center justify-between gap-3 text-xs h-[52px] shrink-0">
          {/* Left: Conversational Voice Mode Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleVoiceMode}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                voiceMode
                  ? 'bg-blue-600 text-white border-blue-400 shadow-sm'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
              }`}
            >
              {voiceMode ? (
                <>
                  <Mic className="w-3.5 h-3.5 text-blue-200 animate-pulse" />
                  <span>
                    {voiceState === 'listening'
                      ? 'Listening...'
                      : voiceState === 'maya_speaking'
                      ? 'Maya Speaking...'
                      : voiceState === 'processing'
                      ? 'Processing...'
                      : 'Voice Active'}
                  </span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-blue-400" />
                  <span>Voice Mode</span>
                </>
              )}
            </button>

            {voiceMode && (
              <button
                type="button"
                onClick={handleToggleVoiceMode}
                className="px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 text-[11px] font-medium cursor-pointer"
              >
                End
              </button>
            )}
          </div>

          {/* Right: Submit Button */}
          <div className="flex items-center gap-2">
            {activeResponse && (
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Reply to Maya..."
                className="hidden sm:block text-xs px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-44"
              />
            )}

            <button
              type="button"
              onClick={() => handleSend()}
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 text-white font-bold text-xs transition-transform active:scale-95 shadow-sm cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <span>{activeResponse ? 'Send' : 'Run Triage'}</span>
                  <Send className="w-3 h-3" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Voice Error Notification */}
      {voiceError && (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{voiceError}</span>
          <button
            type="button"
            onClick={() => setVoiceError(null)}
            className="ml-auto text-amber-600 hover:text-amber-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
