import 'dotenv/config';

async function setupVapiAssistant() {
  const apiKey = process.env.VAPI_API_KEY;
  if (!apiKey) {
    console.log('No VAPI_API_KEY configured in .env');
    return;
  }

  console.log('Configuring CareSync Vapi Assistant...');
}

setupVapiAssistant().catch(console.error);

