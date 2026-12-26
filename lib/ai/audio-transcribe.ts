import { GoogleGenAI } from '@google/genai';

export async function transcribeAudioBuffer(buffer: Buffer, mimeType = 'audio/ogg'): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in .env');
  }

  const ai = new GoogleGenAI({ apiKey });

  try {
    const base64Audio = buffer.toString('base64');

    // Clean mimeType e.g. "audio/ogg; codecs=opus" -> "audio/ogg" for Gemini API compatibility
    const cleanMimeType = mimeType.split(';')[0].trim() || 'audio/ogg';

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: base64Audio,
                mimeType: cleanMimeType,
              },
            },
            {
              text: 'Transcribe this voice message accurately in the language spoken (English, Hindi, Hinglish, etc.). Return ONLY the verbatim transcribed text, nothing else.',
            },
          ],
        },
      ],
    });

    const candidate = response.candidates?.[0];
    const textPart = candidate?.content?.parts?.find((p: any) => p.text && !p.thought);
    const transcript = (textPart?.text || response.text || '').trim();

    return transcript;
  } catch (error) {
    console.error('Audio transcription error in Gemini:', error);
    throw error;
  }
}
