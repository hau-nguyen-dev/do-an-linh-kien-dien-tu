import { Router } from 'express';
import { db, safeJsonParse } from '../config/db.js';
import { getCustomerSession, requireAdmin } from '../middleware/adminAuth.js';
import { createFailureLimiter } from '../middleware/failureLimiter.js';
import { answerCustomerMessage } from '../services/supportBot.js';

const router = Router();

const MAX_CHAT_LENGTH = 500;
const MAX_NAME_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_NOTE_LENGTH = 1000;
const MAX_HISTORY_ITEMS = 10;
const MAX_HISTORY_TEXT = 300;
const PHONE_PATTERN = /^\+?\d{9,15}$/;
const ALLOWED_STATUSES = new Set(['Mới', 'Đang xử lý', 'Đã xong']);

const chatLimiter = createFailureLimiter({ maxFailures: 30, windowMs: 60_000 });
const ticketLimiter = createFailureLimiter({ maxFailures: 5, windowMs: 10 * 60_000 });

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

function formatTicket(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.ten_khach,
    tenKhach: row.ten_khach,
    phone: row.so_dien_thoai,
    soDienThoai: row.so_dien_thoai,
    message: row.noi_dung,
    noiDung: row.noi_dung,
    history: safeJsonParse(row.lich_su_chat, []),
    status: row.trang_thai || 'Mới',
    trangThai: row.trang_thai || 'Mới',
    adminNote: row.ghi_chu_admin || '',
    ghiChuAdmin: row.ghi_chu_admin || '',
    createdAt: row.ngay_tao,
    updatedAt: row.ngay_cap_nhat,
  };
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-MAX_HISTORY_ITEMS)
    .map((item) => ({
      role: item?.role === 'user' ? 'user' : 'bot',
      text: clean(item?.text, MAX_HISTORY_TEXT),
    }))
    .filter((item) => item.text.length > 0);
}

// POST /api/support/chat - Chatbot CSKH nội bộ (truy vấn SQLite)
router.post('/chat', (req, res) => {
  const text = String(req.body?.message ?? '').trim();
  if (!text) {
    return res.status(400).json({ message: 'Vui lòng nhập nội dung câu hỏi.' });
  }
  if (text.length > MAX_CHAT_LENGTH) {
    return res.status(400).json({ message: `Câu hỏi tối đa ${MAX_CHAT_LENGTH} ký tự.` });
  }
  if (chatLimiter.isLocked(req.ip)) {
    return res.status(429).json({ message: 'Anh/Chị thao tác hơi nhanh. Vui lòng thử lại sau ít giây ạ.' });
  }
  chatLimiter.record(req.ip);

  const customerPhone = getCustomerSession(req)?.sub || null;
  const result = answerCustomerMessage(text, { customerPhone });
  res.json(result);
});

// POST /api/support/tickets - Khách gửi yêu cầu gặp nhân viên tư vấn
router.post('/tickets', (req, res) => {
  const body = req.body || {};
  const name = clean(body.name ?? body.tenKhach, MAX_NAME_LENGTH);
  const rawPhone = String(body.phone ?? body.soDienThoai ?? '').replace(/[\s.-]/g, '').trim();
  const message = clean(body.message ?? body.noiDung, MAX_MESSAGE_LENGTH);

  if (!name) return res.status(400).json({ message: 'Vui lòng nhập họ tên để nhân viên tiện xưng hô.' });
  if (!PHONE_PATTERN.test(rawPhone)) return res.status(400).json({ message: 'Số điện thoại liên hệ chưa hợp lệ.' });
  if (!message) return res.status(400).json({ message: 'Vui lòng nhập nội dung cần hỗ trợ.' });

  if (ticketLimiter.isLocked(req.ip)) {
    return res.status(429).json({ message: 'Bạn vừa gửi nhiều yêu cầu liên tiếp. Vui lòng chờ ít phút.' });
  }
  ticketLimiter.record(req.ip);

  const historyJson = JSON.stringify(sanitizeHistory(body.history ?? body.lichSuChat));
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO ho_tro_khach_hang (ten_khach, so_dien_thoai, noi_dung, lich_su_chat, trang_thai)
    VALUES (?, ?, ?, ?, 'Mới')
  `).run(name, rawPhone, message, historyJson);

  const created = db.prepare('SELECT * FROM ho_tro_khach_hang WHERE id = ?').get(lastInsertRowid);
  res.status(201).json({ success: true, ticket: formatTicket(created) });
});

// GET /api/support/tickets - Chỉ Admin xem danh sách phiếu hỗ trợ
router.get('/tickets', requireAdmin, (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM ho_tro_khach_hang
    ORDER BY CASE trang_thai WHEN 'Mới' THEN 0 WHEN 'Đang xử lý' THEN 1 ELSE 2 END,
             ngay_tao DESC, id DESC
  `).all();
  res.json(rows.map(formatTicket));
});

// PUT /api/support/tickets/:id - Admin cập nhật trạng thái & ghi chú xử lý
router.put('/tickets/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM ho_tro_khach_hang WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: 'Không tìm thấy phiếu hỗ trợ.' });

  const body = req.body || {};
  const nextStatus = body.status ?? body.trangThai;
  if (nextStatus !== undefined && !ALLOWED_STATUSES.has(nextStatus)) {
    return res.status(400).json({ message: 'Trạng thái phiếu không hợp lệ.' });
  }
  const nextNote = body.adminNote ?? body.ghiChuAdmin;

  db.prepare(`
    UPDATE ho_tro_khach_hang SET
      trang_thai = COALESCE(?, trang_thai),
      ghi_chu_admin = COALESCE(?, ghi_chu_admin),
      ngay_cap_nhat = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    nextStatus ?? null,
    nextNote !== undefined ? clean(nextNote, MAX_NOTE_LENGTH) : null,
    id
  );

  const updated = db.prepare('SELECT * FROM ho_tro_khach_hang WHERE id = ?').get(id);
  res.json({ success: true, ticket: formatTicket(updated) });
});

// DELETE /api/support/tickets/:id - Admin xóa phiếu hỗ trợ
router.delete('/tickets/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM ho_tro_khach_hang WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: 'Không tìm thấy phiếu hỗ trợ.' });
  db.prepare('DELETE FROM ho_tro_khach_hang WHERE id = ?').run(id);
  res.json({ success: true, id });
});

export default router;
