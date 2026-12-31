// Kiểm thử email báo trạng thái đơn hàng: nội dung thư, gửi đúng mốc, không gửi trùng, thử lại khi lỗi.
// Chạy: node --test tools/test_order_emails.mjs  (CSDL tạm và máy chủ SMTP giả, không gửi email ra ngoài)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { renderOrderEmail } from '../backend/services/orderEmailTemplates.js';
import { signWebhookData } from '../backend/services/payos.js';
import { startMockSmtpServer } from './mock_smtp.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5074; // khác cổng của các file test khác vì npm test chạy song song
const SMTP_PORT = 5075;
const CLOSED_PORT = 5076; // không có máy chủ nào: tạo link payOS thất bại nên đơn dùng QR thủ công
const BASE = `http://127.0.0.1:${PORT}/api`;
const SHOP_URL = 'https://shop.test';
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };
const CHECKSUM_KEY = 'test-checksum';
const PRODUCT_ID = 'apple-iphone-17-pro';
const ADDRESS = { address: '12 Lê Lợi', ward: 'Phường Thuận Hóa', city: 'Huế' };
const RETRY_MS = 100;

let server;
let smtpServer;
let tmpDir;
let dbFile;
let adminToken;
let customerCounter = 0;
let smtpFailing = false;
const mails = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(method, url, { body, token } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 3000'); // server ghi nhật ký email ở chế độ nền
  try { return fn(db); } finally { db.close(); }
}

async function waitFor(check, message) {
  for (let i = 0; i < 100; i += 1) {
    const value = await check();
    if (value) return value;
    await sleep(30);
  }
  throw new Error(`Hết thời gian chờ: ${message}`);
}

async function newCustomer() {
  customerCounter += 1;
  const phone = `09700000${String(customerCounter).padStart(2, '0')}`;
  const email = `don.${customerCounter}@example.com`;
  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  const emailOtp = mails.findLast((mail) => mail.to === email).code;
  const res = await call('POST', '/auth/register', { body: { phone, fullName: 'Khách Đặt Hàng', email, emailOtp, password: 'abc12345' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { phone, email, token: res.data.token };
}

async function placeOrder({ customer, ...overrides } = {}) {
  const buyer = customer || await newCustomer();
  const product = (await call('GET', `/products/${PRODUCT_ID}`)).data;
  const variant = product.variants.find((v) => v.stock > 0);
  const res = await call('POST', '/orders', {
    token: buyer.token,
    body: { paymentMethod: 'cod', ...ADDRESS, items: [{ id: product.id, variantId: variant.id, quantity: 1 }], total: variant.price, ...overrides },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { customer: buyer, order: res.data };
}

const setStatus = (order, status) => call('PUT', `/orders/${order.id}/status`, { token: adminToken, body: { status } });
const orderMails = (order) => mails.filter((mail) => mail.subject.includes(order.id));
const waitForMails = (order, count) => waitFor(
  () => orderMails(order).length >= count && orderMails(order), `${count} email của đơn ${order.id}, có ${orderMails(order).length}`,
);
/** Chờ đủ lâu để email thừa (nếu có) kịp tới rồi mới đếm. */
async function assertMailCount(order, count) {
  await sleep(RETRY_MS * 4);
  const subjects = orderMails(order).map((mail) => mail.subject);
  assert.equal(subjects.length, count, JSON.stringify(subjects));
}
const emailLog = async (order, token = adminToken) => call('GET', `/orders/${order.id}/emails`, { token });

before(async () => {
  smtpServer = await startMockSmtpServer({ port: SMTP_PORT, onMail: (mail) => mails.push(mail), shouldReject: () => smtpFailing });
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-order-mail-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: 'test-client', PAYOS_API_KEY: 'test-key', PAYOS_CHECKSUM_KEY: CHECKSUM_KEY,
      PAYOS_API_BASE: `http://127.0.0.1:${CLOSED_PORT}`,
      PUBLIC_BASE_URL: SHOP_URL,
      SMTP_HOST: '127.0.0.1', SMTP_PORT: String(SMTP_PORT), SMTP_SECURE: 'false',
      SMTP_USER: 'shop@netstore.vn', SMTP_PASS: 'app-pass-123', RESEND_API_KEY: '',
      ORDER_EMAIL_RETRY_MS: String(RETRY_MS), ORDER_EXPIRY_SWEEP_MS: '100',
      PORT: String(PORT), DB_PATH: dbFile,
      ADMIN_USERNAME: ADMIN.username, ADMIN_PASSWORD: ADMIN.password, ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* server chưa sẵn sàng */ }
    await sleep(200);
  }
  adminToken = (await call('POST', '/admin/login', { body: ADMIN })).data.token;
  assert.ok(adminToken);
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited; // Windows giữ khóa file SQLite đến khi tiến trình thoát hẳn
  }
  if (smtpServer) await new Promise((resolve) => smtpServer.close(resolve));
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

// ---------------------------------------------------------------- nội dung thư (không cần server)

const SAMPLE = {
  id: 'NET12345678', customerName: 'Khách A', address: '12 Lê Lợi, Huế', recipientPhone: '0912345678',
  items: [{ name: 'iPhone 17 Pro', variantName: 'Bạc · 256 GB', quantity: 2, price: 33_490_000 }],
  subtotal: 66_980_000, discount: 100_000, shippingFee: 30_000, total: 66_910_000,
  paymentMethod: 'cod', paymentMethodLabel: 'Thanh toán khi nhận hàng (COD)', isPaid: false, paymentDeadline: null, cancelReason: null,
};
const render = (event, overrides = {}, options = {}) =>
  renderOrderEmail({ event, order: { ...SAMPLE, ...overrides }, hotline: '1900 6868', baseUrl: SHOP_URL, ...options });

test('nội dung: thư nhận đơn có mã đơn, sản phẩm, các khoản tiền, địa chỉ và link', () => {
  const { subject, html } = render('placed');
  assert.match(subject, /NET12345678/);
  for (const text of ['iPhone 17 Pro', 'Bạc · 256 GB', '66.980.000₫', '100.000₫', '30.000₫', '66.910.000₫', '12 Lê Lợi, Huế', '1900 6868', `${SHOP_URL}/index.html#/orders`]) {
    assert.ok(html.includes(text), `thiếu "${text}"`);
  }
});

test('nội dung: dữ liệu khách nhập được vô hiệu hóa HTML', () => {
  const { html } = render('cancelled', {
    customerName: '<img src=x onerror=alert(1)>', address: '"><script>x</script>', cancelReason: '<a href="http://xau.test">bấm</a>',
  });
  assert.equal(/<img|<script|<a href="http:\/\/xau/.test(html), false);
  assert.ok(html.includes('&lt;a href=&quot;http://xau.test&quot;&gt;'));
});

test('nội dung: đơn QR có hạn thanh toán theo giờ Việt Nam', () => {
  const { html } = render('placed', { paymentMethod: 'vietqr', paymentDeadline: '2027-01-05T18:30:00.000Z' });
  assert.match(html, /01:30/);
  assert.match(html, /0?6\/0?1\/2027/);
});

test('nội dung: thư đang giao chỉ nhắc chuẩn bị tiền khi đơn COD chưa trả', () => {
  assert.match(render('shipping').html, /chuẩn bị/);
  assert.doesNotMatch(render('shipping', { isPaid: true }).html, /chuẩn bị/);
});

test('nội dung: hủy đơn đã trả tiền có hướng dẫn hoàn tiền, đơn chưa trả thì không', () => {
  assert.match(render('cancelled', { isPaid: true, cancelReason: 'Hết hàng' }).html, /hoàn tiền/);
  const unpaid = render('cancelled', { cancelReason: 'Hết hàng' }).html;
  assert.match(unpaid, /Hết hàng/);
  assert.doesNotMatch(unpaid, /hoàn tiền/);
});

test('nội dung: chưa đặt địa chỉ cửa hàng thì thư không có link', () => {
  assert.doesNotMatch(render('placed', {}, { baseUrl: '' }).html, /href=/);
});

// ---------------------------------------------------------------- gửi đúng mốc

test('COD: đặt hàng, đang giao, đã giao mỗi mốc một thư tới email tài khoản; "đang xử lý" không gửi', async () => {
  const { customer, order } = await placeOrder();
  await waitForMails(order, 1);
  await setStatus(order, 'processing');
  await setStatus(order, 'shipping');
  await setStatus(order, 'shipping'); // bấm hai lần
  await setStatus(order, 'delivered');
  const sent = await waitForMails(order, 3);
  await assertMailCount(order, 3);
  assert.ok(sent.every((mail) => mail.to === customer.email));
  assert.match(sent[0].subject, /đã nhận đơn/i);
  assert.match(sent[1].subject, /đang (được )?giao/i);
  assert.match(sent[2].subject, /đã giao/i);
});

test('QR thủ công: admin xác nhận nhận tiền hai lần chỉ gửi một thư', async () => {
  const { order } = await placeOrder({ paymentMethod: 'vietqr' });
  await waitForMails(order, 1);
  await call('POST', `/payment/orders/${order.id}/confirm`, { token: adminToken });
  await call('POST', `/payment/orders/${order.id}/confirm`, { token: adminToken });
  const sent = await waitForMails(order, 2);
  await assertMailCount(order, 2);
  assert.match(sent[1].subject, /thanh toán/i);
});

test('payOS báo tiền trùng hai lần chỉ gửi một thư; sai số tiền thì không gửi', async () => {
  const { order } = await placeOrder({ paymentMethod: 'vietqr' });
  await waitForMails(order, 1);
  const notify = (amount) => {
    const digits = order.id.replace(/\D/g, '');
    const data = { orderCode: Number(digits), amount, description: `N${digits}`, reference: 'FT-1', paymentLinkId: `link-${digits}`, code: '00', desc: 'success' };
    return call('POST', '/payment/payos-webhook', { body: { code: '00', desc: 'success', success: true, data, signature: signWebhookData(data, CHECKSUM_KEY) } });
  };
  assert.equal((await notify(order.total - 1)).status, 200);
  await assertMailCount(order, 1);
  assert.equal((await notify(order.total)).status, 200);
  assert.equal((await notify(order.total)).status, 200);
  await waitForMails(order, 2);
  await assertMailCount(order, 2);
});

test('hủy: khách tự hủy và quá hạn thanh toán đều có thư kèm lý do', async () => {
  const { customer, order } = await placeOrder();
  await waitForMails(order, 1);
  assert.equal((await call('POST', `/orders/${order.id}/cancel`, { token: customer.token, body: { reason: 'Đặt nhầm màu' } })).status, 200);
  assert.match((await waitForMails(order, 2))[1].html, /Đặt nhầm màu/);

  const expired = (await placeOrder({ paymentMethod: 'vietqr' })).order;
  await waitForMails(expired, 1);
  withDb((db) => db.prepare("UPDATE don_hang SET han_thanh_toan = '2020-01-01T00:00:00.000Z' WHERE ma_don_hang = ?").run(expired.id));
  assert.match((await waitForMails(expired, 2))[1].html, /quá hạn thanh toán/);
});

test('mở lại đơn đã hủy rồi hủy lần nữa thì khách vẫn được báo', async () => {
  const { order } = await placeOrder();
  await setStatus(order, 'cancelled');
  await waitForMails(order, 2);
  await setStatus(order, 'pending');
  await setStatus(order, 'cancelled');
  await waitForMails(order, 3);
  await assertMailCount(order, 3);
});

// ---------------------------------------------------------------- lỗi gửi và quyền xem

test('máy chủ email lỗi: vẫn đặt được hàng, hết lỗi thì thư được gửi lại', async () => {
  const customer = await newCustomer();
  smtpFailing = true;
  const { order } = await placeOrder({ customer });
  await waitFor(async () => (await emailLog(order)).data[0]?.attempts >= 1, 'lần gửi lỗi đầu tiên');
  smtpFailing = false;
  await waitForMails(order, 1);
  const [entry] = await waitFor(async () => {
    const { data } = await emailLog(order);
    return data[0]?.status === 'sent' && data;
  }, 'trạng thái đã gửi');
  assert.equal(entry.event, 'placed');
  assert.ok(entry.sentAt);
});

test('lỗi liên tục: dừng sau 3 lần và admin thấy lý do', async () => {
  const customer = await newCustomer();
  smtpFailing = true;
  const { order } = await placeOrder({ customer });
  const entry = await waitFor(async () => (await emailLog(order)).data.find((e) => e.status === 'failed'), 'trạng thái lỗi');
  smtpFailing = false;
  assert.equal(entry.attempts, 3);
  assert.match(entry.error, /550/);
  await assertMailCount(order, 0);
});

test('thư nhận đơn chưa gửi được mà đơn đã hủy thì chỉ gửi thư hủy', async () => {
  const customer = await newCustomer();
  smtpFailing = true;
  const { order } = await placeOrder({ customer });
  await waitFor(async () => (await emailLog(order)).data[0]?.attempts >= 1, 'lần gửi lỗi đầu tiên');
  await setStatus(order, 'cancelled');
  smtpFailing = false;
  const sent = await waitForMails(order, 1);
  await assertMailCount(order, 1);
  assert.match(sent[0].subject, /hủy/i);
});

test('tài khoản chưa xác thực email: đặt hàng bình thường, không gửi thư', async () => {
  const customer = await newCustomer();
  withDb((db) => db.prepare('UPDATE nguoi_dung SET email_da_xac_thuc = 0 WHERE so_dien_thoai = ?').run(customer.phone));
  const { order } = await placeOrder({ customer });
  await assertMailCount(order, 0);
  assert.deepEqual((await emailLog(order)).data, []);
});

test('nhật ký email chỉ admin xem được; xóa đơn thì xóa luôn nhật ký', async () => {
  const { customer, order } = await placeOrder();
  await waitForMails(order, 1);
  assert.equal((await emailLog(order, customer.token)).status, 401);
  assert.equal((await emailLog(order, null)).status, 401);
  await call('DELETE', `/orders/${order.id}`, { token: adminToken });
  assert.equal(withDb((db) => db.prepare('SELECT COUNT(*) AS n FROM email_don_hang WHERE ma_don_hang = ?').get(order.id).n), 0);
});
