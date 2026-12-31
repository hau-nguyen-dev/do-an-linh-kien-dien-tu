// Kiểm thử Chatbot CSKH "nét. Care": NLU sản phẩm/so sánh/voucher/chính sách, bảo mật tra đơn, phiếu hỗ trợ & phân quyền Admin.
// Chạy: node --test tools/test_support_bot.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5067; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };
const PRODUCT_ID = 'apple-iphone-17-pro';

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
      ...(ip ? { 'X-Forwarded-For': ip } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 3000'); // server ghi nhật ký email ở chế độ nền
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

async function newCustomer() {
  customerCounter += 1;
  const phone = `09610000${String(customerCounter).padStart(2, '0')}`;
  const email = `support.${customerCounter}@example.com`;
  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  const emailOtp = await readOtpFor(email);
  const res = await call('POST', '/auth/register', {
    body: { phone, fullName: `Khách Test ${customerCounter}`, email, emailOtp, password: 'abc12345' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { phone, token: res.data.token };
}

async function placeSampleOrder(customer) {
  const product = (await call('GET', `/products/${PRODUCT_ID}`)).data;
  const variant = product.variants.find((v) => v.stock > 0);
  const res = await call('POST', '/orders', {
    token: customer.token,
    body: {
      paymentMethod: 'cod',
      address: '10 Hùng Vương',
      ward: 'Phường Phú Hội',
      city: 'Huế',
      total: variant.price,
      items: [{ id: PRODUCT_ID, variantId: variant.id, quantity: 1 }],
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.orderId;
}

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-support-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '',
      PAYOS_API_KEY: '',
      PAYOS_CHECKSUM_KEY: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      RESEND_API_KEY: '',
      TRUST_PROXY: '1',
      PORT: String(PORT),
      DB_PATH: dbFile,
      ADMIN_USERNAME: ADMIN.username,
      ADMIN_PASSWORD: ADMIN.password,
      ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  watchOtpStdout(server);
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) break;
    } catch {
      /* server chưa sẵn sàng */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  adminToken = (await call('POST', '/admin/login', { body: ADMIN })).data.token;
  assert.ok(adminToken);
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('chatbot: tư vấn theo danh mục, hãng, khoảng giá và so sánh 2 sản phẩm', async () => {
  const empty = await call('POST', '/support/chat', { body: { message: '   ' } });
  assert.equal(empty.status, 400);

  const laptopRes = await call('POST', '/support/chat', { body: { message: 'Laptop dưới 25 triệu' } });
  assert.equal(laptopRes.status, 200);
  assert.equal(laptopRes.data.intent, 'product_advice');
  assert.ok(laptopRes.data.products.length >= 1);
  for (const p of laptopRes.data.products) {
    assert.ok(p.price <= 25_000_000, `${p.name} giá ${p.price} vượt 25tr`);
  }

  const sonyRes = await call('POST', '/support/chat', { body: { message: 'tai nghe sony' } });
  assert.equal(sonyRes.status, 200);
  assert.ok(sonyRes.data.products.some((p) => p.id === 'sony-wh-1000xm6'));

  const cmpRes = await call('POST', '/support/chat', {
    body: { message: 'So sánh iPhone 17 Pro và Galaxy S25 Ultra' },
  });
  assert.equal(cmpRes.status, 200);
  assert.equal(cmpRes.data.intent, 'compare_products');
  assert.equal(cmpRes.data.products.length, 2);
  const ids = new Set(cmpRes.data.products.map((p) => p.id));
  assert.ok(ids.has('apple-iphone-17-pro'));
  assert.ok(ids.has('samsung-galaxy-s25-ultra'));
});

test('chatbot: hỏi theo tên danh mục thì tư vấn sản phẩm, không trả nhầm câu hỏi thường gặp', async () => {
  const cases = [
    ['Tư vấn điện thoại', 'phones'],
    ['tư vấn điện thoại dưới 10 triệu', 'phones'],
    ['điện thoại samsung', 'phones'],
    ['máy tính bảng', 'tablets'],
    ['tai nghe chống ồn', 'audio'],
    ['đồng hồ thông minh', 'watches'],
    ['phụ kiện sạc', 'accessories'],
  ];
  const categoryOf = new Map((await call('GET', '/products')).data.map((p) => [p.id, p.category]));
  for (const [message, category] of cases) {
    const { data } = await call('POST', '/support/chat', { body: { message } });
    assert.equal(data.intent, 'product_advice', message);
    assert.ok(data.products.length > 0, message);
    for (const p of data.products) assert.equal(categoryOf.get(p.id), category, `${message}: ${p.name}`);
  }
});

test('chatbot: câu hỏi thường gặp vẫn được trả lời, kể cả khi có nhắc tên danh mục', async () => {
  for (const message of ['điện thoại có hóa đơn VAT không', 'có hóa đơn VAT không']) {
    const { data } = await call('POST', '/support/chat', { body: { message } });
    assert.equal(data.intent, 'policy', message);
    assert.match(data.reply, /hóa đơn VAT/, message);
  }
});

test('chatbot: gợi ý voucher lọc bỏ mã hết hạn và trả lời đúng chính sách', async () => {
  withDb((db) => {
    db.prepare(`
      INSERT OR REPLACE INTO ma_giam_gia (ma_voucher, loai_giam_gia, gia_tri_giam, don_toi_thieu, mo_ta, han_dung)
      VALUES ('HETHAN99', 'fixed', 100000, 0, 'Mã đã hết hạn', '2020-01-01')
    `).run();
  });

  const voucherRes = await call('POST', '/support/chat', { body: { message: 'mã giảm giá hôm nay' } });
  assert.equal(voucherRes.status, 200);
  assert.equal(voucherRes.data.intent, 'vouchers');
  assert.equal(voucherRes.data.vouchers.some((v) => v.code === 'HETHAN99'), false);

  const installmentRes = await call('POST', '/support/chat', { body: { message: 'Shop có trả góp không?' } });
  assert.equal(installmentRes.status, 200);
  assert.equal(installmentRes.data.intent, 'policy');
  assert.match(installmentRes.data.reply, /COD|QR/i);
});

test('chatbot: tra cứu đơn hàng bảo mật theo tài khoản đăng nhập', async () => {
  const c1 = await newCustomer();
  const c2 = await newCustomer();
  const order1 = await placeSampleOrder(c1);
  await placeSampleOrder(c2);

  // Khách chưa đăng nhập -> yêu cầu đăng nhập, không lộ đơn
  const guest = await call('POST', '/support/chat', { body: { message: `Kiểm tra đơn ${order1}` } });
  assert.equal(guest.status, 200);
  assert.equal(guest.data.requireLogin, true);
  assert.equal(guest.data.orders, undefined);

  // Khách c2 hỏi mã đơn của c1 -> không được lộ
  const snoop = await call('POST', '/support/chat', {
    token: c2.token,
    body: { message: `Kiểm tra đơn ${order1}` },
  });
  assert.equal(snoop.status, 200);
  assert.equal(snoop.data.orders, undefined);
  assert.match(snoop.data.reply, /chưa tìm thấy/i);

  // Chính chủ c1 hỏi mã đơn hoặc hỏi chung -> trả về đúng đơn
  const own = await call('POST', '/support/chat', {
    token: c1.token,
    body: { message: `Kiểm tra đơn ${order1}` },
  });
  assert.equal(own.status, 200);
  assert.equal(own.data.orders.length, 1);
  assert.equal(own.data.orders[0].id, order1);
});

test('phiếu hỗ trợ CSKH: kiểm tra đầu vào, chống spam và phân quyền Admin', async () => {
  assert.equal((await call('POST', '/support/tickets', { body: { name: '', phone: '0912345678', message: 'Cần hỗ trợ' } })).status, 400);
  assert.equal((await call('POST', '/support/tickets', { body: { name: 'Lan', phone: 'abc', message: 'Cần hỗ trợ' } })).status, 400);
  assert.equal((await call('POST', '/support/tickets', { body: { name: 'Lan', phone: '0912345678', message: '' } })).status, 400);

  const created = await call('POST', '/support/tickets', {
    ip: '10.0.0.5',
    body: {
      name: 'Nguyễn Lan',
      phone: '0912345678',
      message: 'Nhờ tư vấn chọn máy quay video',
      history: [{ role: 'user', text: 'Tư vấn điện thoại quay phim' }],
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const ticketId = created.data.ticket.id;
  assert.equal(created.data.ticket.status, 'Mới');
  assert.equal(created.data.ticket.history.length, 1);

  // Xem / sửa / xóa phải có token Admin (khách thường bị chặn 401)
  const customer = await newCustomer();
  assert.equal((await call('GET', '/support/tickets')).status, 401);
  assert.equal((await call('GET', '/support/tickets', { token: customer.token })).status, 401);
  assert.equal((await call('PUT', `/support/tickets/${ticketId}`, { token: customer.token, body: { status: 'Đã xong' } })).status, 401);

  const list = await call('GET', '/support/tickets', { token: adminToken });
  assert.equal(list.status, 200);
  assert.ok(list.data.some((t) => t.id === ticketId));

  const badStatus = await call('PUT', `/support/tickets/${ticketId}`, {
    token: adminToken,
    body: { status: 'Trạng thái lạ' },
  });
  assert.equal(badStatus.status, 400);

  const updated = await call('PUT', `/support/tickets/${ticketId}`, {
    token: adminToken,
    body: { status: 'Đã xong', adminNote: 'Đã gọi tư vấn iPhone 17 Pro' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.ticket.status, 'Đã xong');
  assert.match(updated.data.ticket.adminNote, /iPhone 17 Pro/);

  // Chống spam quá 5 phiếu / 10 phút cùng IP
  for (let i = 0; i < 4; i += 1) {
    const ok = await call('POST', '/support/tickets', {
      ip: '10.0.0.5',
      body: { name: 'Lan', phone: '0912345678', message: `Tin ${i}` },
    });
    assert.equal(ok.status, 201);
  }
  const blocked = await call('POST', '/support/tickets', {
    ip: '10.0.0.5',
    body: { name: 'Lan', phone: '0912345678', message: 'Tin spam' },
  });
  assert.equal(blocked.status, 429);

  // Admin xóa phiếu & 404 khi không tồn tại
  assert.equal((await call('DELETE', `/support/tickets/${ticketId}`, { token: adminToken })).status, 200);
  assert.equal((await call('DELETE', `/support/tickets/${ticketId}`, { token: adminToken })).status, 404);
});
