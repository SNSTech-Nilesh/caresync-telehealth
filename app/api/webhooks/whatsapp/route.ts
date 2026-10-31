import { NextRequest, NextResponse } from 'next/server';
import { handleWhatsAppMessage } from '@/lib/ai/whatsapp-agent';

/**
 * WhatsApp Webhook (Meta Cloud API / Gupshup / Twilio)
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

// 2. POST: Inbound Message Handler
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Parse Meta Cloud API payload structure
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messageObj = value?.messages?.[0];

    // Also support direct JSON for easy testing via Postman / Simulator UI
    const fromNumber = messageObj?.from || body.from || body.phoneNumber || '+919876543210';
    const messageText = messageObj?.text?.body || body.message || body.text || '';

    if (!messageText) {
      return NextResponse.json({ status: 'ignored_empty_message' }, { status: 200 });
    }

    console.log(`\n[WhatsApp Inbound] From: ${fromNumber} | Message: "${messageText}"`);

    // Process through Gemini AI Agent
    const replyText = await handleWhatsAppMessage({
      fromNumber,
      userMessage: messageText,
    });

    console.log(`[WhatsApp Outbound Reply] To: ${fromNumber}\n${replyText}\n`);

    // If live WhatsApp Cloud API is configured, send reply message via Graph API
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

    if (phoneNumberId && accessToken) {
      await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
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
      reply: replyText,
    });
  } catch (error) {
    console.error('[WhatsApp Webhook Error]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
