// A stand-in for Razorpay with the parts the site uses. /_pay and /_set are for the tests.
import { createServer } from 'node:http';
import { env, PAY_PORT } from './env.mjs';

const orders = {}, links = {}, payments = {}, refunds = {}, sent = {}, broken = {};
let n = 0;
const id = (kind) => `${kind}_T${Date.now().toString(36)}${++n}`;
const auth = `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;

export const startRazorpay = () =>
  new Promise((ready) => {
    const server = createServer((req, res) => {
      let raw = '';
      req.on('data', (d) => (raw += d)).on('end', () => {
        const body = raw ? JSON.parse(raw) : {};
        const send = (json, code = 200) => {
          res.writeHead(code, { 'content-type': 'application/json' });
          res.end(JSON.stringify(json));
        };
        const no = (description, code = 400) => send({ error: { description } }, code);
        const [, kind, key, action] = req.url.split('/');

        // Marks an order or link as paid, as if the patient had finished in Razorpay's window.
        if (kind === '_pay') {
          const pay = { id: id('pay'), status: body.status ?? 'captured', amount: body.amount ?? (links[body.id] ?? orders[body.id]).amount, order_id: body.id };
          payments[pay.id] = pay;
          if (links[body.id]) Object.assign(links[body.id], { status: 'paid', payments: [{ payment_id: pay.id }] });
          return send(pay);
        }
        // Breaks one part for one amount, so other tests running at the same time are not affected.
        if (kind === '_break') return send(Object.assign(broken, { [body.amount]: body.what }));
        if (kind === '_refunds') return send(Object.values(refunds).filter((r) => r.payment_id === key));
        if (kind === '_link') return send(links[key] ?? null);

        if (req.headers.authorization !== auth) return no('Authentication failed', 401);
        if (broken[body.amount] === 'down') return no('Gateway down', 502);
        if (kind === 'orders' && !key) return send((orders[(body.id = id('order'))] = body));
        if (kind === 'orders') return send({ items: Object.values(payments).filter((p) => p.order_id === key) });
        if (kind === 'payments' && action === 'capture') return send(Object.assign(payments[key], { status: 'captured' }));
        if (kind === 'payments' && action === 'refund') {
          const once = req.headers['x-refund-idempotency'];
          if (sent[once]) return send(sent[once]);
          if (broken[body.amount] === 'refund') return no('Your account does not have enough balance');
          if (payments[key].refunded) return no('The payment has been fully refunded already');
          payments[key].refunded = true;
          const refund = { id: id('rfnd'), payment_id: key, amount: body.amount, status: 'processed' };
          return send((sent[once] = refunds[refund.id] = refund));
        }
        if (kind === 'refunds') return send(refunds[key]);
        if (kind === 'payment_links' && !key) {
          if (body.expire_by * 1000 - Date.now() < 900_000) return no('expire_by should be at least 15 minutes in future');
          const link = { ...body, id: id('plink'), status: 'created' };
          return send((links[link.id] = Object.assign(link, { short_url: `https://rzp.io/i/${link.id}` })));
        }
        if (kind === 'payment_links' && action === 'cancel') {
          if (links[key].status !== 'created') return no('Payment link cannot be cancelled');
          return send(Object.assign(links[key], { status: 'cancelled' }));
        }
        if (kind === 'payment_links') return send(links[key]);
        no(`Nothing at ${req.url}`, 404);
      });
    });
    server.listen(PAY_PORT, '127.0.0.1', () => ready(server));
  });
