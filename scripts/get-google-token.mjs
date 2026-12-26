import http from 'http';
import { OAuth2Client } from 'google-auth-library';
import readline from 'readline';
import fs from 'fs';
import path from 'path';

/**
 * 1-Minute Helper Script to get GOOGLE_REFRESH_TOKEN
 * Usage: node scripts/get-google-token.mjs
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (q) => new Promise((resolve) => rl.question(q, resolve));

async function main() {
  console.log('\n======================================================');
  console.log('   CareSync Google Calendar OAuth Token Generator');
  console.log('======================================================\n');

  // Read .env if values already exist
  const envPath = path.resolve(process.cwd(), '.env');
  let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  const getEnvVal = (key) => {
    const match = envContent.match(new RegExp(`^${key}="?([^"\\r\\n]+)"?`, 'm'));
    return match ? match[1] : '';
  };

  let clientId = getEnvVal('GOOGLE_CLIENT_ID');
  let clientSecret = getEnvVal('GOOGLE_CLIENT_SECRET');

  if (!clientId) {
    clientId = await ask('Enter your GOOGLE_CLIENT_ID: ');
  } else {
    console.log(`Found GOOGLE_CLIENT_ID in .env: ${clientId.slice(0, 15)}...`);
  }

  if (!clientSecret) {
    clientSecret = await ask('Enter your GOOGLE_CLIENT_SECRET: ');
  } else {
    console.log(`Found GOOGLE_CLIENT_SECRET in .env: ${clientSecret.slice(0, 5)}...`);
  }

  clientId = clientId.trim();
  clientSecret = clientSecret.trim();

  if (!clientId || !clientSecret) {
    console.error('Error: Both Client ID and Client Secret are required.');
    process.exit(1);
  }

  const PORT = 8085;
  const redirectUri = `http://localhost:${PORT}/oauth2callback`;

  const oauth2Client = new OAuth2Client(clientId, clientSecret, redirectUri);

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/calendar.events',
    ],
  });

  console.log('\n1. Open this URL in your browser to sign in:');
  console.log('------------------------------------------------------');
  console.log(authUrl);
  console.log('------------------------------------------------------\n');
  console.log(`Waiting for authorization on ${redirectUri} ...\n`);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://localhost:${PORT}`);
      if (url.pathname === '/oauth2callback') {
        const code = url.searchParams.get('code');
        if (!code) {
          res.end('Authorization failed. No code found.');
          return;
        }

        const { tokens } = await oauth2Client.getToken(code);
        const refreshToken = tokens.refresh_token;

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <div style="font-family: sans-serif; text-align: center; padding: 40px;">
            <h2 style="color: #16a34a;">Success! Google Meet Authorized</h2>
            <p>You can close this tab and return to your terminal.</p>
          </div>
        `);

        console.log('\n======================================================');
        console.log('   SUCCESS! Your GOOGLE_REFRESH_TOKEN is:');
        console.log('======================================================\n');
        console.log(refreshToken || tokens.access_token);
        console.log('\n------------------------------------------------------');

        if (refreshToken) {
          // Update .env automatically
          if (envContent.includes('GOOGLE_REFRESH_TOKEN=')) {
            envContent = envContent.replace(
              /GOOGLE_REFRESH_TOKEN="?[^"\r\n]*"?/,
              `GOOGLE_REFRESH_TOKEN="${refreshToken}"`
            );
          } else {
            envContent += `\nGOOGLE_REFRESH_TOKEN="${refreshToken}"\n`;
          }

          if (envContent.includes('GOOGLE_CLIENT_ID=""')) {
            envContent = envContent.replace(
              /GOOGLE_CLIENT_ID="?[^"\r\n]*"?/,
              `GOOGLE_CLIENT_ID="${clientId}"`
            );
          }

          if (envContent.includes('GOOGLE_CLIENT_SECRET=""')) {
            envContent = envContent.replace(
              /GOOGLE_CLIENT_SECRET="?[^"\r\n]*"?/,
              `GOOGLE_CLIENT_SECRET="${clientSecret}"`
            );
          }

          fs.writeFileSync(envPath, envContent, 'utf8');
          console.log('✅ Automatically updated your .env file with GOOGLE_REFRESH_TOKEN!');
        }

        server.close();
        rl.close();
        process.exit(0);
      }
    } catch (err) {
      console.error('Error during token exchange:', err);
      res.end('Error retrieving token: ' + err.message);
      server.close();
      rl.close();
      process.exit(1);
    }
  });

  server.listen(PORT);
}

main().catch(console.error);

