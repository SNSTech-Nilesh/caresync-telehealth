'use client';

import React, { useState } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  ShieldAlert,
  Calendar,
  ExternalLink,
  RefreshCw,
  PhoneCall,
  Clock,
} from 'lucide-react';
import Link from 'next/link';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
}

export default function WhatsAppSimulatorPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'bot',
      text: "Hello! 👋 Welcome to CareSync Clinic. I am Maya, Dr. Priya Sharma's AI booking receptionist.\n\nWould you like an *ONLINE Video Consultation* (via Google Meet) or an *IN-CLINIC Visit* in Indiranagar?",
      timestamp: 'Just now',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [simulatedPhone, setSimulatedPhone] = useState('+919876500001');

  const sendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      // Direct call to our WhatsApp Webhook route!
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
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, botMsg]);
      }
    } catch (err) {
      console.error('Error talking to AI webhook:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    sendMessage(prompt);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Top Description */}
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Interactive WhatsApp Agent Sandbox</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            WhatsApp AI Booking Simulator
          </h1>
          <p className="text-sm text-slate-500">
            Test the conversational AI assistant that handles real WhatsApp patient inquiries, slot checks,
            and bookings.
          </p>
        </div>

        <Link
          href="/doctor/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors shadow-sm"
        >
          <span>View Doctor Dashboard</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: WhatsApp Phone Frame */}
        <div className="lg:col-span-2 bg-[#eae6df] rounded-3xl border-4 border-slate-800 shadow-2xl overflow-hidden flex flex-col h-[650px] relative">
          {/* WhatsApp Header */}
          <div className="bg-[#075e54] text-white px-5 py-3.5 flex items-center justify-between shadow-md z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-900 font-bold flex items-center justify-center text-sm shadow">
                CS
              </div>
              <div>
                <h3 className="font-bold text-sm leading-tight">CareSync Medical AI</h3>
                <span className="text-[11px] text-emerald-200 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
                  Online • AI Receptionist
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] text-emerald-200 bg-white/10 px-2 py-0.5 rounded-full font-mono">
                {simulatedPhone}
              </span>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {/* Encryption notice */}
            <div className="text-center">
              <span className="bg-[#ffeecd] text-[#54656f] text-[10px] px-3 py-1 rounded-md shadow-xs inline-block max-w-xs">
                🔒 Messages are end-to-end encrypted with CareSync Health.
              </span>
            </div>

            {messages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div
                  key={m.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 text-sm shadow-sm relative ${
                      isUser
                        ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none'
                        : 'bg-white text-slate-900 rounded-tl-none'
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                    <span className="text-[10px] text-slate-400 block text-right mt-1">
                      {m.timestamp}
                    </span>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-white rounded-2xl rounded-tl-none p-3 shadow-sm flex items-center gap-2 text-xs text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce"></span>
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:0.4s]"></span>
                  <span className="ml-1 text-[11px]">Maya is typing...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="bg-[#f0f2f5] p-3 border-t border-slate-300 flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
              placeholder="Type your WhatsApp message..."
              className="flex-1 bg-white border border-slate-200 rounded-full px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-inner"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={loading || !input.trim()}
              className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#008f6f] disabled:bg-slate-300 text-white flex items-center justify-center transition-colors shadow"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </div>
        </div>

        {/* Right: Quick Test Scenarios */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <h2 className="font-bold text-slate-900 text-base mb-1">
              One-Click Quick Scenarios
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Click any sample prompt below to simulate real patient messages:
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleQuickPrompt('Hi, I would like to book an appointment with Dr. Sharma.')}
                className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-sky-50 hover:border-sky-200 border border-slate-200 text-xs text-slate-700 transition-colors font-medium flex items-center justify-between"
              >
                <span>&quot;Hi, I would like to book an appointment...&quot;</span>
                <span className="text-[10px] text-sky-600 font-bold uppercase">Greeting</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickPrompt(
                    'I need an ONLINE video consultation tomorrow morning for high blood pressure checkup.'
                  )
                }
                className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-sky-50 hover:border-sky-200 border border-slate-200 text-xs text-slate-700 transition-colors font-medium flex items-center justify-between"
              >
                <span>&quot;I need an online video visit tomorrow...&quot;</span>
                <span className="text-[10px] text-sky-600 font-bold uppercase">Slot Check</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPrompt('Book me for 10:00 AM please. My name is Vikram Rao.')}
                className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 border border-slate-200 text-xs text-slate-700 transition-colors font-medium flex items-center justify-between"
              >
                <span>&quot;Book me for 10:00 AM, name is Vikram Rao&quot;</span>
                <span className="text-[10px] text-emerald-600 font-bold uppercase">Booking</span>
              </button>

              {/* Safety Triage Test */}
              <button
                type="button"
                onClick={() =>
                  handleQuickPrompt(
                    'I have severe crushing chest pain radiating to my left arm for the past 20 minutes.'
                  )
                }
                className="w-full text-left p-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs text-red-800 transition-colors font-medium flex items-center justify-between"
              >
                <span>&quot;⚠️ Severe crushing chest pain...&quot;</span>
                <span className="text-[10px] text-red-600 font-bold uppercase">Emergency</span>
              </button>
            </div>
          </div>

          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 text-xs text-slate-600 space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">How This Works:</h3>
            <p>
              1. Messages hit <code className="bg-slate-200 px-1 py-0.5 rounded font-mono">/api/webhooks/whatsapp</code>.
            </p>
            <p>
              2. <strong>Gemini 2.5 Flash</strong> extracts patient intent and triggers function calls:
              <code className="block bg-slate-200 px-1 py-0.5 rounded font-mono mt-1">check_available_slots()</code>
              <code className="block bg-slate-200 px-1 py-0.5 rounded font-mono mt-1">book_appointment()</code>
            </p>
            <p>
              3. On booking, the appointment is written to the database, a <strong>Google Meet link</strong> is generated, and India SMS alerts are dispatched!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
