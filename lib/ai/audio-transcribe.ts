import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI();

export async function transcribeAudioBuffer(buffer: Buffer, mimeType = 'audio/webm'): Promise<string> {
  try {
    const base64Audio = buffer.toString('base64');
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: base64Audio,
                mimeType,
              },
            },
            {
              text: 'Transcribe this clinical audio accurately in the original language (Hindi, English, or Rajasthani). Provide only the verbatim transcription.',
            },
          ],
        },
      ],
    });

    return response.text || '';
  } catch (error) {
    console.error('Audio transcription error:', error);
    throw error;
  }
}

