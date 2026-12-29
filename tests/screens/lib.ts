import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { clinicDate, formatTime } from '@/lib/clinic-time';
import { BASE, firebaseToken, payGateway, receipt, type Person } from '../lib';

export * from '../lib';
export { expect };

export const CODE = '123456';

/** Stands in for Google's bot check: always passes. */
const RECAPTCHA = (onload: string) => `
  const boxes = [];
  window.grecaptcha = {
    ready: (f) => f(), reset() {}, getResponse: () => '',
    render: (_, options) => boxes.push(options) - 1,
    execute: (id) => setTimeout(() => boxes[id || 0].callback('passed')),
  };
  window[${JSON.stringify(onload)}]?.();`;
/** Stands in for Razorpay's payment window. The test decides what the person does in it. */
const RAZORPAY = `
  window.payWindows = [];
  window.Razorpay = class {
    constructor(options) { this.options = options; }
    on(_, fn) { this.failed = fn; }
    open() { window.payWindows.push(this); }
  };`;

type Open = (who: Person | null, path?: string) => Promise<Page>;

/** Opens pages signed in as someone. Nothing here can reach the internet, and any crash on a page fails the test. */
export const test = base.extend<{ open: Open }>({
  open: async ({ browser }, use) => {
    const crashes: string[] = [];
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
    // eslint-disable-next-line react-hooks/rules-of-hooks -- Playwright fixture callback, not a React hook
    await use(async (who, path = '/') => {
      const context = await browser.newContext({
        storageState: who
          ? {
              cookies: [{ name: 'caresync_session', value: who.cookie, domain: 'localhost', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' }],
              origins: [{ origin: BASE, localStorage: [{ name: 'caresync_user', value: JSON.stringify({ id: who.id, name: who.name, phoneNumber: who.phoneNumber, role: who.role, doctorId: who.doctorId }) }] }],
            }
          : undefined,
      });
      contexts.push(context);
      const sent = new Map<string, string>();
      await context.route(
        (url) => url.origin !== BASE,
        async (route) => {
          const url = new URL(route.request().url());
          const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
          const json = (body: unknown, status = 200) => route.fulfill({ status, headers: cors, json: body });
          if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
          if (url.pathname.endsWith('/recaptcha/api.js')) return route.fulfill({ contentType: 'text/javascript', body: RECAPTCHA(url.searchParams.get('onload') ?? '') });
          if (url.host === 'checkout.razorpay.com') return route.fulfill({ contentType: 'text/javascript', body: RAZORPAY });
          if (url.host === 'identitytoolkit.googleapis.com') {
            if (url.pathname.endsWith('recaptchaParams')) return json({ recaptchaSiteKey: 'test' });
            if (url.pathname.endsWith('sendVerificationCode')) {
              const { phoneNumber } = route.request().postDataJSON();
              const sessionInfo = `sms-${sent.size + 1}`;
              sent.set(sessionInfo, phoneNumber);
              return json({ sessionInfo });
            }
            if (url.pathname.endsWith('signInWithPhoneNumber')) {
              const { sessionInfo, code } = route.request().postDataJSON();
              const phoneNumber = sent.get(sessionInfo);
              if (code !== CODE || !phoneNumber) return json({ error: { code: 400, message: 'INVALID_CODE' } }, 400);
              const localId = `uid-${phoneNumber}`;
              return json({ idToken: await firebaseToken(phoneNumber), refreshToken: 'refresh', expiresIn: '3600', localId, phoneNumber });
            }
            if (url.pathname.endsWith('accounts:lookup')) return json({ users: [{ localId: 'uid', providerUserInfo: [] }] });
            return json({ error: { code: 400, message: 'NOT_USED' } }, 400);
          }
          return route.abort();
        }
      );
      const page = await context.newPage();
      page.on('pageerror', (err) => crashes.push(err.stack ?? err.message));
      await page.goto(BASE + path);
      return page;
    });
    for (const c of contexts) await c.close();
    expect(crashes, 'errors thrown on the page').toEqual([]);
  },
});

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
export const dialog = (page: Page) => page.getByRole('dialog');

/** Answers the browser's "Are you sure?" boxes and remembers what they said. */
export function answer(page: Page, yes: boolean) {
  const asked: string[] = [];
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => {
    asked.push(d.message());
    return yes ? d.accept() : d.dismiss();
  });
  return asked;
}

/* Patient site */

/** The booking page, once it reacts to clicks. */
export async function ready(page: Page) {
  await expect(page.getByRole('group', { name: 'Day' })).toBeVisible();
  await expect(page.getByText('Checking open times…')).toHaveCount(0);
}
export const day = (page: Page, iso: string) => {
  const n = Math.round((+new Date(clinicDate(iso)) - +new Date(clinicDate())) / 86_400_000);
  return page.getByRole('group', { name: 'Day' }).getByRole('button').nth(n);
};
export const time = (page: Page, iso: string) => button(page, formatTime(iso));
export async function pick(page: Page, iso: string) {
  await ready(page);
  await day(page, iso).click();
  await time(page, iso).click();
  await expect(time(page, iso)).toHaveAttribute('aria-pressed', 'true');
}
export async function signIn(page: Page, phone: string, code = CODE) {
  await page.getByLabel('Mobile number').fill(phone);
  await button(page, 'Send code').click();
  await page.getByLabel(/^Code sent to/).fill(code);
  await page.locator('form:has(#auth-code) button.btn-primary').click();
}

/* The payment window */

interface PayWindow {
  options: { order_id: string; handler: (r: unknown) => void; modal: { ondismiss: () => void } };
  failed: (r: unknown) => void;
}
/** Waits for the nth payment window and returns its order. */
export async function payWindow(page: Page, n = 1) {
  await page.waitForFunction((count) => ((window as unknown as { payWindows?: unknown[] }).payWindows?.length ?? 0) >= count, n);
  return page.evaluate(() => (window as unknown as { payWindows: PayWindow[] }).payWindows.at(-1)!.options.order_id);
}
export async function pay(page: Page, order: string) {
  const { id } = await payGateway(order);
  await page.evaluate((r) => (window as unknown as { payWindows: PayWindow[] }).payWindows.at(-1)!.options.handler(r), receipt(order, id));
  return id;
}
export const closePayWindow = (page: Page, reason?: string) =>
  page.evaluate((description) => {
    const w = (window as unknown as { payWindows: PayWindow[] }).payWindows.at(-1)!;
    if (description) w.failed({ error: { description } });
    w.options.modal.ondismiss();
  }, reason);

/** Opens a reception row's Actions menu and returns the item with this name. */
export async function rowAction(row: Locator, name: string) {
  const menu = row.locator('details');
  if (!(await menu.evaluate((d) => (d as HTMLDetailsElement).open))) await row.getByText('Actions', { exact: true }).click();
  return row.getByRole('button', { name, exact: true });
}

/** Opens the Bookings page (where a patient's visits are listed) and returns the list. */
export async function bookingsOn(page: Page) {
  await page.goto('/bookings');
  return page.locator('#visits');
}
