import { NextRequest, NextResponse } from 'next/server';
import { handleWhatsAppMessage } from '@/lib/ai/whatsapp-agent';
import { transcribeAudioBuffer } from '@/lib/ai/audio-transcribe';
import { getSessionUser } from '@/lib/auth/session';
import { hmac, sameSecret } from '@/lib/payments/razorpay';
import { errorMessage } from '@/lib/utils/errors';

/**
 * WhatsApp Webhook (Supports Text & Voice Messages)
 */

// 1. GET: Webhook Verification handshake
export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && sameSecret(token, expectedToken)) {
    console.log('[WhatsApp Webhook] Handshake verified successfully!');
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: 'Verification token mismatch' }, { status: 403 });
}

/** Messages book visits, so only WhatsApp itself, our own bridge script or signed-in staff may send them. */
async function allowed(req: NextRequest, raw: string) {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (appSecret && sameSecret(req.headers.get('x-hub-signature-256'), `sha256=${hmac(raw, appSecret)}`)) return true;
  if (sameSecret(req.headers.get('x-bridge-key'), process.env.WHATSAPP_BRIDGE_KEY?.trim())) return true;
  const user = await getSessionUser(req);
  return user?.role === 'DOCTOR' || user?.role === 'RECEPTIONIST';
}

// 2. POST: Inbound Message Handler (Text & Voice Notes)
export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    if (!(await allowed(req, raw))) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
    const body = JSON.parse(raw);

    // Parse Meta Cloud API payload structure
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messageObj = value?.messages?.[0];

    const fromNumber: string = messageObj?.from || body.from || '';
    if (!fromNumber) {
      return NextResponse.json({ status: 'ignored_no_sender' }, { status: 200 }); // delivery receipts and the like
    }

    let messageText = messageObj?.text?.body || body.message || body.text || '';
    let isVoice = false;

    // Handle voice message audio if forwarded
    if (body.audioBase64) {
      try {
        isVoice = true;
        console.log(`\n🎙️ [WhatsApp Voice Message Received] Transcribing...`);
        const audioBuffer = Buffer.from(body.audioBase64, 'base64');
        const transcript = await transcribeAudioBuffer(audioBuffer, body.mimeType || 'audio/ogg');
        console.log(`🎙️ [WhatsApp Voice Transcription]: "${transcript}"`);
        if (transcript) {
          messageText = transcript;
        }
      } catch (err: unknown) {
        console.error('[Voice Transcription Failed]:', errorMessage(err));
      }
    }

    if (!messageText) {
      return NextResponse.json({ status: 'ignored_empty_message' }, { status: 200 });
    }

    console.log(`\n[WhatsApp Inbound] From: ${fromNumber} | Message: "${messageText}"`);

    let spokenReply: string | undefined;

    // Process through Gemini AI Agent
    const replyText = await handleWhatsAppMessage({
      fromNumber,
      userMessage: messageText,
      onSpokenReply: (spoken) => {
        spokenReply = spoken;
      },
    });

    console.log(`[WhatsApp Outbound Reply] To: ${fromNumber}\n${replyText}\n`);

    // If live WhatsApp Cloud API is configured, send reply message via Graph API
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

    if (phoneNumberId && accessToken && messageObj) {
      await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: fromNumber,
          text: { body: replyText },
        }),
      });
    }

    return NextResponse.json({
      success: true,
      from: fromNumber,
      isVoice,
      transcribedText: isVoice ? messageText : undefined,
      reply: replyText,
      spokenReply,
    });
  } catch (error) {
    console.error('[WhatsApp Webhook Error]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
