import { GoogleGenAI, Type } from '@google/genai';
import { getDoctorAvailableSlots, bookAppointment } from '@/lib/services/booking-service';
import { prisma } from '@/lib/db/prisma';

// Tool Declarations for Gemini
const checkSlotsDeclaration = {
  name: 'check_available_slots',
  description: 'Check available appointment slots for a specific date and visit type (ONLINE vs OFFLINE)',
  parameters: {
    type: Type.OBJECT,
    properties: {
      date: {
        type: Type.STRING,
        description: 'Target appointment date in YYYY-MM-DD format (e.g. 2026-11-01)',
      },
      appointment_type: {
        type: Type.STRING,
        enum: ['ONLINE', 'OFFLINE'],
        description: 'ONLINE for Google Meet video call, or OFFLINE for in-clinic visit',
      },
    },
    required: ['date'],
  },
};

const bookAppointmentDeclaration = {
  name: 'book_appointment',
  description: 'Confirm and finalize the appointment booking in the clinic database',
  parameters: {
    type: Type.OBJECT,
    properties: {
      patient_name: {
        type: Type.STRING,
        description: 'Full name of the patient',
      },
      date_time_iso: {
        type: Type.STRING,
        description: 'The selected slot ISO datetime string',
      },
      appointment_type: {
        type: Type.STRING,
        enum: ['ONLINE', 'OFFLINE'],
        description: 'ONLINE or OFFLINE',
      },
      symptoms: {
        type: Type.STRING,
        description: 'Patient chief complaint or reason for visit',
      },
    },
    required: ['patient_name', 'date_time_iso', 'appointment_type'],
  },
};

const SYSTEM_INSTRUCTION = `
You are Maya, the friendly, efficient AI medical receptionist for "CareSync Health & Telehealth Clinic".
You assist patients chatting on WhatsApp to book consultations with Dr. Priya Sharma, MD (Cardiology & General Medicine).

CLINIC DETAILS:
- Doctor: Dr. Priya Sharma, MD
- Consultation Fee: ₹500
- Consultation Options:
  1. ONLINE Video Consultation (Google Meet link automatically provided)
  2. IN-CLINIC Visit (Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru)
- Consultation duration: 20 minutes

BOOKING WORKFLOW:
1. Greet the patient warmly. Ask how you can help.
2. Inquire whether they prefer an ONLINE video consultation or an IN-CLINIC visit.
3. Inquire about their chief complaint / symptoms and their preferred date (e.g. today, tomorrow, or a specific date).
4. Call 'check_available_slots' to see available time slots on that date.
5. Present the open slots clearly to the patient (in their local AM/PM time).
6. Once the patient selects a slot and gives their name, call 'book_appointment'.
7. After booking, confirm all details: Date, Time, Type, and reassure them that an SMS confirmation with the Google Meet link or Clinic address has been sent.

CRITICAL MEDICAL SAFETY:
- If the patient mentions severe red-flag emergency symptoms (such as severe crushing chest pain, difficulty breathing, sudden face drooping or limb weakness, coughing blood), IMMEDIATELY inform them:
"⚠️ This sounds like a medical emergency. Please call emergency services (112 / 108 in India) or visit the nearest hospital emergency department immediately."
Do NOT attempt to book a standard consultation for emergencies.
`;

export async function handleWhatsAppMessage({
  fromNumber,
  userMessage,
}: {
  fromNumber: string;
  userMessage: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;

  // Retrieve or create chat session in DB
  let session = await prisma.whatsAppSession.findUnique({
    where: { fromNumber },
  });

  if (!session) {
    session = await prisma.whatsAppSession.create({
      data: {
        fromNumber,
        step: 'INIT',
        tempData: JSON.stringify({ messages: [] }),
      },
    });
  }

  const sessionData = session.tempData ? JSON.parse(session.tempData) : { messages: [] };
  const history = sessionData.messages || [];

  // Add incoming user message to history
  history.push({ role: 'user', content: userMessage });

  // Fallback simulator if GEMINI_API_KEY is not yet populated
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY') {
    return handleSimulatedAgent(userMessage, fromNumber, history, session);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    // Format contents for Gemini
    const contents = history.map((h: { role: string; content: string }) => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: h.content }],
    }));

    // Wrap with timeout (3.5s) to guarantee instantaneous patient responsiveness
    const callWithTimeout = <T>(promise: Promise<T>, ms = 3500): Promise<T> =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`AI response timed out after ${ms}ms`)), ms)
        ),
      ]);

    // Call Gemini with tools
    const response = await callWithTimeout(
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [
            {
              functionDeclarations: [checkSlotsDeclaration, bookAppointmentDeclaration],
            },
          ],
        },
      })
    );

    const candidate = response.candidates?.[0];
    const functionCalls = candidate?.content?.parts?.filter((p) => p.functionCall);

    if (functionCalls && functionCalls.length > 0) {
      for (const part of functionCalls) {
        const call = part.functionCall;
        if (!call) continue;

        if (call.name === 'check_available_slots') {
          const args = call.args as { date: string; appointment_type?: 'ONLINE' | 'OFFLINE' };
          const slots = await getDoctorAvailableSlots({
            date: args.date,
            appointmentType: args.appointment_type || 'ONLINE',
          });

          const availableSlots = slots.filter((s) => s.available).map((s) => s.time);
          const toolResult = {
            date: args.date,
            available_slots: availableSlots.slice(0, 8), // Show next 8 slots
            total_available: availableSlots.length,
          };

          // Feed tool response back to Gemini
          const followUp = await callWithTimeout(
            ai.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: [
                ...contents,
                {
                  role: 'model',
                  parts: [{ functionCall: call }],
                },
                {
                  role: 'user',
                  parts: [
                    {
                      functionResponse: {
                        name: 'check_available_slots',
                        response: toolResult,
                      },
                    },
                  ],
                },
              ],
              config: { systemInstruction: SYSTEM_INSTRUCTION },
            })
          );

          const replyText = followUp.text || 'I checked the slots for you.';
          history.push({ role: 'model', content: replyText });
          await saveSession(fromNumber, history);
          return replyText;
        }

        if (call.name === 'book_appointment') {
          const args = call.args as {
            patient_name: string;
            date_time_iso: string;
            appointment_type: 'ONLINE' | 'OFFLINE';
            symptoms?: string;
          };

          const booking = await bookAppointment({
            patientPhone: fromNumber,
            patientName: args.patient_name,
            scheduledAt: args.date_time_iso,
            appointmentType: args.appointment_type,
            chiefComplaint: args.symptoms,
            source: 'WHATSAPP',
          });

          const toolResult = {
            success: true,
            booking_id: booking.id,
            scheduled_at: booking.scheduledAt,
            meet_link: booking.meetLink,
            doctor_name: booking.doctor.fullName,
          };

          const followUp = await callWithTimeout(
            ai.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: [
                ...contents,
                {
                  role: 'model',
                  parts: [{ functionCall: call }],
                },
                {
                  role: 'user',
                  parts: [
                    {
                      functionResponse: {
                        name: 'book_appointment',
                        response: toolResult,
                      },
                    },
                  ],
                },
              ],
              config: { systemInstruction: SYSTEM_INSTRUCTION },
            })
          );

          const replyText = followUp.text || 'Your appointment has been confirmed!';
          history.push({ role: 'model', content: replyText });
          await saveSession(fromNumber, history);
          return replyText;
        }
      }
    }

    const reply = response.text || 'How can I assist you with your appointment today?';
    history.push({ role: 'model', content: reply });
    await saveSession(fromNumber, history);
    return reply;
  } catch (err) {
    console.error('[Gemini Agent Error / Fallback Activated]:', err);
    return handleSimulatedAgent(userMessage, fromNumber, history, session);
  }
}

async function saveSession(fromNumber: string, history: unknown[]) {
  // Keep only the last 12 messages for memory efficiency
  const trimmed = history.slice(-12);
  await prisma.whatsAppSession.update({
    where: { fromNumber },
    data: {
      tempData: JSON.stringify({ messages: trimmed }),
      lastActiveAt: new Date(),
    },
  });
}

/**
 * Intelligent fallback simulator for instant testing before user configures their Gemini API key
 */
async function handleSimulatedAgent(
  userMsg: string,
  fromNumber: string,
  history: unknown[],
  session: { step: string }
): Promise<string> {
  const lower = userMsg.toLowerCase();

  if (lower.includes('chest pain') || lower.includes('emergency') || lower.includes('bleeding')) {
    return '⚠️ This sounds like an emergency! Please dial 112 / 108 immediately or visit the nearest hospital emergency room.';
  }

  if (lower.includes('hi') || lower.includes('hello') || session.step === 'INIT') {
    return `Hello! 👋 Welcome to CareSync Clinic. I am Maya, Dr. Priya Sharma's AI booking assistant.\n\nWould you like an *ONLINE Video Consultation* (via Google Meet) or an *IN-CLINIC Visit* in Indiranagar?`;
  }

  if (lower.includes('online') || lower.includes('video')) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];

    const slots = await getDoctorAvailableSlots({ date: dateStr, appointmentType: 'ONLINE' });
    const available = slots.filter((s) => s.available).slice(0, 4).map((s) => s.time);

    return `Great! For ONLINE consultation tomorrow (${dateStr}), available slots are:\n\n• ${available.join('\n• ')}\n\nWhat is your full name and which slot would you prefer?`;
  }

  if (lower.includes('am') || lower.includes('pm')) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(11, 0, 0, 0);

    const booking = await bookAppointment({
      patientPhone: fromNumber,
      patientName: 'WhatsApp Patient',
      scheduledAt: tomorrow,
      appointmentType: 'ONLINE',
      chiefComplaint: userMsg,
      source: 'WHATSAPP',
    });

    return `🎉 *Appointment Confirmed!*\n\nDoctor: ${booking.doctor.fullName}\nDate & Time: ${tomorrow.toLocaleString('en-IN')}\nType: Online Video Visit\nJoin Google Meet: ${booking.meetLink}\n\nAn SMS confirmation has also been sent to your phone. See you soon!`;
  }

  return `I can help you book with Dr. Priya Sharma. Would you like an ONLINE video visit or an IN-CLINIC appointment?`;
}
