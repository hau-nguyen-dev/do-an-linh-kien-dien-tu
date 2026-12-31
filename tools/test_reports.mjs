// Kiểm thử báo cáo doanh thu, cảnh báo tồn kho, danh sách khách hàng và số lượt dùng voucher.
// Chạy: node --test tools/test_reports.mjs  (dùng bản sao seed.sqlite trong thư mục tạm)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5065; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };
const PHONE_ID = 'apple-iphone-17-pro';
const DAY_MS = 24 * 60 * 60_000;
const VN_OFFSET_MS = 7 * 60 * 60_000;

let server;
let tmpDir;
let dbFile;
let adminToken;
let orderCounter = 0;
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

async function call(method, url, { body, token } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 3000'); // server ghi nhật ký email ở chế độ nền
  try { return fn(db); } finally { db.close(); }
}

const vnDay = (ms) => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
const todayStart = () => Date.parse(`${vnDay(Date.now())}T00:00:00Z`) - VN_OFFSET_MS;

/** Chèn thẳng đơn vào CSDL để chọn được thời điểm đặt; offsetMs tính từ 0 giờ hôm nay ở Việt Nam. */
function insertOrder({ total, offsetMs = 0, status = 'Đã giao hàng', phone = '0970000001', quantity = 1, productId = 'sp-a', name = 'Sản phẩm A', voucher = '' }) {
  orderCounter += 1;
  const createdAt = new Date(todayStart() + offsetMs).toISOString().slice(0, 19).replace('T', ' ');
  withDb((db) => db.prepare(`
    INSERT INTO don_hang (ma_don_hang, ten_khach_hang, so_dien_thoai, dia_chi, phuong_thuc_thanh_toan, danh_sach_san_pham,
      tam_tinh, tien_giam, tong_tien, trang_thai, ngay_tao, ma_voucher)
    VALUES (?, 'Khách', ?, 'Huế', 'COD', ?, ?, 0, ?, ?, ?, ?)
  `).run(
    `NET9${String(orderCounter).padStart(7, '0')}`, phone,
    JSON.stringify([{ id: productId, name, price: total / quantity, quantity }]), total, total, status, createdAt, voucher,
  ));
}

const clearOrders = () => withDb((db) => db.exec('DELETE FROM don_hang'));
const report = async (range) => (await call('GET', `/admin/reports?range=${range}`, { token: adminToken })).data;

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-reports-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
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

test('báo cáo và danh sách khách hàng chỉ admin xem được; khoảng thời gian lạ bị từ chối', async () => {
  assert.equal((await call('GET', '/admin/reports?range=7d')).status, 401);
  assert.equal((await call('GET', '/admin/customers')).status, 401);
  assert.equal((await call('GET', '/admin/reports?range=la', { token: adminToken })).status, 400);
});

test('doanh thu: chỉ tính đơn đã giao, chia theo ngày Việt Nam, so với kỳ trước', async () => {
  clearOrders();
  insertOrder({ total: 1_000_000 }); // đúng 0 giờ hôm nay ở Việt Nam, vẫn là hôm qua theo UTC
  insertOrder({ total: 500_000, offsetMs: -1000 }); // 23:59:59 hôm qua
  insertOrder({ total: 300_000, status: 'Đã giao' }); // nhãn cũ
  insertOrder({ total: 9_000_000, status: 'Đã hủy' });
  insertOrder({ total: 8_000_000, status: 'Chờ xác nhận' });
  insertOrder({ total: 600_000, offsetMs: -7 * DAY_MS }); // kỳ trước

  const data = await report('7d');
  assert.equal(data.buckets.length, 7);
  assert.deepEqual(data.buckets.at(-1), { key: vnDay(Date.now()), revenue: 1_300_000, orders: 2 });
  assert.equal(data.buckets.at(-2).revenue, 500_000);
  assert.deepEqual(data.summary, { revenue: 1_800_000, deliveredOrders: 3, averageOrder: 600_000, newOrders: 5, cancelledOrders: 1 });
  assert.equal(data.previous.revenue, 600_000);
  assert.equal((await report('30d')).summary.revenue, 2_400_000);
});

test('doanh thu 12 tháng: đủ 12 cột liền nhau, tháng không có đơn bằng 0', async () => {
  clearOrders();
  insertOrder({ total: 1_000_000 });
  const { buckets, summary } = await report('12m');
  assert.equal(buckets.length, 12);
  assert.equal(new Set(buckets.map((b) => b.key)).size, 12);
  assert.deepEqual(buckets.map((b) => b.key), [...buckets.map((b) => b.key)].sort());
  assert.equal(buckets.at(-1).key, vnDay(Date.now()).slice(0, 7));
  assert.equal(buckets.at(-1).revenue, 1_000_000);
  assert.equal(buckets[0].revenue, 0);
  assert.equal(summary.revenue, 1_000_000);
});

test('không có đơn nào: báo cáo toàn số 0, không lỗi chia cho 0', async () => {
  clearOrders();
  const data = await report('30d');
  assert.equal(data.buckets.length, 30);
  assert.deepEqual(data.summary, { revenue: 0, deliveredOrders: 0, averageOrder: 0, newOrders: 0, cancelledOrders: 0 });
  assert.deepEqual(data.topProducts, []);
});

test('hàng bán chạy: cộng dồn theo sản phẩm từ đơn đã giao, nhiều nhất đứng đầu', async () => {
  clearOrders();
  insertOrder({ total: 2_000_000, quantity: 2, productId: 'sp-a', name: 'Sản phẩm A' });
  insertOrder({ total: 3_000_000, quantity: 3, productId: 'sp-a', name: 'Sản phẩm A' });
  insertOrder({ total: 9_000_000, quantity: 1, productId: 'sp-b', name: 'Sản phẩm B' });
  insertOrder({ total: 9_000_000, quantity: 9, productId: 'sp-c', name: 'Sản phẩm C', status: 'Đã hủy' });
  assert.deepEqual((await report('7d')).topProducts, [
    { productId: 'sp-a', name: 'Sản phẩm A', quantity: 5, revenue: 5_000_000 },
    { productId: 'sp-b', name: 'Sản phẩm B', quantity: 1, revenue: 9_000_000 },
  ]);
});

test('sắp hết hàng: liệt kê từng phiên bản còn ít, hết hàng đứng đầu, bỏ qua sản phẩm đang ẩn', async () => {
  withDb((db) => {
    const setStock = (id, stocks) => {
      const variants = JSON.parse(db.prepare('SELECT bien_the FROM san_pham WHERE id = ?').get(id).bien_the)
        .map((v, i) => ({ ...v, stock: stocks[i] ?? 50 }));
      db.prepare('UPDATE san_pham SET bien_the = ? WHERE id = ?').run(JSON.stringify(variants), id);
    };
    setStock(PHONE_ID, [3, 0]);
  });
  const mine = (await report('7d')).lowStock.filter((item) => item.productId === PHONE_ID);
  assert.deepEqual(mine.map((item) => item.stock), [0, 3]);
  assert.ok(mine.every((item) => item.variantName && item.name));

  withDb((db) => db.prepare("UPDATE san_pham SET trang_thai = 'inactive' WHERE id = ?").run(PHONE_ID));
  assert.equal((await report('7d')).lowStock.some((item) => item.productId === PHONE_ID), false);
  withDb((db) => db.prepare("UPDATE san_pham SET trang_thai = 'active' WHERE id = ?").run(PHONE_ID));
});

test('khách hàng: số đơn, tổng chi tiêu từ đơn đã giao, không trả mật khẩu', async () => {
  clearOrders();
  const phone = '0971000001';
  const email = 'than@example.com';
  await call('POST', '/auth/send-otp', { body: { email } });
  for (let i = 0; i < 20 && !otpLog.has(email); i += 1) await new Promise((r) => setTimeout(r, 25));
  await call('POST', '/auth/register', { body: { phone, fullName: 'Khách Thân Thiết', email, emailOtp: otpLog.get(email), password: 'abc12345' } });
  insertOrder({ phone, total: 2_000_000, offsetMs: -DAY_MS });
  insertOrder({ phone, total: 1_000_000 });
  insertOrder({ phone, total: 7_000_000, status: 'Đã hủy' });
  const { data } = await call('GET', '/admin/customers', { token: adminToken });
  const customer = data.find((c) => c.phone === phone);
  assert.equal(customer.name, 'Khách Thân Thiết');
  assert.equal(customer.email, 'than@example.com');
  assert.equal(customer.orderCount, 3);
  assert.equal(customer.cancelledCount, 1);
  assert.equal(customer.totalSpent, 3_000_000);
  assert.ok(customer.lastOrderAt);
  assert.equal(/scrypt|mat_khau|password/i.test(JSON.stringify(data)), false);
});

test('voucher: hết lượt thì không dùng được, đơn hủy trả lại lượt', async () => {
  clearOrders();
  const created = await call('POST', '/vouchers', { token: adminToken, body: { code: 'HAILUOT', discountType: 'fixed', value: 10000, maxUses: 2 } });
  assert.equal(created.data.maxUses, 2);
  const isValid = async () => (await call('POST', '/vouchers/validate', { body: { code: 'HAILUOT', subtotal: 1_000_000 } })).data;
  insertOrder({ total: 100_000, voucher: 'HAILUOT', status: 'Chờ xác nhận' });
  insertOrder({ total: 100_000, voucher: 'HAILUOT', status: 'Đã hủy' });
  assert.equal((await isValid()).valid, true);
  insertOrder({ total: 100_000, voucher: 'HAILUOT', status: 'Đã giao hàng' });
  const full = await isValid();
  assert.equal(full.valid, false);
  assert.match(full.message, /hết lượt/);

  const mine = (await call('GET', '/vouchers', { token: adminToken })).data.find((v) => v.code === 'HAILUOT');
  assert.equal(mine.usedCount, 2);
  // Khách không cần biết mã đã dùng bao nhiêu lượt
  await call('POST', '/vouchers', { token: adminToken, body: { code: 'CONLUOT', discountType: 'fixed', value: 10000, maxUses: 5 } });
  const shown = (await call('GET', '/vouchers')).data;
  assert.equal(shown.some((v) => v.code === 'HAILUOT'), false);
  assert.ok(shown.some((v) => v.code === 'CONLUOT'));
  const checked = (await call('POST', '/vouchers/validate', { body: { code: 'CONLUOT', subtotal: 1_000_000 } })).data.voucher;
  for (const voucher of [...shown, checked]) {
    assert.equal('usedCount' in voucher || 'maxUses' in voucher, false, voucher.code);
  }
  for (const maxUses of [-1, 1.5, 'abc']) {
    const res = await call('POST', '/vouchers', { token: adminToken, body: { code: 'SAI', discountType: 'fixed', value: 1000, maxUses } });
    assert.equal(res.status, 400, String(maxUses));
  }
});

test('voucher: không mở lại được đơn hủy khi mã đã hết lượt, còn lượt thì được', async () => {
  clearOrders();
  const voucher = 'MOTLUOT';
  const setLimit = (maxUses) => call('POST', '/vouchers', { token: adminToken, body: { code: voucher, discountType: 'fixed', value: 10000, maxUses } });
  await setLimit(1);
  insertOrder({ total: 100_000, voucher, status: 'Đã hủy' });
  const cancelledId = withDb((db) => db.prepare('SELECT ma_don_hang AS id FROM don_hang').get().id);
  withDb((db) => db.prepare("UPDATE don_hang SET danh_sach_san_pham = '[]' WHERE ma_don_hang = ?").run(cancelledId));
  insertOrder({ total: 100_000, voucher, status: 'Chờ xác nhận' });
  const reopen = () => call('PUT', `/orders/${cancelledId}/status`, { token: adminToken, body: { status: 'Chờ xác nhận' } });

  const refused = await reopen();
  assert.equal(refused.status, 409);
  assert.match(refused.data.message, /hết lượt/);

  await setLimit(2);
  assert.equal((await reopen()).status, 200);
});
