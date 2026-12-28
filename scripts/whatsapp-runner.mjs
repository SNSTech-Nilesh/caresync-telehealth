import path from 'path';
import fs from 'fs';
import http from 'http';

// Silence noisy Baileys/libsignal session rotation logs in terminal
const origLog = console.log;
const origInfo = console.info;
const shouldSuppress = (args) => {
  const first = typeof args[0] === 'string' ? args[0] : '';
  return first.startsWith('Closing open session') || first.startsWith('Closing session:');
};
console.log = (...args) => {
  if (!shouldSuppress(args)) origLog(...args);
};
console.info = (...args) => {
  if (!shouldSuppress(args)) origInfo(...args);
};

/**
 * CareSync Telehealth - WhatsApp Real QR Code Bridge
 * Supports both Text and Real Voice Notes (audioMessage)
 * Powered by Gemini Multi-Modal Voice Transcription & Maya AI Receptionist
 */

console.log('\n========================================================');
console.log('   CareSync Telehealth - WhatsApp AI Receptionist (Maya)');
console.log('   Supports Text + Real Voice Messages 🎙️');
console.log('========================================================\n');
if (!process.env.WHATSAPP_BRIDGE_KEY) {
  console.log('Set WHATSAPP_BRIDGE_KEY in .env first. The website only accepts messages that carry it.');
  process.exit(1);
}
console.log('⏳ Starting up WhatsApp engine (loading crypto & keys)...');

const AUTH_DIR = path.resolve(process.cwd(), '.whatsapp_auth');
if (!fs.existsSync(AUTH_DIR)) {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
}

let activeSock = null;
const jidByPhone = new Map();

function startOutboundBridgeServer() {
  const port = Number(process.env.WHATSAPP_RUNNER_PORT || 3001);
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/send') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
      try {
        const { to, message } = JSON.parse(body || '{}');
        if (!to || !message) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing to or message' }));
          return;
        }
        if (!activeSock) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'WhatsApp socket not connected' }));
          return;
        }

        const digits = String(to).replace(/\D/g, '');
        const targetJid =
          jidByPhone.get(digits) ||
          jidByPhone.get(digits.slice(-10)) ||
          (String(to).includes('@') ? String(to) : `${digits}@s.whatsapp.net`);

        await activeSock.sendMessage(targetJid, { text: message });
        console.log(`📤 [Outbound Update Sent to ${targetJid}]`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, jid: targetJid }));
      } catch (err) {
        console.error('❌ [Outbound Send Error]:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`📡 Outbound WhatsApp Bridge listening on http://127.0.0.1:${port}/send`);
  });
  server.on('error', (err) => {
    console.warn('⚠️ Outbound Bridge port warning:', err.message);
  });
}

startOutboundBridgeServer();

async function main() {
  const [
    {
      default: makeWASocket,
      DisconnectReason,
      useMultiFileAuthState,
      fetchLatestBaileysVersion,
      downloadMediaMessage,
    },
    { default: qrcode },
    { default: pino },
  ] = await Promise.all([
    import('@whiskeysockets/baileys'),
    import('qrcode-terminal'),
    import('pino'),
  ]);

  console.log('✅ WhatsApp engine ready. Establishing connection...');

  // eslint-disable-next-line react-hooks/rules-of-hooks -- useMultiFileAuthState is the Baileys library API (not a React hook); this is a plain Node script
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

  let version = [2, 3000, 1043857760];
  try {
    const vPromise = fetchLatestBaileysVersion();
    const vResult = await Promise.race([
      vPromise,
      new Promise((_, r) => setTimeout(() => r(new Error('version timeout')), 3000)),
    ]);
    if (vResult && vResult.version) version = vResult.version;
  } catch {
    // fallback
  }

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
  });
  activeSock = sock;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\n========================================================');
      console.log('📱 SCAN THIS QR CODE WITH YOUR PHONE:');
      console.log('   WhatsApp -> Settings / 3-Dots -> Linked Devices -> Link a Device');
      console.log('========================================================\n');
      qrcode.generate(qr, { small: true });
      console.log('\nWaiting for you to scan...');
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
      console.log(`\nConnection closed (${statusCode || 'unknown'}).`);

      if (isLoggedOut) {
        console.log('🔄 Session expired or logged out from phone. Cleaning old auth and generating a fresh QR code...');
        try {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch {}
        setTimeout(() => main(), 1500);
      } else {
        console.log('Reconnecting in 2 seconds...');
        setTimeout(() => main(), 2000);
      }
    } else if (connection === 'open') {
      console.log('\n🎉 SUCCESS! WhatsApp Connected successfully!');
      console.log('Maya AI Receptionist is LIVE and ready for Text & Voice bookings!');
      console.log('Send a message or record a voice note from any phone to test.\n');
    }
  });

  const activeChatNumbers = new Set();

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (msg.key.fromMe) continue;

      const remoteJid = msg.key.remoteJid;
      if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') {
        continue;
      }

      let resolvedJid = msg.key.senderPn || msg.key.participantPn || remoteJid;
      if (resolvedJid.endsWith('@lid')) {
        try {
          const pn = await sock.signalRepository?.lidMapping?.getPNForLID(resolvedJid);
          if (pn) resolvedJid = pn;
        } catch {}
      }
      const senderNumber = resolvedJid.split('@')[0].split(':')[0].replace(/\D/g, '');
      const isAudio = Boolean(msg.message?.audioMessage);
      const audioMime = msg.message?.audioMessage?.mimetype || 'audio/ogg';

      let text =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        '';

      let audioBase64 = null;

      // Handle Voice Notes
      if (isAudio) {
        try {
          console.log(`\n🎙️ [Voice Note Received from +${senderNumber}] Downloading audio...`);
          const buffer = await downloadMediaMessage(
            msg,
            'buffer',
            {},
            {
              logger: pino({ level: 'silent' }),
              reuploadRequest: sock.updateMediaMessage,
            }
          );
          audioBase64 = buffer.toString('base64');
        } catch (downloadErr) {
          console.error('❌ Failed to download WhatsApp audio message:', downloadErr.message);
          continue;
        }
      }

      if (!text.trim() && !audioBase64) continue;

      const lower = text.toLowerCase().trim();

      // Clinic keyword filter for personal phone safety on text
      const isClinicKeyword =
        isAudio || // Always process incoming voice notes as potential bookings
        lower.includes('hi') ||
        lower.includes('hello') ||
        lower.includes('hey') ||
        lower.includes('book') ||
        lower.includes('doctor') ||
        lower.includes('appointment') ||
        lower.includes('maya') ||
        lower.includes('caresync') ||
        lower.includes('dr.') ||
        lower.includes('consult');

      const isKnownPatient = activeChatNumbers.has(senderNumber);

      if (!isClinicKeyword && !isKnownPatient) {
        continue;
      }

      activeChatNumbers.add(senderNumber);
      jidByPhone.set(senderNumber, remoteJid);
      jidByPhone.set(senderNumber.slice(-10), remoteJid);

      if (isAudio) {
        console.log(`🎙️ [Processing Voice Note from +${senderNumber}]`);
      } else {
        console.log(`\n📩 [Incoming Message from +${senderNumber}]: "${text}"`);
      }

      try {
        const payload = {
          from: `+${senderNumber}`,
        };

        if (audioBase64) {
          payload.audioBase64 = audioBase64;
          payload.mimeType = audioMime;
        } else {
          payload.message = text;
        }

        const res = await fetch('http://localhost:3000/api/webhooks/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-bridge-key': process.env.WHATSAPP_BRIDGE_KEY || '' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        }

        const data = await res.json();
        const reply = data.reply;

        if (reply) {
          let messageToSend = reply;
          if (data.isVoice && data.transcribedText) {
            console.log(`📝 [Voice Transcribed]: "${data.transcribedText}"`);
            messageToSend = `🎙️ _"Heard: ${data.transcribedText}"_\n\n${reply}`;
          }

          console.log(`🤖 [Maya's Reply to +${senderNumber}]:\n${messageToSend}\n`);
          await sock.sendMessage(remoteJid, { text: messageToSend });
        }
      } catch (err) {
        console.error(`❌ [Error processing message]:`, err.message);
      }
    }
  });
}

main().catch((err) => {
  console.error('Bot launch error:', err);
});
