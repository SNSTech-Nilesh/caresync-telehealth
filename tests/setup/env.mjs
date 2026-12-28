// Every setting the test copy of the site runs with. Blank values stop your own .env files from filling them in,
// so tests can never reach the live database, send an SMS or touch a real payment.
export const PORT = Number(process.env.TEST_PORT || 3100);
export const DB_PORT = Number(process.env.TEST_DB_PORT || 55433);
export const PAY_PORT = Number(process.env.TEST_PAY_PORT || 3201);
export const BASE = `http://localhost:${PORT}`;
export const PAY = `http://127.0.0.1:${PAY_PORT}`;
export const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/caresync_test`;
export const SESSION_SECRET = 'only-for-tests-only-for-tests-only-for-tests';
export const PROJECT = 'caresync-test';

const blank = [
  'FAST2SMS_API_KEY', 'GUPSHUP_API_KEY', 'GEMINI_API_KEY', 'FIREBASE_SERVICE_ACCOUNT_KEY',
  'GOOGLE_CALENDAR_TOKEN', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN',
  'GOOGLE_SERVICE_ACCOUNT_KEY', 'GOOGLE_CLIENT_EMAIL', 'GOOGLE_PRIVATE_KEY',
  'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN',
  'VAPI_PRIVATE_KEY', 'NEXT_PUBLIC_VAPI_ASSISTANT_ID', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];

export const env = {
  ...process.env,
  ...Object.fromEntries(blank.map((k) => [k, ''])),
  TEST_BUILD: '1',
  VERCEL: '',
  NODE_ENV: 'production',
  NEXT_TELEMETRY_DISABLED: '1',
  DATABASE_URL: `${DATABASE_URL}?connection_limit=15`,
  DIRECT_URL: DATABASE_URL,
  SESSION_SECRET,
  RAZORPAY_API_BASE: PAY,
  RAZORPAY_KEY_ID: 'rzp_test_key',
  RAZORPAY_KEY_SECRET: 'testsecret',
  RAZORPAY_WEBHOOK_SECRET: 'testwebhook',
  VAPI_SERVER_SECRET: 'testvoice',
  WHATSAPP_BRIDGE_KEY: 'testbridge',
  WHATSAPP_RUNNER_PORT: '9',
  CLINIC_MEET_LINK: 'https://meet.google.com/tes-tmee-tin',
  NEXT_PUBLIC_APP_URL: BASE,
  NEXT_PUBLIC_CLINIC_NAME: 'CareSync Clinic',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'test-key',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJECT,
  NEXT_PUBLIC_FIREBASE_APP_ID: 'test-app',
};
