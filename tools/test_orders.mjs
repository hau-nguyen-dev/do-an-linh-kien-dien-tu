// Kiểm thử luồng đặt hàng: giá theo biến thể, tồn kho, voucher, phí ship, địa chỉ nhận hàng, hủy đơn.
// Chạy: node --test tools/test_orders.mjs  (dùng bản sao seed.sqlite trong thư mục tạm)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5059; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };
const PHONE_ID = 'apple-iphone-17-pro'; // 9 biến thể, giá từ 33,49 đến 45,49 triệu
const ADDRESS = { address: '12 Lê Lợi', district: 'Quận Thuận Hóa', city: 'Huế' };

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

// Mỗi khách một số điện thoại vì server giới hạn 1 đơn / 15 giây / tài khoản
async function newCustomer() {
  customerCounter += 1;
  const phone = `09300000${String(customerCounter).padStart(2, '0')}`;
  const email = `orders.${customerCounter}@example.com`;
  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  const emailOtp = await readOtpFor(email);
  const res = await call('POST', '/auth/register', { body: { phone, fullName: 'Khach Dat Hang', email, emailOtp, password: 'abc12345' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { phone, token: res.data.token };
}

const getProduct = async (id = PHONE_ID) => (await call('GET', `/products/${id}`)).data;
const variantOf = (product, id) => product.variants.find((v) => v.id === id);
const byPrice = (product) => product.variants.filter((v) => v.stock > 0).sort((a, b) => a.price - b.price);

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 3000'); // server ghi nhật ký email ở chế độ nền
  try { return fn(db); } finally { db.close(); }
}

function placeOrder(customer, { items, total, ...rest }) {
  return call('POST', '/orders', { token: customer.token, body: { paymentMethod: 'cod', ...ADDRESS, items, total, ...rest } });
}

async function placeOneItemOrder({ quantity = 1, ...rest } = {}) {
  const product = await getProduct();
  const variant = byPrice(product)[0];
  const customer = await newCustomer();
  const res = await placeOrder(customer, {
    items: [{ id: product.id, variantId: variant.id, quantity }], total: variant.price * quantity, ...rest,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { order: res.data, customer, variantId: variant.id, stockBefore: variant.stock, totalBefore: product.stock };
}

const stockOf = async (variantId) => variantOf(await getProduct(), variantId).stock;

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-orders-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  // Kho dồi dào để các test không ảnh hưởng nhau
  withDb((db) => {
    const row = db.prepare('SELECT bien_the FROM san_pham WHERE id = ?').get(PHONE_ID);
    const variants = JSON.parse(row.bien_the).map((v) => ({ ...v, stock: 60 }));
    db.prepare('UPDATE san_pham SET bien_the = ?, ton_kho = ? WHERE id = ?').run(JSON.stringify(variants), variants.length * 60, PHONE_ID);
  });
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
      SMTP_USER: '', SMTP_PASS: '', RESEND_API_KEY: '',
      PORT: String(PORT), DB_PATH: dbFile, ORDER_EXPIRY_SWEEP_MS: '200',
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

// ---------------------------------------------------------------- giá

test('giá: không mua được phiên bản đắt với giá phiên bản rẻ', async () => {
  const variants = byPrice(await getProduct());
  const cheap = variants[0];
  const expensive = variants.at(-1);
  assert.ok(expensive.price > cheap.price);
  const res = await placeOrder(await newCustomer(), {
    items: [{ id: PHONE_ID, variantId: expensive.id, price: cheap.price, quantity: 1 }], total: cheap.price,
  });
  assert.equal(res.status, 400);
});

test('giá: đơn lưu giá, tên, phiên bản theo CSDL, bỏ qua dữ liệu khách gửi', async () => {
  const product = await getProduct();
  const expensive = byPrice(product).at(-1);
  const res = await placeOrder(await newCustomer(), {
    items: [{ id: PHONE_ID, variantId: expensive.id, name: 'Tên giả', price: 1, quantity: 1 }], total: expensive.price, subtotal: 1,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.total, expensive.price);
  assert.equal(res.data.subtotal, expensive.price);
  const [line] = res.data.items;
  assert.equal(line.price, expensive.price);
  assert.equal(line.name, product.name);
  assert.equal(line.variantName, expensive.name);
});

test('giá: giỏ hàng cũ (chưa có variantId) vẫn khớp được phiên bản theo tên lựa chọn', async () => {
  const variant = byPrice(await getProduct()).at(-1);
  const res = await placeOrder(await newCustomer(), {
    items: [{ id: PHONE_ID, selectedColor: variant.options[0], selectedStorage: variant.options[1], quantity: 1 }], total: variant.price,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.items[0].variantId, variant.id);
});

test('sản phẩm: từ chối khi thiếu phiên bản, phiên bản lạ, sản phẩm đã ẩn hoặc giỏ hàng sai định dạng', async () => {
  const product = await getProduct();
  const customer = await newCustomer();
  const hidden = (await call('GET', '/products')).data.find((p) => p.status !== 'active');
  const attempts = [
    [{ id: PHONE_ID, price: product.price, quantity: 1 }],
    [{ id: PHONE_ID, variantId: 'khong-co', price: product.price, quantity: 1 }],
    [{ id: hidden.id, variantId: hidden.variants[0].id, price: hidden.variants[0].price, quantity: 1 }],
    [{ id: PHONE_ID, variantId: product.variants[0].id, quantity: 0 }],
    [{ id: PHONE_ID, variantId: product.variants[0].id, quantity: 1.5 }],
    [null],
    [],
    'khong-phai-mang',
  ];
  for (const items of attempts) {
    const total = items?.[0]?.id === hidden.id ? hidden.variants[0].price : product.price;
    const res = await placeOrder(customer, { items, total });
    assert.equal(res.status, 400, `${JSON.stringify(items)} -> ${res.status}`);
    assert.ok(res.data.message);
  }
});

// ---------------------------------------------------------------- tồn kho

test('tồn kho: đặt hàng trừ kho của phiên bản và tổng kho sản phẩm', async () => {
  const { variantId, stockBefore, totalBefore } = await placeOneItemOrder({ quantity: 2 });
  const product = await getProduct();
  assert.equal(variantOf(product, variantId).stock, stockBefore - 2);
  assert.equal(product.stock, totalBefore - 2);
});

test('tồn kho: không đặt quá số còn lại, kể cả khi chia thành nhiều dòng; kho không đổi khi bị từ chối', async () => {
  const product = await getProduct();
  const variant = byPrice(product).at(-1);
  const customer = await newCustomer();
  const tooMany = variant.stock + 1;
  const single = await placeOrder(customer, {
    items: [{ id: PHONE_ID, variantId: variant.id, quantity: tooMany }], total: variant.price * tooMany,
  });
  assert.equal(single.status, 409);
  const split = await placeOrder(customer, {
    items: [{ id: PHONE_ID, variantId: variant.id, quantity: variant.stock }, { id: PHONE_ID, variantId: variant.id, quantity: 1 }],
    total: variant.price * tooMany,
  });
  assert.equal(split.status, 409);
  assert.equal(await stockOf(variant.id), variant.stock);
});

// ---------------------------------------------------------------- hủy đơn

test('khách hủy đơn: chỉ chủ đơn hủy được, kho được hoàn đúng một lần', async () => {
  const { order, customer, variantId, stockBefore } = await placeOneItemOrder();
  assert.equal(order.canCancel, true);
  const url = `/orders/${order.orderId}/cancel`;
  assert.equal((await call('POST', url, { body: { reason: 'x' } })).status, 401);
  assert.equal((await call('POST', url, { token: (await newCustomer()).token, body: {} })).status, 404);
  assert.equal(await stockOf(variantId), stockBefore - 1);

  const ok = await call('POST', url, { token: customer.token, body: { reason: 'Đổi ý' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.status, 'Đã hủy');
  assert.equal(ok.data.cancelReason, 'Đổi ý');
  assert.equal(ok.data.canCancel, false);
  assert.equal(await stockOf(variantId), stockBefore);

  assert.equal((await call('POST', url, { token: customer.token, body: {} })).status, 409);
  assert.equal(await stockOf(variantId), stockBefore);
});

test('khách không tự hủy được đơn cửa hàng đã xử lý hoặc đã thanh toán', async () => {
  const processing = await placeOneItemOrder();
  await call('PUT', `/orders/${processing.order.orderId}/status`, { token: adminToken, body: { status: 'processing' } });
  assert.equal((await call('POST', `/orders/${processing.order.orderId}/cancel`, { token: processing.customer.token, body: {} })).status, 409);

  const paid = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  await call('POST', `/payment/orders/${paid.order.orderId}/confirm`, { token: adminToken });
  withDb((db) => db.prepare("UPDATE don_hang SET trang_thai = 'Chờ xác nhận' WHERE ma_don_hang = ?").run(paid.order.orderId));
  assert.equal((await call('POST', `/orders/${paid.order.orderId}/cancel`, { token: paid.customer.token, body: {} })).status, 409);
});

test('admin: hủy hoàn kho một lần, mở lại đơn thì trừ kho lại, đơn đã hủy không xác nhận thanh toán được', async () => {
  const { order, variantId, stockBefore } = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  const setStatus = (status) => call('PUT', `/orders/${order.orderId}/status`, { token: adminToken, body: { status } });

  assert.equal((await setStatus('cancelled')).data.status, 'Đã hủy');
  await setStatus('cancelled');
  assert.equal(await stockOf(variantId), stockBefore);
  assert.equal((await call('POST', `/payment/orders/${order.orderId}/confirm`, { token: adminToken })).status, 409);

  assert.equal((await setStatus('pending')).status, 200);
  assert.equal(await stockOf(variantId), stockBefore - 1);
  assert.equal((await setStatus('trang-thai-la')).status, 400);
});

test('admin: xóa đơn chưa giao thì hoàn kho, xóa đơn đã giao thì không', async () => {
  const pending = await placeOneItemOrder();
  await call('DELETE', `/orders/${pending.order.orderId}`, { token: adminToken });
  assert.equal(await stockOf(pending.variantId), pending.stockBefore);

  const delivered = await placeOneItemOrder();
  await call('PUT', `/orders/${delivered.order.orderId}/status`, { token: adminToken, body: { status: 'delivered' } });
  await call('DELETE', `/orders/${delivered.order.orderId}`, { token: adminToken });
  assert.equal(await stockOf(delivered.variantId), delivered.stockBefore - 1);
});

test('đơn tạo trước khi có trừ kho: hủy không cộng khống tồn kho', async () => {
  const { order, customer, variantId, stockBefore } = await placeOneItemOrder();
  withDb((db) => db.prepare('UPDATE don_hang SET da_tru_kho = 0 WHERE ma_don_hang = ?').run(order.orderId));
  assert.equal((await call('POST', `/orders/${order.orderId}/cancel`, { token: customer.token, body: {} })).status, 200);
  assert.equal(await stockOf(variantId), stockBefore - 1);
});

test('khách không tự hủy được đơn cũ đã hoàn thành hoặc có trạng thái lạ', async () => {
  for (const label of ['Đã hoàn thành', 'Trạng thái không rõ']) {
    const { order, customer } = await placeOneItemOrder();
    withDb((db) => db.prepare('UPDATE don_hang SET trang_thai = ? WHERE ma_don_hang = ?').run(label, order.orderId));
    const view = (await call('GET', `/orders/${order.orderId}`, { token: customer.token })).data;
    assert.equal(view.canCancel, false, label);
    assert.equal((await call('POST', `/orders/${order.orderId}/cancel`, { token: customer.token, body: {} })).status, 409, label);
  }
});

// ---------------------------------------------------------------- quá hạn thanh toán QR

const HOUR_MS = 60 * 60_000;
const SWEEP_WAIT_MS = 800; // server test quét mỗi 200ms
const waitForSweep = () => new Promise((r) => setTimeout(r, SWEEP_WAIT_MS));
const expirePayment = (orderId, extra = '') => withDb((db) => db
  .prepare(`UPDATE don_hang SET han_thanh_toan = ?${extra} WHERE ma_don_hang = ?`)
  .run(new Date(Date.now() - HOUR_MS).toISOString(), orderId));
const statusOf = async (orderId) => (await call('GET', `/orders/${orderId}`, { token: adminToken })).data;

test('quá hạn: đơn QR chưa trả tiền tự hủy và hoàn kho, đơn còn hạn giữ nguyên', async () => {
  const fresh = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  const late = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  // QR thủ công phải chờ admin đối chiếu sao kê nên có 24 giờ
  const hoursLeft = (Date.parse(fresh.order.paymentDeadline) - Date.now()) / HOUR_MS;
  assert.ok(hoursLeft > 23 && hoursLeft <= 24, `còn ${hoursLeft} giờ`);

  expirePayment(late.order.orderId);
  await waitForSweep();
  const cancelled = await statusOf(late.order.orderId);
  assert.equal(cancelled.statusCode, 'cancelled');
  assert.match(cancelled.cancelReason, /quá hạn thanh toán/i);
  assert.equal((await statusOf(fresh.order.orderId)).statusCode, 'pending_qr');
  assert.equal(await stockOf(late.variantId), late.stockBefore);
});

test('quá hạn: không đụng đơn COD, đơn đã trả tiền, đơn có giao dịch cần đối soát', async () => {
  const cod = await placeOneItemOrder();
  assert.equal(cod.order.paymentDeadline, null);
  const paid = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  const flagged = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  expirePayment(paid.order.orderId, ', da_thanh_toan = 1');
  expirePayment(flagged.order.orderId, ", payos_canh_bao = 'Nhận thiếu tiền'");
  await waitForSweep();
  for (const { order } of [cod, paid, flagged]) {
    assert.notEqual((await statusOf(order.orderId)).statusCode, 'cancelled', order.orderId);
  }
});

test('quá hạn: admin mở lại đơn thì đơn không bị tự hủy lần nữa', async () => {
  const { order } = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  expirePayment(order.orderId);
  await waitForSweep();
  await call('PUT', `/orders/${order.orderId}/status`, { token: adminToken, body: { status: 'pending_qr' } });
  await waitForSweep();
  assert.equal((await statusOf(order.orderId)).statusCode, 'pending_qr');
});

test('quá hạn: admin chuyển đơn đang xử lý về chờ thanh toán thì đơn không bị tự hủy', async () => {
  const { order } = await placeOneItemOrder({ paymentMethod: 'vietqr' });
  withDb((db) => db.prepare("UPDATE don_hang SET trang_thai = 'Đang xử lý' WHERE ma_don_hang = ?").run(order.orderId));
  expirePayment(order.orderId);
  await call('PUT', `/orders/${order.orderId}/status`, { token: adminToken, body: { status: 'pending_qr' } });
  await waitForSweep();
  assert.equal((await statusOf(order.orderId)).statusCode, 'pending_qr');
});

// ---------------------------------------------------------------- voucher & phí ship

test('voucher: đơn gửi mã thì được giảm, mã sai hoặc tự trừ tiền không kèm mã thì bị từ chối', async () => {
  const variant = byPrice(await getProduct())[0];
  const items = [{ id: PHONE_ID, variantId: variant.id, quantity: 1 }];
  const customer = await newCustomer();
  assert.equal((await placeOrder(customer, { items, total: variant.price - 200000 })).status, 400);
  assert.equal((await placeOrder(customer, { items, total: variant.price, voucherCode: 'KHONGCO' })).status, 400);

  const ok = await placeOrder(customer, { items, total: variant.price - 200000, voucherCode: 'netnew' });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.discount, 200000);
  assert.equal(ok.data.voucherCode, 'NETNEW');
});

test('voucher khách mới: không dùng lại khi đã có đơn, dùng lại được nếu đơn trước đã hủy', async () => {
  const variant = byPrice(await getProduct())[0];
  const items = [{ id: PHONE_ID, variantId: variant.id, quantity: 1 }];
  const { order, customer } = await placeOneItemOrder();
  // Lùi giờ đơn đầu để không vướng giới hạn 15 giây
  withDb((db) => db.prepare("UPDATE don_hang SET ngay_tao = datetime('now', '-1 hour') WHERE ma_don_hang = ?").run(order.orderId));

  const body = { code: 'NETNEW', subtotal: variant.price };
  assert.equal((await call('POST', '/vouchers/validate', { token: customer.token, body })).data.valid, false);
  const again = await placeOrder(customer, { items, total: variant.price - 200000, voucherCode: 'NETNEW' });
  assert.equal(again.status, 400);

  await call('POST', `/orders/${order.orderId}/cancel`, { token: customer.token, body: {} });
  assert.equal((await call('POST', '/vouchers/validate', { token: customer.token, body })).data.valid, true);
});

test('voucher phần trăm có mức giảm tối đa, áp dụng giống nhau khi kiểm tra và khi đặt hàng', async () => {
  const variant = byPrice(await getProduct())[0];
  assert.ok(variant.price * 0.05 > 1_000_000);
  const check = await call('POST', '/vouchers/validate', { body: { code: 'NETVIP', subtotal: variant.price } });
  assert.equal(check.data.discount, 1_000_000);
  const ok = await placeOrder(await newCustomer(), {
    items: [{ id: PHONE_ID, variantId: variant.id, quantity: 1 }], total: variant.price - 1_000_000, voucherCode: 'NETVIP',
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
});

test('phí ship do server tính; mã freeship chỉ trừ vào phí ship', async () => {
  const variant = byPrice(await getProduct())[0];
  const items = [{ id: PHONE_ID, variantId: variant.id, quantity: 1 }];
  const customer = await newCustomer();
  const noFee = await placeOrder(customer, { items, total: variant.price, shippingMethod: 'instant', shippingFee: 0 });
  assert.equal(noFee.status, 400);
  assert.equal((await placeOrder(customer, { items, total: variant.price, shippingMethod: 'la' })).status, 400);
  const withFee = await placeOrder(customer, { items, total: variant.price + 30000, shippingMethod: 'instant' });
  assert.equal(withFee.status, 201, JSON.stringify(withFee.data));
  assert.equal(withFee.data.shippingFee, 30000);

  const free = await placeOrder(await newCustomer(), { items, total: variant.price, shippingMethod: 'instant', voucherCode: 'FREESHIP' });
  assert.equal(free.status, 201, JSON.stringify(free.data));
  assert.equal(free.data.discount, 30000);

  const useless = await call('POST', '/vouchers/validate', { body: { code: 'FREESHIP', subtotal: variant.price, shippingFee: 0 } });
  assert.equal(useless.data.valid, false);
});

test('admin tạo voucher: loại "freeship" không trừ vào tiền hàng, lưu được mức tối đa và điều kiện khách mới', async () => {
  const create = (body) => call('POST', '/vouchers', { token: adminToken, body });
  await create({ code: 'SHIP0', discountType: 'freeship', value: 50000 });
  const check = await call('POST', '/vouchers/validate', { body: { code: 'SHIP0', subtotal: 1_000_000, shippingFee: 30000 } });
  assert.equal(check.data.discount, 30000);

  await create({ code: 'MAX50', discountType: 'percent', value: 10, maxDiscount: 50000, newCustomerOnly: true });
  const saved = (await call('GET', '/vouchers')).data.find((v) => v.code === 'MAX50');
  assert.equal(saved.maxDiscount, 50000);
  assert.equal(saved.newCustomerOnly, true);
  assert.equal((await call('POST', '/vouchers/validate', { body: { code: 'MAX50', subtotal: 5_000_000 } })).data.discount, 50000);
});

// ---------------------------------------------------------------- địa chỉ & người nhận

test('giao hàng: lưu đủ địa chỉ và người nhận, đơn vẫn thuộc tài khoản đặt hàng', async () => {
  const { order, customer } = await placeOneItemOrder({ customerName: 'Nguyễn Người Nhận', phone: '0987654321' });
  assert.equal(order.address, '12 Lê Lợi, Quận Thuận Hóa, Huế');
  assert.equal(order.customer.fullName, 'Nguyễn Người Nhận');
  assert.equal(order.customer.phone, '0987654321');
  assert.equal(order.recipientPhone, '0987654321');
  const mine = await call('GET', `/orders?phone=${customer.phone}`, { token: customer.token });
  assert.ok(mine.data.some((o) => o.orderId === order.orderId));
});

test('thanh toán: chỉ nhận COD và VietQR', async () => {
  const variant = byPrice(await getProduct())[0];
  const customer = await newCustomer();
  for (const paymentMethod of ['card', 'momo', 'la']) {
    const res = await placeOrder(customer, { items: [{ id: PHONE_ID, variantId: variant.id, quantity: 1 }], total: variant.price, paymentMethod });
    assert.equal(res.status, 400, paymentMethod);
  }
});

test('giao hàng: nhận phường/xã theo địa giới mới', async () => {
  const { order } = await placeOneItemOrder({ district: undefined, ward: 'Phường Thuận Hóa' });
  assert.equal(order.address, '12 Lê Lợi, Phường Thuận Hóa, Huế');
});

test('giao hàng: thiếu địa chỉ, quận/huyện, tỉnh/thành hoặc SĐT sai thì từ chối', async () => {
  const variant = byPrice(await getProduct())[0];
  const customer = await newCustomer();
  for (const missing of [{ address: '' }, { district: ' ' }, { city: undefined }, { phone: 'abc' }]) {
    const res = await placeOrder(customer, {
      items: [{ id: PHONE_ID, variantId: variant.id, price: variant.price, quantity: 1 }], total: variant.price, ...missing,
    });
    assert.equal(res.status, 400, JSON.stringify(missing));
  }
});

// ---------------------------------------------------------------- admin sửa sản phẩm

const stockBaseOf = (product) => ({ total: product.stock, variants: product.variants.map(({ name, stock }) => ({ name, stock })) });
// Form admin tạo lại mã phiên bản mỗi lần lưu
let formSaves = 0;
const formVariants = (product) => {
  formSaves += 1;
  return product.variants.map((v, i) => ({ ...v, id: `comb_${formSaves}_${i}` }));
};
const saveProduct = (id, body) => call('PUT', `/products/${id}`, { token: adminToken, body });

test('admin lưu sản phẩm: đơn đặt trong lúc mở form không bị ghi đè tồn kho, phần admin sửa vẫn được cộng', async () => {
  const opened = await getProduct();
  const { variantId } = await placeOneItemOrder({ quantity: 2 });
  const sold = variantOf(opened, variantId);
  const other = opened.variants.find((v) => v.id !== variantId);

  const variants = formVariants(opened).map((v) => (v.name === other.name ? { ...v, stock: v.stock + 5 } : v));
  const res = await saveProduct(PHONE_ID, { ...opened, variants, stockBase: stockBaseOf(opened) });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const stockByName = (name) => res.data.variants.find((v) => v.name === name).stock;
  assert.equal(stockByName(sold.name), sold.stock - 2);
  assert.equal(stockByName(other.name), other.stock + 5);
  assert.equal(res.data.stock, opened.stock - 2 + 5);
  assert.equal(res.data.stockBase, undefined);
});

test('admin lưu sản phẩm không có phiên bản: chỉ cộng phần chênh lệch, kho không âm', async () => {
  const created = await call('POST', '/products', { token: adminToken, body: { id: 'p_kho', name: 'Cáp thử', price: 1000, stock: 40 } });
  assert.equal(created.status, 201);
  withDb((db) => db.prepare("UPDATE san_pham SET ton_kho = 39 WHERE id = 'p_kho'").run());
  const save = async (stock, total) => (await saveProduct('p_kho', { stock, stockBase: { total, variants: [] } })).data.stock;
  assert.equal(await save(40, 40), 39);
  assert.equal(await save(50, 39), 50);
  assert.equal(await save(0, 60), 0);
  assert.equal((await saveProduct('p_kho', { status: 'inactive' })).data.stock, 0);
});

test('admin tạo hoặc sửa sản phẩm: từ chối giá, tồn kho âm hoặc không phải số', async () => {
  const invalid = [
    { price: -5 }, { price: 'abc' }, { price: '' }, { originalPrice: -1 }, { stock: -1 }, { stock: 1.5 },
    { variants: [{ name: 'A', price: -1 }] }, { variants: [{ name: 'A', stock: 'x' }] }, { variants: 'x' },
  ];
  for (const body of invalid) {
    assert.equal((await call('POST', '/products', { token: adminToken, body: { name: 'Sai', price: 1000, ...body } })).status, 400, JSON.stringify(body));
    assert.equal((await saveProduct(PHONE_ID, body)).status, 400, JSON.stringify(body));
  }
});

test('admin lưu sản phẩm: phiên bản giữ nguyên mã nên hủy đơn đặt trước đó vẫn hoàn kho', async () => {
  const { order, variantId, stockBefore, totalBefore } = await placeOneItemOrder();
  const opened = await getProduct();
  const saved = await saveProduct(PHONE_ID, { ...opened, variants: formVariants(opened), stockBase: stockBaseOf(opened) });
  assert.deepEqual(saved.data.variants.map((v) => v.id), opened.variants.map((v) => v.id));

  await call('PUT', `/orders/${order.orderId}/status`, { token: adminToken, body: { status: 'cancelled' } });
  assert.equal(await stockOf(variantId), stockBefore);
  assert.equal((await getProduct()).stock, totalBefore);
});

test('mã phiên bản đã bị đổi từ trước: hủy đơn vẫn hoàn kho, giỏ hàng cũ vẫn đặt được', async () => {
  const { order, variantId, stockBefore } = await placeOneItemOrder();
  const { name } = variantOf(await getProduct(), variantId);
  const setVariants = (change) => withDb((db) => {
    const variants = JSON.parse(db.prepare('SELECT bien_the FROM san_pham WHERE id = ?').get(PHONE_ID).bien_the).map(change);
    db.prepare('UPDATE san_pham SET bien_the = ? WHERE id = ?').run(JSON.stringify(variants), PHONE_ID);
  });
  const originalIds = new Map((await getProduct()).variants.map((v) => [v.name, v.id]));
  setVariants((v, i) => ({ ...v, id: `ma_da_doi_${i}` }));
  try {
    await call('PUT', `/orders/${order.orderId}/status`, { token: adminToken, body: { status: 'cancelled' } });
    const variant = (await getProduct()).variants.find((v) => v.name === name);
    assert.equal(variant.stock, stockBefore);

    const [selectedColor, selectedStorage] = variant.options;
    const res = await placeOrder(await newCustomer(), {
      items: [{ id: PHONE_ID, variantId, selectedColor, selectedStorage, quantity: 1 }], total: variant.price,
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.items[0].variantId, variant.id);
  } finally {
    setVariants((v) => ({ ...v, id: originalIds.get(v.name) }));
  }
});

test('admin đổi tên phiên bản: mã mới không trùng mã phiên bản đang giữ', async () => {
  const created = await call('POST', '/products', {
    token: adminToken, body: { id: 'p_ma', name: 'Ốp thử', price: 1000, variants: [{ id: 'a', name: 'Đỏ', stock: 1 }] },
  });
  assert.equal(created.status, 201);
  const variants = [{ id: 'a', name: 'Xanh', stock: 2 }, { id: 'b', name: 'Đỏ', stock: 1 }];
  const { data } = await saveProduct('p_ma', { variants });
  assert.equal(data.variants[1].id, 'a');
  assert.equal(new Set(data.variants.map((v) => v.id)).size, 2);
  assert.equal((await saveProduct('p_ma', { variants: [null] })).status, 400);
});
