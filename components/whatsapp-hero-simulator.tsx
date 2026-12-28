'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Radio,
  RefreshCw,
  Video,
  Building2,
  Calendar,
} from 'lucide-react';
import { prepareConversationalSpeech } from '@/lib/ai/speech-cleaner';
import { getSpeechRecognitionCtor, setMayaUtterance, type SpeechRecognitionLike, type SpeechResultEvent, type SpeechErrorEvent } from '@/lib/utils/speech';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
}

export default function WhatsAppHeroSimulator({
  onBookingSuccess,
}: {
  onBookingSuccess?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'bot',
      text: "नमस्ते! 🙏 केयरसिंक क्लिनिक में आपका स्वागत है। मैं माया हूँ, डॉक्टर प्रिया शर्मा की एआई बुकिंग रिसेप्शनिस्ट।\n\nक्या आप *ऑनलाइन वीडियो कंसल्टेशन* (Google Meet द्वारा) चाहते हैं या इंदिरानगर क्लिनिक में *इन-क्लिनिक विजिट*?",
      timestamp: 'Just now',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [simulatedPhone, setSimulatedPhone] = useState('+919876500001');

  // Voice Settings (Google Neural Voice by default for Live Voice Call)
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechTranscript, setSpeechTranscript] = useState('');

  // Call Mode State
  const [callActive, setCallActive] = useState(false);
  const [callStatus, setCallStatus] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [callDuration, setCallDuration] = useState(0);

  // Synchronous State Machine Refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const rearmTimerRef = useRef<NodeJS.Timeout | null>(null);
  const echoCooldownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const isStartingRef = useRef<boolean>(false);
  const currentTranscriptRef = useRef<string>('');
  const isContinuousCallRef = useRef<boolean>(false);
  const isListeningRef = useRef<boolean>(false);
  const isSpeakingRef = useRef<boolean>(false);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll ONLY the chat container, NEVER the whole webpage window!
  useEffect(() => {
    if (chatScrollContainerRef.current) {
      const container = chatScrollContainerRef.current;
      requestAnimationFrame(() => {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      });
    }
  }, [messages, loading]);

  // Load and cache browser voices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const updateVoices = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length > 0) setAvailableVoices(v);
    };

    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;

    return () => {
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Call duration counter
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (callActive) {
      timer = setInterval(() => setCallDuration((d) => d + 1), 1000);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
      setCallDuration(0);
    }
    return () => clearInterval(timer);
  }, [callActive]);

  // Clean text for speech
  const cleanForSpeech = (text: string): string => {
    return prepareConversationalSpeech(text);
  };

  // Resolve Google Neural Voice automatically
  const resolveGoogleNeuralVoice = (isHindiText: boolean): SpeechSynthesisVoice | null => {
    const voices =
      availableVoices.length > 0
        ? availableVoices
        : typeof window !== 'undefined' && window.speechSynthesis
        ? window.speechSynthesis.getVoices()
        : [];

    if (!voices || voices.length === 0) return null;

    if (isHindiText) {
      const googleHindi = voices.find((v) => v.name.includes('Google हिन्दी') || v.name.includes('Google hi'));
      if (googleHindi) return googleHindi;
      const lekha = voices.find((v) => v.name.includes('Lekha'));
      if (lekha) return lekha;
      const anyHindi = voices.find((v) => v.lang.replace('_', '-').startsWith('hi'));
      if (anyHindi) return anyHindi;
    }

    // 1. Google Neural Voice (Female / Natural Web Voice)
    const googleNeural = voices.find(
      (v) =>
        v.name.includes('Google') &&
        (v.name.includes('Female') || v.name.includes('UK English') || v.name.includes('US English') || v.name.includes('Natural'))
    );
    if (googleNeural) return googleNeural;

    // 2. Any Google Voice
    const anyGoogle = voices.find((v) => v.name.includes('Google') && v.lang.startsWith('en'));
    if (anyGoogle) return anyGoogle;

    // 3. High quality natural English voices (Samantha, Karen, Tara)
    const naturalFemale = voices.find(
      (v) =>
        (v.name.includes('Samantha') || v.name.includes('Karen') || v.name.includes('Tara') || v.name.includes('Moira')) &&
        !v.name.includes('Bad')
    );
    if (naturalFemale) return naturalFemale;

    const pleasantFallback = voices.find(
      (v) =>
        !v.name.includes('Bad') &&
        !v.name.includes('Bells') &&
        !v.name.includes('Boing') &&
        !v.name.includes('Fred') &&
        !v.name.includes('Albert') &&
        !v.name.includes('Zarvox') &&
        v.lang.startsWith('en')
    );

    return pleasantFallback || voices[0] || null;
  };

  // Stop listening cleanly & detach all listeners to prevent race conditions
  const stopListening = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (rearmTimerRef.current) {
      clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
    isListeningRef.current = false;
    setIsListening(false);

    if (recognitionRef.current) {
      try {
        const rec = recognitionRef.current;
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch (_) {}
      recognitionRef.current = null;
    }
    isStartingRef.current = false;
  };

  // Stop speaking cleanly
  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
    currentUtteranceRef.current = null;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    if (echoCooldownTimerRef.current) {
      clearTimeout(echoCooldownTimerRef.current);
      echoCooldownTimerRef.current = null;
    }
  };

  // Text-To-Speech execution (MUTEX: Mic is unconditionally OFF when bot speaks!)
  const speakText = (text: string, onEnd?: () => void) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onEnd?.();
      return;
    }

    try {
      // ISSUE 1 FIX: Turn off the microphone IMMEDIATELY before speaking!
      // This prevents the bot's speech coming out of speakers from being captured as user input.
      stopListening();
      stopSpeaking();

      const cleaned = cleanForSpeech(text);
      if (!cleaned) {
        onEnd?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleaned);
      currentUtteranceRef.current = utterance; // Prevent garbage collection in Chrome

      const isHindiScript = /[\u0900-\u097F]/.test(cleaned);

      // Natural human conversational rate & bright, clear pitch
      utterance.rate = 1.04;
      utterance.pitch = 1.02;

      const chosenVoice = resolveGoogleNeuralVoice(isHindiScript);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang;
      } else {
        utterance.lang = isHindiScript ? 'hi-IN' : 'en-IN';
      }

      setIsSpeaking(true);
      isSpeakingRef.current = true;
      if (isContinuousCallRef.current) setCallStatus('speaking');

      const handleEnd = () => {
        // Keep mic guarded for 450ms after speech ends to absorb speaker/room acoustic echo
        if (echoCooldownTimerRef.current) clearTimeout(echoCooldownTimerRef.current);
        echoCooldownTimerRef.current = setTimeout(() => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          currentUtteranceRef.current = null;
          onEnd?.();
        }, 450);
      };

      utterance.onend = handleEnd;
      utterance.onerror = (e) => {
        console.warn('SpeechSynthesis error:', e);
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        currentUtteranceRef.current = null;
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('SpeechSynthesis error:', e);
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      onEnd?.();
    }
  };

  // Speech Recognition with Turn-Taking Silence Detection & Non-glitching Re-arm
  const startSpeechRecognition = (isContinuous = false) => {
    if (typeof window === 'undefined') return;

    // Human barge-in: If user clicks mic while Maya is speaking, interrupt Maya cleanly!
    if (isSpeakingRef.current) {
      stopSpeaking();
    }

    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      alert('Speech recognition is not supported in this browser. Please try Chrome or Safari.');
      return;
    }

    if (isStartingRef.current) return;
    isStartingRef.current = true;

    // Cleanly abort previous instance and unbind callbacks
    if (recognitionRef.current) {
      try {
        const oldRec = recognitionRef.current;
        oldRec.onstart = null;
        oldRec.onresult = null;
        oldRec.onerror = null;
        oldRec.onend = null;
        oldRec.abort();
      } catch (_) {}
      recognitionRef.current = null;
    }

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (rearmTimerRef.current) {
      clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }

    currentTranscriptRef.current = '';
    setSpeechTranscript('');

    // Small 60ms delay ensures hardware audio device is released before attaching fresh instance
    setTimeout(() => {
      try {
        const recognition = new SpeechRec();
        recognitionRef.current = recognition;

        recognition.lang = 'hi-IN'; // Multi-lingual (accepts Hindi, Hinglish, & English)
        recognition.continuous = true; // Keep session open to avoid instant on-off glitches
        recognition.interimResults = true;

        recognition.onstart = () => {
          isStartingRef.current = false;
          isListeningRef.current = true;
          setIsListening(true);
          if (isContinuous) setCallStatus('listening');
        };

        recognition.onresult = (event: SpeechResultEvent) => {
          // Discard any sound if bot is speaking (acoustic protection)
          if (isSpeakingRef.current) return;

          let fullTranscript = '';
          let hasFinal = false;

          for (let i = 0; i < event.results.length; i++) {
            const item = event.results[i];
            fullTranscript += item[0]?.transcript || '';
            if (item.isFinal) hasFinal = true;
          }

          const cleanTranscript = fullTranscript.trim();
          if (!cleanTranscript) return;

          currentTranscriptRef.current = cleanTranscript;
          setSpeechTranscript(cleanTranscript);

          if (!isContinuous) {
            setInput(cleanTranscript);
          }

          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }

          // Cut mic automatically after 1.2s-1.5s of user silence
          const pauseDuration = hasFinal ? 1100 : 1450;

          silenceTimerRef.current = setTimeout(() => {
            const queryToSend = currentTranscriptRef.current.trim();
            if (queryToSend && !isSpeakingRef.current) {
              currentTranscriptRef.current = '';
              setSpeechTranscript('');

              stopListening();
              sendMessage(queryToSend, isContinuous);
            }
          }, pauseDuration);
        };

        recognition.onerror = (event: SpeechErrorEvent) => {
          isStartingRef.current = false;
          // Ignore routine silence timeouts or aborts
          if (event.error === 'no-speech' || event.error === 'aborted') {
            return;
          }
          console.warn('Speech recognition event:', event.error);
          if (event.error === 'not-allowed') {
            stopListening();
            alert('Microphone permission was denied. Please allow microphone access in your browser settings.');
          }
        };

        recognition.onend = () => {
          isStartingRef.current = false;

          // If user had uncommitted speech, submit it
          if (currentTranscriptRef.current.trim() && !isSpeakingRef.current) {
            const queryToSend = currentTranscriptRef.current.trim();
            currentTranscriptRef.current = '';
            setSpeechTranscript('');
            stopListening();
            sendMessage(queryToSend, isContinuous);
          } else if (isContinuous && isContinuousCallRef.current && !isSpeakingRef.current) {
            // ISSUE 2 FIX: Keep voice call listener alive when quiet (using a FRESH instance)
            if (rearmTimerRef.current) clearTimeout(rearmTimerRef.current);
            rearmTimerRef.current = setTimeout(() => {
              if (isContinuousCallRef.current && !isSpeakingRef.current && !isListeningRef.current) {
                startSpeechRecognition(true);
              }
            }, 300);
          } else if (!isContinuous && isListeningRef.current && !isSpeakingRef.current) {
            // ISSUE 2 FIX: In chat mode, if browser closed audio stream due to brief pause, re-arm smoothly with fresh instance
            if (rearmTimerRef.current) clearTimeout(rearmTimerRef.current);
            rearmTimerRef.current = setTimeout(() => {
              if (isListeningRef.current && !isSpeakingRef.current) {
                startSpeechRecognition(false);
              }
            }, 250);
          } else {
            setIsListening(false);
            isListeningRef.current = false;
          }
        };

        recognition.start();
      } catch (e) {
        console.error('Failed to start speech recognition:', e);
        isStartingRef.current = false;
        setIsListening(false);
        isListeningRef.current = false;
      }
    }, 60);
  };

  // Toggle Live Voice Call Mode
  const toggleVoiceCall = () => {
    if (callActive) {
      isContinuousCallRef.current = false;
      setCallActive(false);
      setCallStatus('idle');
      stopSpeaking();
      stopListening();
    } else {
      isContinuousCallRef.current = true;
      setCallActive(true);
      stopSpeaking();
      stopListening();

      const greeting =
        "नमस्ते! केयरसिंक क्लिनिक में आपका स्वागत है। मैं डॉक्टर प्रिया शर्मा की रिसेप्शनिस्ट माया हूँ। आज मैं आपकी क्या सहायता कर सकती हूँ?";

      speakText(greeting, () => {
        if (isContinuousCallRef.current) {
          setTimeout(() => {
            if (isContinuousCallRef.current && !isSpeakingRef.current) {
              setCallStatus('listening');
              startSpeechRecognition(true);
            }
          }, 350);
        }
      });
    }
  };

  // Send message
  const sendMessage = async (textToSend: string, fromVoiceCall = false) => {
    if (!textToSend.trim() || loading) return;

    // ISSUE 1 FIX: Always kill mic and speech before processing
    stopListening();
    stopSpeaking();

    const userMsg: ChatMessage = {
      // eslint-disable-next-line react-hooks/purity -- runs from an event handler (click or speech callback), never during render; Date.now() is only used for message ids and timestamps
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    if (fromVoiceCall) setCallStatus('thinking');

    try {
      const res = await fetch('/api/webhooks/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: simulatedPhone,
          message: textToSend,
        }),
      });

      const data = await res.json();
      if (data.reply) {
        const botMsg: ChatMessage = {
          // eslint-disable-next-line react-hooks/purity -- runs from an event handler (click or speech callback), never during render; Date.now() is only used for message ids and timestamps
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, botMsg]);

        if (data.reply.includes('Confirmed') || data.reply.includes('meet.google.com') || data.reply.includes('बुक')) {
          onBookingSuccess?.();
        }

        // Voice is strictly used ONLY during Live Voice Call
        if (fromVoiceCall) {
          const spokenContent = data.spokenReply || prepareConversationalSpeech(data.reply);
          speakText(spokenContent, () => {
            if (isContinuousCallRef.current) {
              setTimeout(() => {
                if (isContinuousCallRef.current && !isSpeakingRef.current) {
                  setCallStatus('listening');
                  startSpeechRecognition(true);
                }
              }, 400);
            }
          });
        }
      }
    } catch (err) {
      console.error('Error talking to AI webhook:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-[#eae6df] rounded-3xl border border-slate-300 shadow-xl overflow-hidden flex flex-col h-[720px] sm:h-[750px] relative">
      {/* WhatsApp / Call Header */}
      <div className="bg-[#075e54] text-white px-5 py-3.5 flex items-center justify-between shadow-md z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-950 font-bold flex items-center justify-center text-sm shadow">
              CS
            </div>
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#075e54] ${
                isSpeaking
                  ? 'bg-purple-400 animate-ping'
                  : isListening
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-emerald-400'
              }`}
            />
          </div>
          <div>
            <h3 className="font-bold text-sm leading-tight flex items-center gap-2">
              <span>CareSync Maya (Dr. Priya Sharma Clinic)</span>
              {isSpeaking && (
                <span className="text-[10px] bg-purple-500/80 text-white px-2 py-0.5 rounded-full font-normal flex items-center gap-1">
                  <Volume2 className="w-2.5 h-2.5 animate-pulse" />
                  <span>Speaking...</span>
                </span>
              )}
            </h3>
            <span className="text-[11px] text-emerald-200 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
              {callActive ? 'Live Voice Call Connected' : 'Online • राजस्थानी (Marwari), हिंदी & English'}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">

          {/* Live Call Toggle Button */}
          <button
            type="button"
            onClick={toggleVoiceCall}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
              callActive
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                : 'bg-emerald-500 hover:bg-emerald-400 text-emerald-950'
            }`}
          >
            {callActive ? <PhoneOff className="w-4 h-4" /> : <PhoneCall className="w-4 h-4" />}
            <span>{callActive ? 'End Voice Call' : 'Start Live Voice Call'}</span>
          </button>

          {/* Reset Chat Button */}
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              stopListening();
              const randomPhone = `+9198765${Math.floor(10000 + Math.random() * 90000)}`;
              setSimulatedPhone(randomPhone);
              setMessages([
                {
                  id: Date.now().toString(),
                  sender: 'bot',
                  text: "नमस्ते! 🙏 केयरसिंक क्लिनिक में आपका स्वागत है। मैं माया हूँ, डॉक्टर प्रिया शर्मा की एआई बुकिंग रिसेप्शनिस्ट।\n\nक्या आप *ऑनलाइन वीडियो कंसल्टेशन* (Google Meet द्वारा) चाहते हैं या इंदिरानगर क्लिनिक में *इन-क्लिनिक विजिट*?",
                  timestamp: 'Just now',
                },
              ]);
            }}
            title="Reset conversation as new patient"
            className="p-2 bg-white/15 hover:bg-white/25 rounded-xl text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* VIEW 1: Live Voice Call Mode */}
      {callActive ? (
        <div className="flex-1 bg-gradient-to-b from-slate-900 via-slate-800 to-emerald-950 p-6 flex flex-col items-center justify-between text-white relative overflow-hidden">
          {/* Status Badge */}
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs shadow">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="font-medium">
              {callStatus === 'listening'
                ? 'Listening... Speak naturally (Auto-replies when you pause)'
                : callStatus === 'thinking'
                ? 'Maya is checking clinic slots & reasoning...'
                : callStatus === 'speaking'
                ? 'Maya is speaking...'
                : 'Live Call Connected'}
            </span>
          </div>

          {/* Central Pulsing Audio Orb */}
          <div className="flex flex-col items-center my-auto w-full">
            <div className="relative flex items-center justify-center">
              <div
                className={`absolute rounded-full transition-all duration-700 ${
                  callStatus === 'speaking'
                    ? 'w-52 h-52 bg-purple-500/30 animate-ping'
                    : callStatus === 'listening'
                    ? 'w-52 h-52 bg-emerald-500/30 animate-pulse'
                    : callStatus === 'thinking'
                    ? 'w-44 h-44 bg-amber-500/30 animate-spin'
                    : 'w-40 h-40 bg-slate-700/20'
                }`}
              />
              <div
                className={`absolute rounded-full transition-all duration-500 ${
                  callStatus === 'speaking'
                    ? 'w-36 h-36 bg-purple-500/40'
                    : callStatus === 'listening'
                    ? 'w-36 h-36 bg-emerald-500/40'
                    : callStatus === 'thinking'
                    ? 'w-36 h-36 bg-amber-500/40'
                    : 'w-32 h-32 bg-slate-700/40'
                }`}
              />
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-2xl border-4 border-white/20 z-10">
                <Bot className="w-10 h-10 text-white" />
              </div>
            </div>

            <h2 className="text-xl font-bold mt-5 tracking-wide">Dr. Priya Sharma Clinic</h2>
            <p className="text-xs text-emerald-300 font-mono mt-0.5">
              Maya AI Receptionist • {Math.floor(callDuration / 60)}:{(callDuration % 60).toString().padStart(2, '0')}
            </p>

            {/* Live Transcript / Dialogue Box */}
            <div className="mt-5 max-w-xl w-full bg-black/40 backdrop-blur-md rounded-2xl p-4 border border-white/10 text-center min-h-[76px] flex flex-col items-center justify-center">
              {speechTranscript ? (
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider block mb-0.5">
                    You are saying:
                  </span>
                  <p className="text-sm text-white leading-relaxed italic font-medium">
                    &quot;{speechTranscript}&quot;
                  </p>
                </div>
              ) : callStatus === 'thinking' ? (
                <div className="flex items-center gap-2 text-xs text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce"></span>
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.4s]"></span>
                  <span>Maya is checking available appointment slots...</span>
                </div>
              ) : messages[messages.length - 1]?.sender === 'bot' ? (
                <div>
                  <span className="text-[10px] uppercase font-bold text-purple-300 tracking-wider block mb-0.5">
                    Maya:
                  </span>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {cleanForSpeech(messages[messages.length - 1].text).slice(0, 180)}
                    {messages[messages.length - 1].text.length > 180 ? '...' : ''}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-300 italic">
                  Say &quot;I want to book an appointment tomorrow&quot; or &quot;मुझे डॉक्टर से मिलना है&quot;...
                </p>
              )}
            </div>
          </div>

          {/* Call Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (isListening) {
                  stopListening();
                } else {
                  startSpeechRecognition(true);
                }
              }}
              className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105 ${
                isListening ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
              }`}
              title={isListening ? 'Mute Mic' : 'Unmute Mic'}
            >
              {isListening ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={toggleVoiceCall}
              className="px-6 py-3 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-2 shadow-xl hover:scale-105 transition-all"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>

            <button
              type="button"
              onClick={() => setCallActive(false)}
              className="px-5 py-3 rounded-full bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold transition-colors"
            >
              Switch to Chat
            </button>
          </div>
        </div>
      ) : (
        /* VIEW 2: Standard WhatsApp / ChatGPT Style View */
        <div
          ref={chatScrollContainerRef}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 overscroll-contain"
        >
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="text-center">
              <span className="bg-[#ffeecd] text-[#54656f] text-[11px] px-3.5 py-1 rounded-md shadow-xs inline-block font-medium">
                🔒 CareSync Encrypted • Bilingual Hindi, Hinglish, & English
              </span>
            </div>

            {/* Quick starter chips (Default Hindi first, Rajasthani, English) */}
            {messages.length === 1 && (
              <div className="my-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => sendMessage('नमस्ते, मुझे कल डॉक्टर प्रिया से मिलना है।')}
                  className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 text-left transition-colors shadow-2xs flex items-center gap-2.5"
                >
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>&quot;नमस्ते, मुझे कल डॉक्टर से मिलना है&quot; (Hindi)</span>
                </button>

                <button
                  type="button"
                  onClick={() => sendMessage('कल दोपहर 12:20 का ऑनलाइन स्लॉट बुक करें')}
                  className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 text-left transition-colors shadow-2xs flex items-center gap-2.5"
                >
                  <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>&quot;कल दोपहर 12:20 का ऑनलाइन स्लॉट बुक करें&quot;</span>
                </button>

                <button
                  type="button"
                  onClick={() => sendMessage('खम्मा घणी सा, म्हाने काल्ह डॉक्टर सा’ब सूं मिलणो है।')}
                  className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 text-left transition-colors shadow-2xs flex items-center gap-2.5"
                >
                  <Video className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>&quot;खम्मा घणी सा, म्हाने काल्ह डॉक्टर सूं मिलणो है&quot; (राजस्थानी)</span>
                </button>

                <button
                  type="button"
                  onClick={() => sendMessage('I want an ONLINE video consultation tomorrow morning.')}
                  className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 text-left transition-colors shadow-2xs flex items-center gap-2.5"
                >
                  <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>&quot;I want an ONLINE video consultation tomorrow&quot; (English)</span>
                </button>
              </div>
            )}

            {messages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[92%] sm:max-w-[80%] rounded-2xl p-4 text-sm shadow-sm relative group ${
                      isUser
                        ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none'
                        : 'bg-white text-slate-900 rounded-tl-none'
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                    <div className="flex items-center justify-end mt-1.5 text-[11px] text-slate-400">
                      <span>{m.timestamp}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-white rounded-2xl rounded-tl-none p-3.5 shadow-sm flex items-center gap-2 text-xs text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce"></span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.4s]"></span>
                  <span className="ml-1 text-[11px]">Maya is thinking & checking slots...</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Bar in Chat Mode */}
      {!callActive && (
        <div className="bg-[#f0f2f5] p-3 sm:p-4 border-t border-slate-300">
          <div className="max-w-4xl mx-auto flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  sendMessage(input);
                }
              }}
              placeholder="हिंदी में पूछें (जैसे: 'कल डॉक्टर से मिलना है'), राजस्थानी, या English..."
              className="flex-1 bg-white border border-slate-200 rounded-full px-5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-inner"
            />

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                sendMessage(input);
              }}
              disabled={loading || !input.trim()}
              className="w-11 h-11 rounded-full bg-[#00a884] hover:bg-[#008f6f] disabled:bg-slate-300 text-white flex items-center justify-center transition-colors shadow shrink-0"
              title="Send Message"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}