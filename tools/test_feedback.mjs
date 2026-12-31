// Kiểm thử đánh giá, bình luận, chống khóa tài khoản người khác, hạn dùng voucher, dữ liệu trả góp cũ.
// Chạy: node --test tools/test_feedback.mjs  (dùng bản sao seed.sqlite trong thư mục tạm)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5063; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };
const PRODUCT_ID = 'apple-iphone-17-pro';
const DAY_MS = 24 * 60 * 60_000;

let server;
let tmpDir;
let dbFile;
let adminToken;
let customerCounter = 0;
const otpLog = new Map();

function watchOtpStdout(proc) {
  let buf = '';
  proc.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || '';
    for (const line of lines) {
      const m = line.match(/\[Email OTP\] Mã xác thực \([^)]+\) cho ([^\s:]+): (\d{6})/);
      if (m) otpLog.set(m[1].toLowerCase(), m[2]);
    }
  });
}

async function readOtpFor(email) {
  const key = email.toLowerCase();
  for (let i = 0; i < 20; i += 1) {
    if (otpLog.has(key)) return otpLog.get(key);
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Không thấy mã OTP cho ${email}`);
}

async function call(method, url, { body, token, ip } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(ip ? { 'X-Forwarded-For': ip } : {}), // server test bật TRUST_PROXY để giả lập nhiều máy khách
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})), headers: res.headers };
}

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 3000'); // server ghi nhật ký email ở chế độ nền
  try { return fn(db); } finally { db.close(); }
}

async function newCustomer() {
  customerCounter += 1;
  const phone = `09500000${String(customerCounter).padStart(2, '0')}`;
  const email = `feedback.${customerCounter}@example.com`;
  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  const emailOtp = await readOtpFor(email);
  const res = await call('POST', '/auth/register', { body: { phone, fullName: 'Người Mua Thật', email, emailOtp, password: 'abc12345' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { phone, token: res.data.token };
}

async function newBuyer(status = 'delivered') {
  const customer = await newCustomer();
  const product = (await call('GET', `/products/${PRODUCT_ID}`)).data;
  const variant = product.variants.find((v) => v.stock > 0);
  const order = await call('POST', '/orders', {
    token: customer.token,
    body: {
      paymentMethod: 'cod', address: '12 Lê Lợi', ward: 'Phường Thuận Hóa', city: 'Huế', total: variant.price,
      items: [{ id: PRODUCT_ID, variantId: variant.id, quantity: 1 }],
    },
  });
  assert.equal(order.status, 201, JSON.stringify(order.data));
  await call('PUT', `/orders/${order.data.orderId}/status`, { token: adminToken, body: { status } });
  return customer;
}

const review = (token, body) => call('POST', `/products/${PRODUCT_ID}/reviews`, { token, body });

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-feedback-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '', TRUST_PROXY: '1',
      SMTP_USER: '', SMTP_PASS: '', RESEND_API_KEY: '',
      PORT: String(PORT), DB_PATH: dbFile,
      ADMIN_USERNAME: ADMIN.username, ADMIN_PASSWORD: ADMIN.password, ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  watchOtpStdout(server);
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* server chưa sẵn sàng */ }
    await new Promise((r) => setTimeout(r, 200));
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
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

// ---------------------------------------------------------------- đánh giá

test('đánh giá: cần đăng nhập và đã nhận hàng', async () => {
  const body = { rating: 5, content: 'Máy đẹp' };
  assert.equal((await review(undefined, body)).status, 401);
  assert.equal((await review((await newCustomer()).token, body)).status, 403);
  assert.equal((await review((await newBuyer('shipping')).token, body)).status, 403);
  assert.equal((await review((await newBuyer()).token, body)).status, 201);
});

test('đánh giá: tên, ngày và nhãn đã mua do server đặt; mỗi khách một đánh giá cho mỗi sản phẩm', async () => {
  const { token } = await newBuyer();
  const before = (await call('GET', `/products/${PRODUCT_ID}`)).data;
  const res = await review(token, { id: 'rev_gia', author: 'Tên Giả', date: '01/01/2020', verified: false, rating: 4, content: ' Pin tốt ' });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.review.author, 'Người Mua Thật');
  assert.equal(res.data.review.verified, true);
  assert.equal(res.data.review.content, 'Pin tốt');
  assert.notEqual(res.data.review.id, 'rev_gia');
  assert.notEqual(res.data.review.date, '01/01/2020');
  assert.equal((await call('GET', `/products/${PRODUCT_ID}`)).data.reviewCount, before.reviews.length + 1);
  assert.equal((await review(token, { rating: 5, content: 'Lần hai' })).status, 409);
});

test('đánh giá: số sao phải là số nguyên 1-5, nội dung không trống và không quá dài', async () => {
  const { token } = await newBuyer();
  for (const rating of [0, 6, 999, 4.5, 'abc', null]) {
    assert.equal((await review(token, { rating, content: 'x' })).status, 400, String(rating));
  }
  for (const content of ['', '   ', undefined, 'x'.repeat(2000)]) {
    assert.equal((await review(token, { rating: 5, content })).status, 400);
  }
});

test('số điện thoại người đánh giá và bình luận chỉ admin xem được', async () => {
  const buyer = await newBuyer();
  await review(buyer.token, { rating: 5, content: 'Không lộ số' });
  await call('POST', '/comments', { body: { productId: PRODUCT_ID, author: 'Khách Hỏi', phone: '0977000111', content: 'Còn hàng không?' } });

  for (const url of ['/products', `/products/${PRODUCT_ID}`, `/products/${PRODUCT_ID}/reviews`, '/comments', `/comments?productId=${PRODUCT_ID}`]) {
    const text = JSON.stringify((await call('GET', url)).data);
    assert.equal(text.includes(buyer.phone), false, url);
    assert.equal(text.includes('0977000111'), false, url);
  }
  assert.equal((await call('GET', '/products/reviews')).status, 401);
  const reviews = (await call('GET', '/products/reviews', { token: adminToken })).data;
  assert.ok(reviews.some((r) => r.phone === buyer.phone));
  const comments = (await call('GET', '/comments', { token: adminToken })).data;
  assert.ok(comments.some((c) => c.phone === '0977000111'));
});

// ---------------------------------------------------------------- bình luận

test('bình luận: từ chối sản phẩm lạ, nội dung sai kiểu hoặc quá dài', async () => {
  const send = (body) => call('POST', '/comments', { body, ip: '10.1.0.1' });
  assert.equal((await send({ productId: 'khong-co', content: 'x' })).status, 404);
  assert.equal((await send({ productId: PRODUCT_ID, content: { a: 1 } })).status, 400);
  assert.equal((await send({ productId: PRODUCT_ID, content: 'x'.repeat(2000) })).status, 400);
  assert.equal((await send({ productId: PRODUCT_ID })).status, 400);
});

test('bình luận: một máy gửi dồn dập thì bị chặn, máy khác vẫn gửi được', async () => {
  const send = (ip) => call('POST', '/comments', { body: { productId: PRODUCT_ID, content: 'Hỏi nhanh' }, ip });
  for (let i = 0; i < 5; i += 1) assert.equal((await send('10.1.0.2')).status, 201);
  assert.equal((await send('10.1.0.2')).status, 429);
  assert.equal((await send('10.1.0.3')).status, 201);
});

// ---------------------------------------------------------------- đăng nhập

test('nhập sai từ máy lạ không khóa được admin hoặc khách đang dùng máy khác', async () => {
  const { phone } = await newCustomer();
  const adminLogin = (password, ip) => call('POST', '/admin/login', { body: { username: ADMIN.username, password }, ip });
  const customerLogin = (password, ip) => call('POST', '/auth/login', { body: { phone, password }, ip });
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await adminLogin('sai-mat-khau', '10.2.0.1')).status, 401);
    assert.equal((await customerLogin('sai-mat-khau', '10.2.0.1')).status, 401);
  }
  assert.equal((await adminLogin(ADMIN.password, '10.2.0.1')).status, 429, 'máy dò mật khẩu bị chặn');
  assert.equal((await customerLogin('abc12345', '10.2.0.1')).status, 429);
  assert.equal((await adminLogin(ADMIN.password, '10.2.0.2')).status, 200);
  assert.equal((await customerLogin('abc12345', '10.2.0.2')).status, 200);
});

test('đăng nhập tài khoản của mình không xóa được số lần dò mật khẩu người khác', async () => {
  const victim = await newCustomer();
  const attacker = await newCustomer();
  const login = (phone, password) => call('POST', '/auth/login', { body: { phone, password }, ip: '10.2.0.9' });
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await login(victim.phone, 'sai-mat-khau')).status, 401);
    assert.equal((await login(attacker.phone, 'abc12345')).status, 200);
  }
  assert.equal((await login(victim.phone, 'abc12345')).status, 429);
});

test('một máy dò lần lượt nhiều tài khoản cũng bị chặn', async () => {
  const statuses = [];
  for (let i = 0; i < 21; i += 1) {
    statuses.push((await call('POST', '/auth/login', { body: { phone: `09660000${10 + i}`, password: 'sai-mat-khau' }, ip: '10.2.0.10' })).status);
  }
  assert.equal(statuses[19], 401);
  assert.equal(statuses[20], 429);
});

test('admin đổi mật khẩu: sai mật khẩu hiện tại trả 400 để trang admin không tự đăng xuất', async () => {
  const res = await call('POST', '/admin/change-password', { token: adminToken, body: { currentPassword: 'sai', newPassword: 'matkhau-moi-1' } });
  assert.equal(res.status, 400);
});

test('admin đổi mật khẩu: phiên cũ hết hiệu lực, phiên vừa đổi nhận token mới', async () => {
  const changePassword = (token, currentPassword, newPassword) =>
    call('POST', '/admin/change-password', { token, body: { currentPassword, newPassword } });
  const oldToken = adminToken;
  const changed = await changePassword(oldToken, ADMIN.password, 'Matkhau-Moi-456');
  assert.equal(changed.status, 200);
  assert.equal((await call('GET', '/admin/me', { token: oldToken })).status, 401);
  assert.equal((await call('GET', '/admin/me', { token: changed.data.token })).status, 200);

  // Trả lại mật khẩu ban đầu để các test sau dùng tiếp
  const restored = await changePassword(changed.data.token, 'Matkhau-Moi-456', ADMIN.password);
  assert.equal(restored.status, 200);
  adminToken = restored.data.token;
});

// ---------------------------------------------------------------- voucher

test('voucher: lưu hạn dùng, còn hạn đến hết ngày, quá hạn thì không dùng được và không hiện cho khách', async () => {
  const vnDate = (offsetDays) => new Date(Date.now() + offsetDays * DAY_MS).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const create = (code, expiresAt) => call('POST', '/vouchers', { token: adminToken, body: { code, discountType: 'fixed', value: 10000, expiresAt } });
  assert.equal((await create('HOMNAY', vnDate(0))).data.expiresAt, vnDate(0));
  await create('HETHAN', vnDate(-1));
  await create('VOHAN', '');
  const check = async (code) => (await call('POST', '/vouchers/validate', { body: { code, subtotal: 1_000_000 } })).data;
  assert.equal((await check('HOMNAY')).valid, true);
  assert.equal((await check('VOHAN')).valid, true);
  const expired = await check('HETHAN');
  assert.equal(expired.valid, false);
  assert.match(expired.message, /hết hạn/);

  const codes = async (token) => (await call('GET', '/vouchers', { token })).data.map((v) => v.code);
  assert.equal((await codes()).includes('HETHAN'), false);
  assert.equal((await codes(adminToken)).includes('HETHAN'), true);
});

test('voucher: từ chối loại lạ, mức giảm không hợp lệ và hạn dùng sai định dạng', async () => {
  const valid = { code: 'THU', discountType: 'fixed', value: 10000 };
  for (const bad of [{ code: ' ' }, { discountType: 'la' }, { value: 0 }, { value: -5 }, { value: 'abc' }, { discountType: 'percent', value: 150 }, { expiresAt: '31/12/2026' }, { expiresAt: '2026-02-31' }]) {
    const res = await call('POST', '/vouchers', { token: adminToken, body: { ...valid, ...bad } });
    assert.equal(res.status, 400, JSON.stringify(bad));
    assert.ok(res.data.message);
  }
});

// ---------------------------------------------------------------- dữ liệu & bảo mật chung

test('không còn quảng cáo trả góp trong sản phẩm và cấu hình', async () => {
  for (const url of ['/products', '/settings']) {
    assert.equal(/trả góp/i.test(JSON.stringify((await call('GET', url)).data)), false, url);
  }
  assert.equal(withDb((db) => db.prepare('PRAGMA user_version').get().user_version) > 0, true);
});

test('phản hồi có header bảo mật cơ bản', async () => {
  const { headers } = await call('GET', '/health');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(headers.get('x-powered-by'), null);
});
