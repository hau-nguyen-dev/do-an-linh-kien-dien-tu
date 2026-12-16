// Kiểm thử tài khoản khách hàng: hồ sơ, đổi mật khẩu, sổ địa chỉ nhận hàng.
// Chạy: node --test tools/test_account.mjs  (dùng bản sao seed.sqlite trong thư mục tạm)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5062; // khác cổng của các file test khác; fetch chặn cổng 5060 và 5061
const BASE = `http://127.0.0.1:${PORT}/api`;
const PASSWORD = 'abc12345';
const HOME = { recipientName: 'Nguyễn Văn Nhà', phone: '0912345678', city: 'Huế', ward: 'Phường Thuận Hóa', address: '12 Lê Lợi' };
const OFFICE = { recipientName: 'Nguyễn Văn Công Ty', phone: '0987654321', city: 'Đà Nẵng', ward: 'Phường Hải Châu', address: '50 Bạch Đằng' };
const MAX_ADDRESSES = 10;

let server;
let tmpDir;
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

async function newCustomer(extra = {}) {
  customerCounter += 1;
  const phone = `09400000${String(customerCounter).padStart(2, '0')}`;
  const email = extra.email ?? `khach.acc.${customerCounter}@example.com`;
  const otpRes = await call('POST', '/auth/send-otp', { body: { email } });
  assert.equal(otpRes.status, 200, JSON.stringify(otpRes.data));
  const emailOtp = await readOtpFor(email);
  const res = await call('POST', '/auth/register', { body: { phone, fullName: 'Khach Tai Khoan', password: PASSWORD, email, emailOtp, ...extra } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { phone, token: res.data.token, user: res.data.user };
}

const listAddresses = async (token) => (await call('GET', '/addresses', { token })).data;
const addAddress = (token, body) => call('POST', '/addresses', { token, body });
const defaultsOf = (addresses) => addresses.filter((a) => a.isDefault).map((a) => a.id);

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-account-'));
  const dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
      SMTP_USER: '', SMTP_PASS: '', RESEND_API_KEY: '',
      PORT: String(PORT), DB_PATH: dbFile,
      ADMIN_USERNAME: 'testadmin', ADMIN_PASSWORD: 'Matkhau-Test-123', ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  watchOtpStdout(server);
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* server chưa sẵn sàng */ }
    await new Promise((r) => setTimeout(r, 200));
  }
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited; // Windows giữ khóa file SQLite đến khi tiến trình thoát hẳn
  }
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

// ---------------------------------------------------------------- hồ sơ

test('đăng ký bắt buộc email đã xác thực OTP, không tự đặt email giả', async () => {
  const customer = await newCustomer({ email: 'khach@example.com' });
  assert.equal(customer.user.email, 'khach@example.com');
  assert.equal(customer.user.emailVerified, true);
});

test('hồ sơ: đổi tên, đổi email qua OTP; từ chối xóa email đã xác thực, email sai hoặc tên trống', async () => {
  const { token } = await newCustomer({ email: 'cu@example.com' });
  const update = (body) => call('PUT', '/auth/profile', { token, body });
  const renamed = await update({ fullName: 'Tên Mới' });
  assert.equal(renamed.data.user.name, 'Tên Mới');
  assert.equal(renamed.data.user.email, 'cu@example.com', 'không gửi email thì giữ nguyên');
  assert.equal((await update({ email: '' })).status, 400);
  assert.equal((await update({ email: 'sai-dinh-dang' })).status, 400);
  assert.equal((await update({ email: 'moi@example.com' })).status, 400);
  assert.equal((await call('POST', '/auth/verify-email/send-otp', { token, body: { email: 'moi@example.com' } })).status, 200);
  const otp = await readOtpFor('moi@example.com');
  const updated = await update({ email: 'moi@example.com', emailOtp: otp });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.user.email, 'moi@example.com');
  assert.equal(updated.data.user.emailVerified, true);
  assert.equal((await update({ fullName: '   ' })).status, 400);
});

test('đổi mật khẩu: sai mật khẩu hiện tại trả 400 (không phải 401 để web không tự đăng xuất)', async () => {
  const { phone, token } = await newCustomer();
  const change = (currentPassword, password) => call('PUT', '/auth/profile', { token, body: { currentPassword, password } });
  assert.equal((await change('sai-mat-khau', 'matkhau-moi-1')).status, 400);
  assert.equal((await change(PASSWORD, 'ngan')).status, 400);
  assert.equal((await change(PASSWORD, 'matkhau-moi-1')).status, 200);
  assert.equal((await call('POST', '/auth/login', { body: { phone, password: 'matkhau-moi-1' } })).status, 200);
});

test('đổi mật khẩu: phiên cũ ở thiết bị khác hết hiệu lực, thiết bị vừa đổi nhận token mới', async () => {
  const { phone, token } = await newCustomer();
  const otherDevice = (await call('POST', '/auth/login', { body: { phone, password: PASSWORD } })).data.token;
  assert.equal((await call('GET', '/auth/me', { token: otherDevice })).status, 200);

  const changed = await call('PUT', '/auth/profile', { token, body: { currentPassword: PASSWORD, password: 'matkhau-moi-1' } });
  assert.equal(changed.status, 200);
  assert.equal((await call('GET', '/auth/me', { token: otherDevice })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: changed.data.token })).status, 200);
});

test('đổi tên không đổi mật khẩu: phiên đang dùng vẫn còn hiệu lực', async () => {
  const { token } = await newCustomer();
  const renamed = await call('PUT', '/auth/profile', { token, body: { fullName: 'Tên Khác' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.token, undefined);
  assert.equal((await call('GET', '/auth/me', { token })).status, 200);
});

// ---------------------------------------------------------------- sổ địa chỉ

test('sổ địa chỉ: cần đăng nhập; địa chỉ đầu tiên tự là mặc định', async () => {
  assert.equal((await call('GET', '/addresses')).status, 401);
  assert.equal((await call('POST', '/addresses', { body: HOME })).status, 401);

  const { token } = await newCustomer();
  assert.deepEqual(await listAddresses(token), []);
  const home = await addAddress(token, HOME);
  assert.equal(home.status, 201, JSON.stringify(home.data));
  const { id, isDefault, ...fields } = home.data;
  assert.ok(id);
  assert.equal(isDefault, true);
  assert.deepEqual(fields, HOME);
  assert.equal((await addAddress(token, OFFICE)).data.isDefault, false);
});

test('sổ địa chỉ: luôn có đúng một địa chỉ mặc định khi thêm, sửa, xóa', async () => {
  const { token } = await newCustomer();
  const home = (await addAddress(token, HOME)).data;
  const office = (await addAddress(token, { ...OFFICE, isDefault: true })).data;
  assert.deepEqual(defaultsOf(await listAddresses(token)), [office.id]);
  assert.equal((await listAddresses(token))[0].id, office.id, 'địa chỉ mặc định đứng đầu');

  const edited = await call('PUT', `/addresses/${home.id}`, { token, body: { ...HOME, address: '99 Hùng Vương', isDefault: true } });
  assert.equal(edited.data.address, '99 Hùng Vương');
  assert.deepEqual(defaultsOf(await listAddresses(token)), [home.id]);

  // Không thể bỏ mặc định mà không chọn địa chỉ khác
  await call('PUT', `/addresses/${home.id}`, { token, body: { ...HOME, isDefault: false } });
  assert.deepEqual(defaultsOf(await listAddresses(token)), [home.id]);

  assert.equal((await call('DELETE', `/addresses/${home.id}`, { token })).status, 200);
  assert.deepEqual(defaultsOf(await listAddresses(token)), [office.id]);
});

test('sổ địa chỉ: không xem, sửa, xóa được địa chỉ của người khác', async () => {
  const owner = await newCustomer();
  const stranger = await newCustomer();
  const { id } = (await addAddress(owner.token, HOME)).data;
  assert.deepEqual(await listAddresses(stranger.token), []);
  assert.equal((await call('PUT', `/addresses/${id}`, { token: stranger.token, body: OFFICE })).status, 404);
  assert.equal((await call('DELETE', `/addresses/${id}`, { token: stranger.token })).status, 404);
  const [kept] = await listAddresses(owner.token);
  assert.equal(kept.address, HOME.address);
});

test('sổ địa chỉ: từ chối khi thiếu thông tin, sai SĐT, tỉnh/thành lạ hoặc vượt số lượng', async () => {
  const { token } = await newCustomer();
  for (const bad of [{ recipientName: ' ' }, { phone: 'abc' }, { ward: '' }, { address: '' }, { city: '' }, { city: 'Tỉnh Không Có' }]) {
    const res = await addAddress(token, { ...HOME, ...bad });
    assert.equal(res.status, 400, JSON.stringify(bad));
    assert.ok(res.data.message);
  }
  for (let i = 0; i < MAX_ADDRESSES; i += 1) assert.equal((await addAddress(token, HOME)).status, 201);
  assert.equal((await addAddress(token, HOME)).status, 409);
});

test('danh sách tỉnh/thành: đủ 34 đơn vị, có Huế', async () => {
  const provinces = (await call('GET', '/addresses/provinces')).data;
  assert.equal(new Set(provinces).size, 34);
  assert.ok(provinces.includes('Huế'));
});
