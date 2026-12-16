import { Router } from 'express';
import {
  authenticateAdmin,
  changeAdminPassword,
  isValidNewPassword,
  issueToken,
  requireAdmin,
} from '../middleware/adminAuth.js';
import { createLoginGuard } from '../middleware/failureLimiter.js';
import { buildReport, isReportRange, listCustomers } from '../services/reports.js';

const router = Router();

const loginGuard = createLoginGuard();

// POST /api/admin/login
router.post('/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const account = username.toLowerCase();
  if (loginGuard.isLocked(req.ip, account)) {
    return res.status(429).json({ success: false, message: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' });
  }

  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  if (!authenticateAdmin(username, password)) {
    loginGuard.recordFailure(req.ip, account);
    return res.status(401).json({ success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
  }

  loginGuard.clear(req.ip, account);
  res.json({ success: true, token: issueToken(username), username });
});

// GET /api/admin/me - kiểm tra token còn hiệu lực
router.get('/me', requireAdmin, (req, res) => {
  res.json({ success: true, username: req.admin.sub });
});

// POST /api/admin/change-password
router.post('/change-password', requireAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (!authenticateAdmin(req.admin.sub, currentPassword)) {
    // Không dùng 401: trang admin hiểu 401 là hết phiên và sẽ đăng xuất
    return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không đúng.' });
  }
  if (!isValidNewPassword(newPassword)) {
    return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' });
  }
  changeAdminPassword(req.admin.sub, newPassword);
  // Mọi phiên cũ đã hết hiệu lực: cấp token mới để thiết bị đang dùng không bị đăng xuất
  res.json({ success: true, message: 'Đã đổi mật khẩu.', token: issueToken(req.admin.sub) });
});

// GET /api/admin/reports?range=7d|30d|12m
router.get('/reports', requireAdmin, (req, res) => {
  const range = String(req.query.range || '');
  if (!isReportRange(range)) return res.status(400).json({ message: 'Khoảng thời gian không hợp lệ.' });
  res.json(buildReport(range));
});

// GET /api/admin/customers
router.get('/customers', requireAdmin, (req, res) => {
  res.json(listCustomers());
});

export default router;
