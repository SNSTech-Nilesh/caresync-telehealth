import { GoogleGenAI, type Part } from '@google/genai';

export interface SummarizeMeetInput {
  transcript?: string;
  audioBuffer?: Buffer;
  mimeType?: string;
  patientName?: string;
  doctorName?: string;
  chiefComplaint?: string | null;
  appointmentType?: string;
}

export interface SummarizeMeetResult {
  summary: string;
  transcript?: string;
}

/**
 * Summarizes a Google Meet (or in-clinic) doctor-patient conversation
 * from either a pasted transcript/notes or an audio recording using Gemini.
 */
export async function summarizeMeetConversation({
  transcript,
  audioBuffer,
  mimeType = 'audio/webm',
  patientName = 'Patient',
  doctorName = 'Dr. Priya Sharma, MD',
  chiefComplaint,
  appointmentType = 'ONLINE',
}: SummarizeMeetInput): Promise<SummarizeMeetResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in .env');
  }

  const trimmedTranscript = transcript?.trim() || '';
  if (!trimmedTranscript && !audioBuffer) {
    throw new Error('Please provide a conversation transcript or an audio recording to summarize.');
  }

  const ai = new GoogleGenAI({ apiKey });

  const contextBlock = [
    `Doctor: ${doctorName}`,
    `Patient: ${patientName}`,
    `Consultation Type: ${appointmentType === 'ONLINE' ? 'Google Meet Video Consultation' : 'In-Clinic Visit'}`,
    chiefComplaint ? `Initial Reason / Chief Complaint: ${chiefComplaint}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const instruction = `You are a clinical medical scribe assisting ${doctorName}.
Summarize the doctor-patient consultation into a clear, accurate, patient-friendly clinical note that both the doctor and the patient can review.

Consultation Context:
${contextBlock}

Output Requirements:
- Use clean plain text with these exact section labels (do NOT use markdown # headings or ** asterisks):
Summary: (1-2 sentence overview of the consultation)
Symptoms & Discussion: (bullet points using •)
Assessment: (doctor's clinical assessment or impression mentioned in the conversation; if none stated, write "Clinical evaluation discussed during visit.")
Medications & Advice: (bullet points using • for any medicines, dosage, home care, or lifestyle advice mentioned)
Follow-Up: (next steps, tests, or follow-up timing if mentioned)

Rules:
- Only include facts, symptoms, diagnoses, and medications explicitly stated in the conversation. Never invent dosages or diagnoses.
- Keep language clear and easy for the patient to understand while remaining clinically accurate for the doctor.
- If the conversation is in Hindi or Hinglish, summarize clearly in English (keeping key Hindi terms in parentheses only if helpful).`;

  const parts: Part[] = [];

  if (audioBuffer) {
    const cleanMimeType = mimeType.split(';')[0].trim() || 'audio/webm';
    parts.push({
      inlineData: {
        data: audioBuffer.toString('base64'),
        mimeType: cleanMimeType,
      },
    });
    parts.push({
      text: `${instruction}

Listen to the attached consultation audio recording. First extract the key conversation accurately, then output ONLY the structured clinical note following the exact Output Requirements above.${
        trimmedTranscript ? `\n\nAdditional doctor/transcript context:\n${trimmedTranscript}` : ''
      }`,
    });
  } else {
    parts.push({
      text: `${instruction}

Consultation Transcript / Conversation Notes:
"""
${trimmedTranscript}
"""

Output ONLY the structured clinical note following the exact Output Requirements above.`,
    });
  }

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [{ role: 'user', parts }],
  });

  const candidate = response.candidates?.[0];
  const textPart = candidate?.content?.parts?.find((p) => p.text && !p.thought);
  const summary = (textPart?.text || response.text || '').trim();

  if (!summary) {
    throw new Error('AI returned an empty summary. Please try again with clearer conversation details.');
  }

  return {
    summary,
    transcript: trimmedTranscript || undefined,
  };
}
