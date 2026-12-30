import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

const SMTP_TIMEOUT_MS = 10_000;

export class MailDeliveryError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const PURPOSE_COPY = {
  register: {
    subject: 'Mã xác thực đăng ký tài khoản — nét. Tech Store',
    heading: 'Xác thực địa chỉ Email đăng ký',
    intro: 'Cảm ơn bạn đã đăng ký thành viên tại nét. Tech Store. Nhập mã gồm 6 chữ số dưới đây để hoàn tất:',
  },
  verify_email: {
    subject: 'Mã xác thực cập nhật Email — nét. Tech Store',
    heading: 'Xác thực địa chỉ Email tài khoản',
    intro: 'Bạn vừa yêu cầu xác thực địa chỉ Email này cho tài khoản tại nét. Tech Store:',
  },
  reset_password: {
    subject: 'Mã xác thực đặt lại mật khẩu — nét. Tech Store',
    heading: 'Khôi phục mật khẩu tài khoản',
    intro: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản gắn với Email này:',
  },
};

function buildOtpHtml({ heading, intro, code }) {
  return `<!DOCTYPE html>
<html lang="vi">
<body style="font-family:Arial,sans-serif;background:#F5F6F8;margin:0;padding:24px;color:#141923;">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E8EC;border-radius:16px;padding:28px;">
    <div style="font-size:22px;font-weight:900;letter-spacing:-0.5px;margin-bottom:16px;">nét<span style="color:#0275A9;">.</span> Tech Store</div>
    <h2 style="font-size:17px;margin:0 0 8px 0;color:#141923;">${heading}</h2>
    <p style="font-size:14px;line-height:1.6;color:#707783;margin:0 0 20px 0;">${intro}</p>
    <div style="background:#EAF4FA;border:1px solid #9FCBE2;border-radius:12px;padding:16px;text-align:center;margin-bottom:20px;">
      <span style="font-size:28px;font-weight:800;letter-spacing:6px;color:#0275A9;">${code}</span>
    </div>
    <p style="font-size:12px;color:#707783;line-height:1.5;margin:0;">Mã có hiệu lực trong <strong>10 phút</strong> và tối đa 5 lần nhập sai. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
  </div>
</body>
</html>`;
}

function sanitizeHeader(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeSubject(subject) {
  return `=?UTF-8?B?${Buffer.from(sanitizeHeader(subject), 'utf8').toString('base64')}?=`;
}

function encodeBase64Lines(text) {
  return Buffer.from(text, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

async function sendViaResend({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = sanitizeHeader(process.env.SMTP_FROM || 'net. Tech Store <onboarding@resend.dev>');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
    signal: AbortSignal.timeout(SMTP_TIMEOUT_MS),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new MailDeliveryError(`Không gửi được email qua Resend (${res.status}): ${body.slice(0, 160)}`);
  }
  return { delivered: true, mode: 'resend' };
}

function readSmtpResponse(socket, bufferRef) {
  return new Promise((resolve, reject) => {
    const tryParse = () => {
      const lines = bufferRef.text.split('\r\n');
      for (let i = 0; i < lines.length - 1; i += 1) {
        const line = lines[i];
        if (/^\d{3} /.test(line)) {
          const consumed = lines.slice(0, i + 1).join('\r\n') + '\r\n';
          const block = lines.slice(0, i + 1).join('\n');
          bufferRef.text = bufferRef.text.slice(consumed.length);
          cleanup();
          resolve({ code: Number(line.slice(0, 3)), text: block });
          return true;
        }
      }
      return false;
    };

    const onData = (chunk) => {
      bufferRef.text += chunk.toString('utf8');
      tryParse();
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onTimeout = () => {
      cleanup();
      reject(new Error('Kết nối máy chủ email quá thời gian chờ.'));
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('timeout', onTimeout);
    };

    if (tryParse()) return;
    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('timeout', onTimeout);
  });
}

async function smtpCommand(socket, bufferRef, cmd, expectedCodes) {
  if (cmd !== null) socket.write(`${cmd}\r\n`);
  const resp = await readSmtpResponse(socket, bufferRef);
  if (!expectedCodes.includes(resp.code)) {
    throw new MailDeliveryError(`Máy chủ email từ chối (${resp.code}): ${resp.text}`);
  }
  return resp;
}

async function sendViaSmtp({ to, subject, html }) {
  const host = sanitizeHeader(process.env.SMTP_HOST || 'smtp.gmail.com');
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = sanitizeHeader(process.env.SMTP_USER);
  const rawPass = String(process.env.SMTP_PASS || '').trim();
  // Mật khẩu ứng dụng Google gồm 16 ký tự; người dùng hay dán kèm khoảng trắng dạng "xxxx xxxx xxxx xxxx"
  const pass = host.toLowerCase().includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;
  const fromEmail = sanitizeHeader(process.env.SMTP_FROM_EMAIL || user);
  const encodedBrand = `=?UTF-8?B?${Buffer.from('nét. Tech Store', 'utf8').toString('base64')}?=`;
  const fromHeader = sanitizeHeader(process.env.SMTP_FROM || `${encodedBrand} <${fromEmail}>`);
  const rejectUnauthorized = process.env.SMTP_INSECURE_TLS !== '1';
  const useTls = process.env.SMTP_SECURE !== 'false';

  const socket = useTls
    ? tls.connect({ host, port, rejectUnauthorized, servername: host })
    : net.connect({ host, port });
  socket.setTimeout(SMTP_TIMEOUT_MS);

  await new Promise((resolve, reject) => {
    socket.once(useTls ? 'secureConnect' : 'connect', resolve);
    socket.once('error', reject);
    socket.once('timeout', () => reject(new Error('Không kết nối được máy chủ SMTP.')));
  });

  const bufferRef = { text: '' };
  try {
    await smtpCommand(socket, bufferRef, null, [220]);
    await smtpCommand(socket, bufferRef, 'EHLO net-tech-store.local', [250]);
    await smtpCommand(socket, bufferRef, 'AUTH LOGIN', [334]);
    await smtpCommand(socket, bufferRef, Buffer.from(user, 'utf8').toString('base64'), [334]);
    await smtpCommand(socket, bufferRef, Buffer.from(pass, 'utf8').toString('base64'), [235]);
    await smtpCommand(socket, bufferRef, `MAIL FROM:<${fromEmail}>`, [250]);
    await smtpCommand(socket, bufferRef, `RCPT TO:<${sanitizeHeader(to)}>`, [250, 251]);
    await smtpCommand(socket, bufferRef, 'DATA', [354]);

    const rawMime = [
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@netstore.local>`,
      `From: ${fromHeader}`,
      `To: <${sanitizeHeader(to)}>`,
      `Reply-To: <${fromEmail}>`,
      `Subject: ${encodeMimeSubject(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodeBase64Lines(html),
      '.',
    ].join('\r\n');

    const dataResp = await smtpCommand(socket, bufferRef, rawMime, [250]);
    console.log(`[Email OTP][SMTP] Đã gửi tới ${sanitizeHeader(to)} (${dataResp.text.replace(/\s+/g, ' ').trim()})`);
    await smtpCommand(socket, bufferRef, 'QUIT', [221]).catch(() => {});
  } finally {
    socket.end();
  }
  return { delivered: true, mode: 'smtp' };
}

export function isMailConfigured() {
  return Boolean(process.env.RESEND_API_KEY || (process.env.SMTP_USER && process.env.SMTP_PASS));
}

/** Ném lỗi 503 nếu máy chủ production chưa cấu hình email (chạy local thì mã in ra terminal). */
export function assertMailReady() {
  if (process.env.NODE_ENV === 'production' && !isMailConfigured()) {
    throw new MailDeliveryError('Hệ thống gửi email OTP chưa được cấu hình trên máy chủ.', 503);
  }
}

export async function sendOtpEmail({ to, code, purpose }) {
  assertMailReady();
  const copy = PURPOSE_COPY[purpose] || PURPOSE_COPY.register;
  const html = buildOtpHtml({ heading: copy.heading, intro: copy.intro, code });

  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ to, subject: copy.subject, html });
  }
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    return sendViaSmtp({ to, subject: copy.subject, html });
  }

  console.log(`[Email OTP] Mã xác thực (${purpose}) cho ${to}: ${code} (hết hạn sau 10 phút)`);
  return { delivered: true, mode: 'console' };
}
