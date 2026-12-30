// Kiểm thử xác thực Email OTP (bao gồm giao thức SMTP thật qua mock TCP server),
// đổi email trong hồ sơ và luồng Quên mật khẩu.
// Chạy: node --test tools/test_email_otp.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5068;
const SMTP_PORT = 5069;
const BASE = `http://127.0.0.1:${PORT}/api`;

let server;
let smtpServer;
let tmpDir;
let dbFile;
const sentEmails = [];
const rejectedRecipients = new Set(); // máy chủ email giả từ chối các địa chỉ này

function startMockSmtpServer() {
  return new Promise((resolve) => {
    const srv = net.createServer((socket) => {
      let buf = '';
      let state = 'cmd';
      let currentMail = { to: '', raw: '' };

      socket.write('220 mock.smtp.local ESMTP ready\r\n');
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        while (true) {
          if (state === 'data') {
            const endIdx = buf.indexOf('\r\n.\r\n');
            if (endIdx === -1) break;
            currentMail.raw = buf.slice(0, endIdx);
            buf = buf.slice(endIdx + 5);
            state = 'cmd';

            const parts = currentMail.raw.split('\r\n\r\n');
            const bodyB64 = (parts[1] || '').replace(/\r\n/g, '');
            const html = Buffer.from(bodyB64, 'base64').toString('utf8');
            const codeMatch = html.match(/>(\d{6})</);
            sentEmails.push({
              to: currentMail.to,
              html,
              code: codeMatch ? codeMatch[1] : null,
            });
            socket.write('250 2.0.0 OK queued\r\n');
            continue;
          }

          const nl = buf.indexOf('\r\n');
          if (nl === -1) break;
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 2);

          if (state === 'auth_user') {
            state = 'auth_pass';
            socket.write('334 UGFzc3dvcmQ6\r\n');
          } else if (state === 'auth_pass') {
            state = 'cmd';
            socket.write('235 2.7.0 Authentication successful\r\n');
          } else if (/^EHLO/i.test(line)) {
            socket.write('250-mock.smtp.local\r\n250 AUTH LOGIN\r\n');
          } else if (/^AUTH LOGIN/i.test(line)) {
            state = 'auth_user';
            socket.write('334 VXNlcm5hbWU6\r\n');
          } else if (/^MAIL FROM:/i.test(line)) {
            currentMail = { to: '', raw: '' };
            socket.write('250 OK\r\n');
          } else if (/^RCPT TO:/i.test(line)) {
            const m = line.match(/<([^>]+)>/);
            currentMail.to = m ? m[1] : '';
            socket.write(rejectedRecipients.has(currentMail.to) ? '550 Rejected\r\n' : '250 OK\r\n');
          } else if (/^DATA/i.test(line)) {
            state = 'data';
            socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          } else if (/^QUIT/i.test(line)) {
            socket.write('221 Bye\r\n');
            socket.end();
          } else {
            socket.write('250 OK\r\n');
          }
        }
      });
    });
    srv.listen(SMTP_PORT, '127.0.0.1', () => resolve(srv));
  });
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

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mailsTo = (to) => sentEmails.filter((m) => m.to.toLowerCase() === to.toLowerCase());

// Mã quên mật khẩu được gửi sau khi server đã trả lời nên phải chờ email tới
async function waitForMail(to, previousCount) {
  for (let i = 0; i < 100 && mailsTo(to).length <= previousCount; i += 1) await pause(20);
  assert.equal(mailsTo(to).length, previousCount + 1, `Phải có đúng một email mới cho ${to}`);
  return latestEmailCode(to);
}

function latestEmailCode(to) {
  const item = [...sentEmails].reverse().find((m) => m.to.toLowerCase() === to.toLowerCase());
  assert.ok(item && item.code, `Không nhận được email OTP cho ${to}`);
  return item.code;
}

before(async () => {
  smtpServer = await startMockSmtpServer();
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-otp-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '',
      PAYOS_API_KEY: '',
      PAYOS_CHECKSUM_KEY: '',
      PORT: String(PORT),
      DB_PATH: dbFile,
      ADMIN_USERNAME: 'testadmin',
      ADMIN_PASSWORD: 'Matkhau-Test-123',
      ADMIN_TOKEN_SECRET: 'test-secret',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(SMTP_PORT),
      SMTP_SECURE: 'false',
      SMTP_USER: 'shop@netstore.vn',
      SMTP_PASS: 'app-pass-123',
      RESEND_API_KEY: '',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) break;
    } catch {
      /* server chưa sẵn sàng */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  if (smtpServer) await new Promise((resolve) => smtpServer.close(resolve));
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('đăng ký qua email OTP: gửi mã qua SMTP thật, kiểm tra cooldown 60s, sai 5 lần khóa mã, không lộ OTP trong JSON', async () => {
  const email = 'real.user@gmail.com';

  // Thiếu email hoặc sai OTP đều không đăng ký được
  assert.equal((await call('POST', '/auth/send-otp', { body: { email: 'sai-email' } })).status, 400);
  assert.equal((await call('POST', '/auth/register', {
    body: { phone: '0981000001', fullName: 'Minh', email, emailOtp: '123456', password: 'matkhau-moi-1' },
  })).status, 400);

  const otpRes = await call('POST', '/auth/send-otp', { body: { email } });
  assert.equal(otpRes.status, 200);
  assert.equal(JSON.stringify(otpRes.data).match(/\d{6}/), null, 'HTTP response không được chứa mã OTP');
  const code = latestEmailCode(email);

  // Gửi lại ngay trong 60s bị từ chối 429
  const tooFast = await call('POST', '/auth/send-otp', { body: { email } });
  assert.equal(tooFast.status, 429);

  // Nhập sai quá 5 lần -> tự hủy hiệu lực mã kể cả khi sau đó nhập đúng
  const wrongCode = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) {
    const bad = await call('POST', '/auth/register', {
      body: { phone: '0981000001', fullName: 'Minh', email, emailOtp: wrongCode, password: 'matkhau-moi-1' },
    });
    assert.equal(bad.status, 400);
  }
  const locked = await call('POST', '/auth/register', {
    body: { phone: '0981000001', fullName: 'Minh', email, emailOtp: code, password: 'matkhau-moi-1' },
  });
  assert.equal(locked.status, 400);
  assert.match(locked.data.message, /hết hạn|quá 5 lần|gửi lại/i);

  // Cấp mã mới (lùi thời gian phát trong DB tạm để test gửi lại)
  const db = new DatabaseSync(dbFile);
  db.exec('UPDATE ma_otp_email SET het_han_luc = het_han_luc - 120000');
  db.close();

  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  const freshCode = latestEmailCode(email);

  const ok = await call('POST', '/auth/register', {
    body: { phone: '0981000001', fullName: 'Minh', email, emailOtp: freshCode, password: 'matkhau-moi-1' },
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.user.email, email);
  assert.equal(ok.data.user.emailVerified, true);

  // Trùng email không được gửi OTP đăng ký tài khoản khác
  assert.equal((await call('POST', '/auth/send-otp', { body: { email: email.toUpperCase() } })).status, 409);
});

test('quên mật khẩu qua email OTP: không lộ email chưa đăng ký, đổi mật khẩu mới thành công', async () => {
  // Email chưa tồn tại hoặc chưa xác thực vẫn trả 200 trung tính, không gửi email
  const countBefore = sentEmails.length;
  const ghost = await call('POST', '/auth/forgot-password/send-otp', { body: { email: 'khongtontai@example.com' } });
  assert.equal(ghost.status, 200);
  await pause(200);
  assert.equal(sentEmails.length, countBefore);

  // Tài khoản cũ có email chưa xác thực không reset được
  const db = new DatabaseSync(dbFile);
  db.prepare(`
    INSERT INTO nguoi_dung (id, ho_ten, so_dien_thoai, mat_khau, email, email_da_xac_thuc)
    VALUES ('U_UNVERIFIED', 'Khách Cũ', '0981000002', 'pass-cu-123', 'chuaxacthuc@example.com', 0)
  `).run();
  db.close();
  await call('POST', '/auth/forgot-password/send-otp', { body: { email: 'chuaxacthuc@example.com' } });
  await pause(200);
  assert.equal(sentEmails.length, countBefore);

  // Tài khoản đã xác thực ở test trên -> gửi OTP reset mật khẩu
  const email = 'real.user@gmail.com';
  const mailCount = mailsTo(email).length;
  const known = await call('POST', '/auth/forgot-password/send-otp', { body: { email } });
  assert.deepEqual(known, ghost, 'Email có tài khoản phải nhận phản hồi giống hệt email lạ');
  const resetCode = await waitForMail(email, mailCount);

  // Gửi lại ngay: phản hồi vẫn giống hệt, không gửi thêm email và mã đang có vẫn dùng được
  assert.deepEqual(await call('POST', '/auth/forgot-password/send-otp', { body: { email } }), ghost);
  await pause(200);
  assert.equal(mailsTo(email).length, mailCount + 1);

  // OTP sai hoặc sai định dạng -> không đổi được, thông báo giống hệt email không có tài khoản
  for (const otp of [resetCode === '999999' ? '888888' : '999999', 'abc']) {
    const wrong = await call('POST', '/auth/forgot-password/reset', { body: { email, otp, newPassword: 'matkhau-moi-2' } });
    assert.equal(wrong.status, 400);
    assert.deepEqual(wrong, await call('POST', '/auth/forgot-password/reset', {
      body: { email: 'khongtontai@example.com', otp, newPassword: 'matkhau-moi-2' },
    }));
  }

  const oldSession = (await call('POST', '/auth/login', { body: { phone: '0981000001', password: 'matkhau-moi-1' } })).data.token;
  assert.equal((await call('GET', '/auth/me', { token: oldSession })).status, 200);

  // OTP đúng -> đổi thành công, đăng nhập mật khẩu mới OK, mật khẩu cũ và phiên cũ bị từ chối
  const resetOk = await call('POST', '/auth/forgot-password/reset', {
    body: { email, otp: resetCode, newPassword: 'matkhau-moi-2' },
  });
  assert.equal(resetOk.status, 200, JSON.stringify(resetOk.data));
  assert.equal((await call('GET', '/auth/me', { token: oldSession })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { phone: '0981000001', password: 'matkhau-moi-1' } })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { phone: '0981000001', password: 'matkhau-moi-2' } })).status, 200);
});

test('gửi mã: nhiều yêu cầu cùng lúc chỉ gửi một email', async () => {
  const email = 'cungluc@example.com';
  const results = await Promise.all(Array.from({ length: 8 }, () => call('POST', '/auth/send-otp', { body: { email } })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, ...Array(7).fill(429)]);
  assert.equal(mailsTo(email).length, 1);
});

test('gửi mã: email lỗi thì được thử lại ngay, không phải chờ 60 giây', async () => {
  const email = 'loi@example.com';
  rejectedRecipients.add(email);
  const failed = await call('POST', '/auth/send-otp', { body: { email } });
  assert.ok(failed.status >= 500, `status ${failed.status}`);
  rejectedRecipients.delete(email);
  assert.equal((await call('POST', '/auth/send-otp', { body: { email } })).status, 200);
  assert.equal(mailsTo(email).length, 1);
});
