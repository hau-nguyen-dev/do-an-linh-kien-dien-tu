import { Router } from 'express';
import { db, formatUser } from '../config/db.js';
import {
  checkStoredPassword,
  encodePassword,
  isValidNewPassword,
  issueToken,
  requireCustomer,
} from '../middleware/adminAuth.js';
import { createFailureLimiter, createLoginGuard } from '../middleware/failureLimiter.js';
import { issueEmailOtp, OtpError, verifyEmailOtp } from '../services/emailOtp.js';
import { assertMailReady, MailDeliveryError } from '../services/mailer.js';

const router = Router();

const PHONE_PATTERN = /^\+?\d{9,15}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 120;
const WEAK_PASSWORD_MESSAGE = 'Mật khẩu phải có ít nhất 8 ký tự.';
const RESET_CODE_MESSAGE = 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc gửi lại mã mới.';
const LOGIN_FAILED_MESSAGE = 'Số điện thoại hoặc mật khẩu không chính xác.';

const loginGuard = createLoginGuard();
const otpIpLimiter = createFailureLimiter({ maxFailures: 60, windowMs: 15 * 60_000 });
const resetIpLimiter = createFailureLimiter({ maxFailures: 30, windowMs: 15 * 60_000 });

const normalizePhone = (value) => String(value || '').replace(/[\s.\-]/g, '');
const clean = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);
const findUserByEmail = (email) => db.prepare('SELECT * FROM nguoi_dung WHERE LOWER(email) = LOWER(?)').get(email);

function sessionResponse(userRow, extra = {}) {
  return { success: true, user: formatUser(userRow), token: issueToken(userRow.so_dien_thoai, 'customer'), ...extra };
}

function handleAuthError(res, err, fallbackMessage) {
  if (err instanceof OtpError || err instanceof MailDeliveryError) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message,
      ...(err.retryAfterSec ? { retryAfterSec: err.retryAfterSec } : {}),
    });
  }
  console.error('[Auth Error]', err);
  return res.status(500).json({ success: false, message: fallbackMessage });
}

// POST /api/auth/send-otp - Gửi mã xác thực 6 số cho đăng ký tài khoản mới
router.post('/send-otp', async (req, res) => {
  try {
    if (otpIpLimiter.isLocked(req.ip)) {
      return res.status(429).json({ success: false, message: 'Bạn gửi quá nhiều yêu cầu mã xác thực. Vui lòng thử lại sau 15 phút.' });
    }
    const email = clean(req.body?.email, MAX_EMAIL_LENGTH);
    if (!email || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ Email hợp lệ.' });
    }
    if (findUserByEmail(email)) {
      return res.status(409).json({ success: false, message: 'Email này đã được đăng ký cho một tài khoản khác.' });
    }

    otpIpLimiter.record(req.ip);
    const meta = await issueEmailOtp({ email, purpose: 'register' });
    res.json({
      success: true,
      message: 'Mã xác thực 6 số đã được gửi tới email của bạn.',
      ...meta,
    });
  } catch (err) {
    handleAuthError(res, err, 'Không thể gửi mã xác thực email.');
  }
});

// POST /api/auth/register - Bắt buộc Email và mã OTP 6 số xác thực
router.post('/register', (req, res) => {
  try {
    const { fullName, name, password, email, emailOtp } = req.body || {};
    const phone = normalizePhone(req.body?.phone);
    const finalName = clean(fullName || name, MAX_NAME_LENGTH);
    const finalPassword = String(password || '');
    const finalEmail = clean(email, MAX_EMAIL_LENGTH);

    if (!PHONE_PATTERN.test(phone)) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' });
    }
    if (!finalName) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập họ và tên.' });
    }
    if (!finalEmail || !EMAIL_PATTERN.test(finalEmail)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ Email hợp lệ.' });
    }
    if (!isValidNewPassword(finalPassword)) {
      return res.status(400).json({ success: false, message: WEAK_PASSWORD_MESSAGE });
    }

    if (db.prepare('SELECT 1 FROM nguoi_dung WHERE so_dien_thoai = ?').get(phone)) {
      return res.status(409).json({ success: false, message: 'Số điện thoại này đã được đăng ký. Vui lòng chuyển sang Đăng nhập!' });
    }
    if (findUserByEmail(finalEmail)) {
      return res.status(409).json({ success: false, message: 'Email này đã được đăng ký cho một tài khoản khác.' });
    }

    verifyEmailOtp({ email: finalEmail, purpose: 'register', code: emailOtp });

    const id = 'U' + Date.now();
    db.prepare('INSERT INTO nguoi_dung (id, ho_ten, so_dien_thoai, mat_khau, email, email_da_xac_thuc) VALUES (?, ?, ?, ?, ?, 1)')
      .run(id, finalName, phone, encodePassword(finalPassword), finalEmail);

    const created = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(id);
    res.status(201).json(sessionResponse(created, { message: 'Đăng ký tài khoản thành công!' }));
  } catch (err) {
    handleAuthError(res, err, 'Lỗi máy chủ khi đăng ký.');
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');
    if (!phone || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ số điện thoại và mật khẩu.' });
    }

    if (loginGuard.isLocked(req.ip, phone)) {
      return res.status(429).json({ success: false, message: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' });
    }

    const user = db.prepare('SELECT * FROM nguoi_dung WHERE so_dien_thoai = ?').get(phone);
    const check = user ? checkStoredPassword(password, user.mat_khau) : { ok: false };
    if (!user || !check.ok) {
      loginGuard.recordFailure(req.ip, phone);
      return res.status(401).json({ success: false, message: LOGIN_FAILED_MESSAGE });
    }

    loginGuard.clear(req.ip, phone);
    if (check.legacy) {
      // Nâng cấp mật khẩu cũ (văn bản thô) sang dạng băm ngay khi đăng nhập thành công
      db.prepare('UPDATE nguoi_dung SET mat_khau = ? WHERE id = ?').run(encodePassword(password), user.id);
    }
    res.json(sessionResponse(user, { message: 'Đăng nhập thành công!' }));
  } catch (err) {
    console.error('[Auth Login Error]', err);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ khi đăng nhập.' });
  }
});

// POST /api/auth/verify-email/send-otp - Gửi OTP xác thực email hiện tại hoặc email mới trong trang Tài khoản
router.post('/verify-email/send-otp', requireCustomer, async (req, res) => {
  try {
    if (otpIpLimiter.isLocked(req.ip)) {
      return res.status(429).json({ success: false, message: 'Bạn gửi quá nhiều yêu cầu mã xác thực. Vui lòng thử lại sau 15 phút.' });
    }
    const user = db.prepare('SELECT * FROM nguoi_dung WHERE so_dien_thoai = ?').get(req.customer.sub);
    if (!user) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });

    const targetEmail = clean(req.body?.email ?? user.email, MAX_EMAIL_LENGTH);
    if (!targetEmail || !EMAIL_PATTERN.test(targetEmail)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ Email hợp lệ.' });
    }

    const owner = findUserByEmail(targetEmail);
    if (owner && owner.id !== user.id) {
      return res.status(409).json({ success: false, message: 'Email này đã được sử dụng bởi tài khoản khác.' });
    }
    if (user.email_da_xac_thuc && (user.email || '').toLowerCase() === targetEmail.toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Email này đã được xác thực rồi.' });
    }

    otpIpLimiter.record(req.ip);
    const meta = await issueEmailOtp({ email: targetEmail, purpose: 'verify_email' });
    res.json({ success: true, message: 'Mã xác thực 6 số đã được gửi tới email của bạn.', ...meta });
  } catch (err) {
    handleAuthError(res, err, 'Không thể gửi mã xác thực email.');
  }
});

// PUT /api/auth/profile - Đổi tên, mật khẩu, hoặc đổi/xác thực email qua OTP
router.put('/profile', requireCustomer, (req, res) => {
  try {
    const { fullName, email, emailOtp, password, currentPassword } = req.body || {};
    const user = db.prepare('SELECT * FROM nguoi_dung WHERE so_dien_thoai = ?').get(req.customer.sub);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản để cập nhật.' });
    }

    let passwordColumn = user.mat_khau;
    if (password) {
      // Đổi mật khẩu phải xác nhận lại mật khẩu hiện tại
      if (!checkStoredPassword(String(currentPassword || ''), user.mat_khau).ok) {
        // Không dùng 401: phía web hiểu 401 là hết phiên và sẽ đăng xuất khách
        return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không đúng.' });
      }
      if (!isValidNewPassword(String(password))) {
        return res.status(400).json({ success: false, message: WEAK_PASSWORD_MESSAGE });
      }
      passwordColumn = encodePassword(String(password));
    }

    const finalName = fullName === undefined ? user.ho_ten : clean(fullName, MAX_NAME_LENGTH);
    if (!finalName) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập họ và tên.' });
    }

    let finalEmail = user.email || '';
    let emailVerifiedFlag = user.email_da_xac_thuc ? 1 : 0;

    if (email !== undefined) {
      const candidateEmail = clean(email, MAX_EMAIL_LENGTH);
      if (!candidateEmail) {
        if (user.email_da_xac_thuc) {
          return res.status(400).json({
            success: false,
            message: 'Tài khoản cần giữ Email đã xác thực để khôi phục mật khẩu. Bạn có thể đổi sang Email mới khác.',
          });
        }
        finalEmail = '';
        emailVerifiedFlag = 0;
      } else {
        if (!EMAIL_PATTERN.test(candidateEmail)) {
          return res.status(400).json({ success: false, message: 'Email không hợp lệ.' });
        }
        const owner = findUserByEmail(candidateEmail);
        if (owner && owner.id !== user.id) {
          return res.status(409).json({ success: false, message: 'Email này đã được sử dụng bởi tài khoản khác.' });
        }
        const isSameEmail = (user.email || '').toLowerCase() === candidateEmail.toLowerCase();
        if (!isSameEmail || !user.email_da_xac_thuc) {
          verifyEmailOtp({ email: candidateEmail, purpose: 'verify_email', code: emailOtp });
          finalEmail = candidateEmail;
          emailVerifiedFlag = 1;
        }
      }
    }

    db.prepare('UPDATE nguoi_dung SET ho_ten = ?, mat_khau = ?, email = ?, email_da_xac_thuc = ? WHERE id = ?')
      .run(finalName, passwordColumn, finalEmail, emailVerifiedFlag, user.id);

    const updated = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(user.id);
    const message = 'Cập nhật thông tin tài khoản thành công!';
    // Đổi mật khẩu làm mọi phiên cũ hết hiệu lực: cấp token mới để thiết bị đang dùng không bị đăng xuất
    res.json(password ? sessionResponse(updated, { message }) : { success: true, user: formatUser(updated), message });
  } catch (err) {
    handleAuthError(res, err, 'Lỗi cập nhật tài khoản.');
  }
});

// POST /api/auth/forgot-password/send-otp - Gửi mã khôi phục mật khẩu tới email đã xác thực
// Phản hồi phải giống hệt nhau dù email có tài khoản hay không (mã HTTP, nội dung, thời gian)
router.post('/forgot-password/send-otp', (req, res) => {
  try {
    if (otpIpLimiter.isLocked(req.ip)) {
      return res.status(429).json({ success: false, message: 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.' });
    }
    const email = clean(req.body?.email, MAX_EMAIL_LENGTH);
    if (!email || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ Email hợp lệ.' });
    }

    assertMailReady();
    otpIpLimiter.record(req.ip);
    const user = findUserByEmail(email);

    // Trả thông báo trung tính để không lộ email nào đã đăng ký trên hệ thống
    res.json({
      success: true,
      message: 'Nếu email đã được đăng ký và xác thực trên hệ thống, mã xác thực 6 số đã được gửi tới hộp thư của bạn.',
      cooldownSec: 60,
    });

    // Gửi sau khi đã trả lời. Còn trong thời gian chờ (OtpError) thì mã vừa gửi vẫn dùng được nên bỏ qua
    if (user && user.email_da_xac_thuc) {
      issueEmailOtp({ email, purpose: 'reset_password' }).catch((err) => {
        if (!(err instanceof OtpError)) console.error('[Auth] Không gửi được mã đặt lại mật khẩu:', err.message);
      });
    }
  } catch (err) {
    handleAuthError(res, err, 'Không thể gửi mã đặt lại mật khẩu.');
  }
});

// POST /api/auth/forgot-password/reset - Đặt lại mật khẩu mới bằng Email + OTP 6 số
router.post('/forgot-password/reset', (req, res) => {
  try {
    if (resetIpLimiter.isLocked(req.ip)) {
      return res.status(429).json({ success: false, message: 'Bạn thử đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.' });
    }
    const email = clean(req.body?.email, MAX_EMAIL_LENGTH);
    const otp = req.body?.otp;
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ Email hợp lệ.' });
    }
    if (!isValidNewPassword(newPassword)) {
      return res.status(400).json({ success: false, message: WEAK_PASSWORD_MESSAGE });
    }

    resetIpLimiter.record(req.ip);
    const user = findUserByEmail(email);
    if (!user || !user.email_da_xac_thuc) {
      return res.status(400).json({ success: false, message: RESET_CODE_MESSAGE });
    }

    verifyEmailOtp({ email, purpose: 'reset_password', code: otp });
    db.prepare('UPDATE nguoi_dung SET mat_khau = ? WHERE id = ?').run(encodePassword(newPassword), user.id);
    loginGuard.clear(req.ip, user.so_dien_thoai);

    res.json({
      success: true,
      message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.',
    });
  } catch (err) {
    // Cùng một thông báo với email không có tài khoản, để không dò được email nào đã đăng ký
    if (err instanceof OtpError) return res.status(400).json({ success: false, message: RESET_CODE_MESSAGE });
    handleAuthError(res, err, 'Không thể đặt lại mật khẩu.');
  }
});

// GET /api/auth/me - thông tin tài khoản đang đăng nhập
router.get('/me', requireCustomer, (req, res) => {
  const user = db.prepare('SELECT * FROM nguoi_dung WHERE so_dien_thoai = ?').get(req.customer.sub);
  if (!user) {
    return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
  }
  res.json(formatUser(user));
});

export default router;
