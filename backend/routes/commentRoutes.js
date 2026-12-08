import { Router } from 'express';
import { db } from '../config/db.js';
import { getAdminSession } from '../middleware/adminAuth.js';
import { createFailureLimiter } from '../middleware/failureLimiter.js';

const router = Router();

const MAX_CONTENT_LENGTH = 1000;
const MAX_NAME_LENGTH = 100;
const MAX_PHONE_LENGTH = 20;
const APPROVED = 'approved';

// Chống spam: mỗi máy gửi tối đa 5 bình luận trong 10 phút
const commentLimiter = createFailureLimiter({ maxFailures: 5, windowMs: 10 * 60_000 });

const SELECT_COMMENTS = `
  SELECT c.*, p.ten AS product_name, p.hinh_anh AS product_img
  FROM binh_luan c LEFT JOIN san_pham p ON c.ma_san_pham = p.id
`;

const cleanText = (value) => (typeof value === 'string' ? value.trim() : '');

/** Số điện thoại người hỏi chỉ trả cho admin. */
function formatComment(row, { includePhone = false } = {}) {
  return {
    id: row.id,
    productId: row.ma_san_pham,
    productName: row.product_name || row.ma_san_pham,
    productImg: row.product_img || '',
    author: row.ten_nguoi_gui,
    ...(includePhone ? { phone: row.so_dien_thoai } : {}),
    content: row.noi_dung,
    reply: row.tra_loi_admin,
    status: row.trang_thai,
    createdAt: row.ngay_tao,
  };
}

const findComment = (id) => db.prepare(`${SELECT_COMMENTS} WHERE c.id = ?`).get(id);

// GET /api/comments?productId= - khách chỉ thấy bình luận đã duyệt, admin thấy tất cả
router.get('/', (req, res) => {
  const isAdmin = Boolean(getAdminSession(req));
  const filters = [];
  if (req.query.productId) filters.push(['c.ma_san_pham = ?', String(req.query.productId)]);
  if (!isAdmin) filters.push(['c.trang_thai = ?', APPROVED]);
  const where = filters.length > 0 ? `WHERE ${filters.map(([sql]) => sql).join(' AND ')}` : '';
  const rows = db.prepare(`${SELECT_COMMENTS} ${where} ORDER BY c.ngay_tao DESC, c.id DESC`).all(...filters.map(([, value]) => value));
  res.json(rows.map((row) => formatComment(row, { includePhone: isAdmin })));
});

// POST /api/comments - khách gửi câu hỏi, không cần đăng nhập
router.post('/', (req, res) => {
  const { productId, author, phone, content } = req.body || {};
  const text = cleanText(content);
  if (!text) return res.status(400).json({ message: 'Vui lòng nhập nội dung câu hỏi.' });
  if (text.length > MAX_CONTENT_LENGTH) {
    return res.status(400).json({ message: `Nội dung tối đa ${MAX_CONTENT_LENGTH} ký tự.` });
  }
  const product = db.prepare('SELECT id FROM san_pham WHERE id = ?').get(String(productId || ''));
  if (!product) return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });
  if (commentLimiter.isLocked(req.ip)) {
    return res.status(429).json({ message: 'Bạn gửi quá nhiều câu hỏi. Vui lòng thử lại sau ít phút.' });
  }
  commentLimiter.record(req.ip);

  const { lastInsertRowid } = db.prepare(`
    INSERT INTO binh_luan (ma_san_pham, ten_nguoi_gui, so_dien_thoai, noi_dung, trang_thai) VALUES (?, ?, ?, ?, ?)
  `).run(
    product.id,
    cleanText(author).slice(0, MAX_NAME_LENGTH) || 'Khách hàng',
    cleanText(phone).slice(0, MAX_PHONE_LENGTH),
    text,
    APPROVED,
  );
  res.status(201).json(formatComment(findComment(lastInsertRowid)));
});

// PUT /api/comments/:id/reply - admin (guardWrites đã chặn)
router.put('/:id/reply', (req, res) => {
  db.prepare('UPDATE binh_luan SET tra_loi_admin = ? WHERE id = ?').run(cleanText(req.body?.reply), req.params.id);
  const updated = findComment(req.params.id);
  if (!updated) return res.status(404).json({ message: 'Không tìm thấy bình luận.' });
  res.json({ success: true, comment: formatComment(updated, { includePhone: true }) });
});

// DELETE /api/comments/:id - admin (guardWrites đã chặn)
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM binh_luan WHERE id = ?').run(req.params.id);
  res.json({ success: true, id: Number(req.params.id) });
});

export default router;
