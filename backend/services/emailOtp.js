import crypto from 'node:crypto';
import { db } from '../config/db.js';
import { sendOtpEmail } from './mailer.js';

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_COOLDOWN_MS = 60_000;
export const MAX_OTP_ATTEMPTS = 5;

const OTP_PATTERN = /^\d{6}$/;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

function hashOtp(code, salt) {
  return crypto.createHmac('sha256', salt).update(String(code)).digest('hex');
}

export class OtpError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    Object.assign(this, extra);
  }
}

/**
 * Tạo mã OTP 6 số, kiểm tra thời gian chờ 60 giây giữa hai lần gửi và gửi qua email.
 */
export async function issueEmailOtp({ email, purpose }) {
  const normEmail = normalizeEmail(email);
  const now = Date.now();

  const latest = db.prepare(`
    SELECT het_han_luc FROM ma_otp_email
    WHERE email = ? AND muc_dich = ?
    ORDER BY id DESC LIMIT 1
  `).get(normEmail, purpose);

  if (latest) {
    const issuedAt = Number(latest.het_han_luc) - OTP_TTL_MS;
    const elapsed = now - issuedAt;
    if (elapsed >= 0 && elapsed < OTP_COOLDOWN_MS) {
      const retryAfterSec = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
      throw new OtpError(
        `Vui lòng chờ ${retryAfterSec} giây trước khi gửi lại mã xác thực.`,
        429,
        { retryAfterSec }
      );
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashOtp(code, salt);
  const expiresAt = now + OTP_TTL_MS;

  // Ghi mã trước khi gửi: nếu chờ gửi xong mới ghi thì nhiều yêu cầu cùng lúc đều lọt qua thời gian chờ ở trên
  const { lastInsertRowid: otpId } = db.prepare(`
    INSERT INTO ma_otp_email (email, muc_dich, ma_bam, muoi, het_han_luc)
    VALUES (?, ?, ?, ?, ?)
  `).run(normEmail, purpose, hash, salt, expiresAt);

  try {
    await sendOtpEmail({ to: String(email).trim(), code, purpose });
  } catch (err) {
    // Email không gửi được: bỏ mã này để khách thử lại ngay, mã cũ (nếu có) vẫn dùng được
    db.prepare('DELETE FROM ma_otp_email WHERE id = ?').run(otpId);
    throw err;
  }

  db.prepare('UPDATE ma_otp_email SET da_dung = 1 WHERE email = ? AND muc_dich = ? AND da_dung = 0 AND id < ?')
    .run(normEmail, purpose, otpId);

  return { expiresInSec: Math.round(OTP_TTL_MS / 1000), cooldownSec: Math.round(OTP_COOLDOWN_MS / 1000) };
}

/**
 * Kiểm tra mã OTP 6 số: sai quá 5 lần tự hủy hiệu lực mã.
 */
export function verifyEmailOtp({ email, purpose, code }) {
  const normEmail = normalizeEmail(email);
  const cleanCode = String(code ?? '').trim();

  if (!OTP_PATTERN.test(cleanCode)) {
    throw new OtpError('Mã xác thực phải gồm đúng 6 chữ số.');
  }

  const row = db.prepare(`
    SELECT * FROM ma_otp_email
    WHERE email = ? AND muc_dich = ? AND da_dung = 0
    ORDER BY id DESC LIMIT 1
  `).get(normEmail, purpose);

  if (!row || Number(row.het_han_luc) <= Date.now()) {
    throw new OtpError('Mã xác thực không tồn tại hoặc đã hết hạn. Vui lòng gửi lại mã mới.');
  }

  const expected = Buffer.from(row.ma_bam, 'hex');
  const actual = Buffer.from(hashOtp(cleanCode, row.muoi), 'hex');
  const matched = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!matched) {
    const nextAttempts = Number(row.so_lan_sai || 0) + 1;
    const locked = nextAttempts >= MAX_OTP_ATTEMPTS;
    db.prepare('UPDATE ma_otp_email SET so_lan_sai = ?, da_dung = ? WHERE id = ?')
      .run(nextAttempts, locked ? 1 : 0, row.id);
    throw new OtpError(
      locked
        ? 'Bạn đã nhập sai mã quá 5 lần. Vui lòng gửi lại mã xác thực mới.'
        : 'Mã xác thực email không chính xác.'
    );
  }

  db.prepare('UPDATE ma_otp_email SET da_dung = 1 WHERE email = ? AND muc_dich = ? AND da_dung = 0')
    .run(normEmail, purpose);
  return true;
}
