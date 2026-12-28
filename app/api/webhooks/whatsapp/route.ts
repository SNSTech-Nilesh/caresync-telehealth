import { NextRequest, NextResponse } from 'next/server';
import { handleWhatsAppMessage } from '@/lib/ai/whatsapp-agent';
import { transcribeAudioBuffer } from '@/lib/ai/audio-transcribe';
import { prisma } from '@/lib/db/prisma';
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

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'caresync_webhook_token_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    console.log('[WhatsApp Webhook] Handshake verified successfully!');
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: 'Verification token mismatch' }, { status: 403 });
}

// 2. POST: Inbound Message Handler (Text & Voice Notes)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Parse Meta Cloud API payload structure
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messageObj = value?.messages?.[0];

    const isWebChat = body.channel === 'WEB_CHAT';
    let isGuestWebChat = false;
    let authenticatedPatientName: string | undefined;
    let fromNumber = messageObj?.from || body.from || body.phoneNumber || '';

    if (isWebChat) {
      if (body.isAuthenticated && body.authenticatedUserId && body.authenticatedPhone) {
        // Verify server-side that the user ID and phone actually match a real user in DB (prevents spoofing another customer)
        const verifiedUser = await prisma.user.findFirst({
          where: {
            id: String(body.authenticatedUserId),
            phoneNumber: String(body.authenticatedPhone),
          },
        });
        if (!verifiedUser) {
          return NextResponse.json({ error: 'Invalid session. Please log in again.' }, { status: 401 });
        }
        fromNumber = verifiedUser.phoneNumber;
        authenticatedPatientName = verifiedUser.name;
      } else {
        isGuestWebChat = true;
        // Force an isolated guest key so unauthenticated callers can never access any customer phone/record
        const safeGuestId = String(body.from || 'guest').replace(/[^a-zA-Z0-9_-]/g, '');
        fromNumber = `web_guest_${safeGuestId}`;
      }
    } else if (!fromNumber) {
      return NextResponse.json({ error: 'Missing sender identifier' }, { status: 400 });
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

    let authRequired = false;
    let spokenReply: string | undefined;

    // Process through Gemini AI Agent
    const replyText = await handleWhatsAppMessage({
      fromNumber,
      userMessage: messageText,
      isGuestWebChat,
      authenticatedPatientName,
      onAuthRequired: () => {
        authRequired = true;
      },
      onSpokenReply: (spoken) => {
        spokenReply = spoken;
      },
    });

    console.log(`[WhatsApp Outbound Reply] To: ${fromNumber}\n${replyText}\n`);

    // If live WhatsApp Cloud API is configured, send reply message via Graph API
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

    if (phoneNumberId && accessToken && !isWebChat) {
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
      authRequired,
      transcribedText: isVoice ? messageText : undefined,
      reply: replyText,
      spokenReply,
    });
  } catch (error) {
    console.error('[WhatsApp Webhook Error]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
