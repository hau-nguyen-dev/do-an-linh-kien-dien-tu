import crypto from 'node:crypto';
import { db, safeJsonParse, statusCodeOf, withTransaction } from '../config/db.js';

const MAX_REVIEW_LENGTH = 1000;
const MIN_STARS = 1;
const MAX_STARS = 5;
const DEFAULT_RATING = 5.0;

export class ReviewError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Khách đã nhận hàng (đơn đã giao) có chứa sản phẩm này. */
function hasReceivedProduct(customerPhone, productId) {
  return db.prepare('SELECT trang_thai, danh_sach_san_pham FROM don_hang WHERE so_dien_thoai = ?')
    .all(customerPhone)
    .filter((order) => statusCodeOf(order.trang_thai) === 'delivered')
    .some((order) => safeJsonParse(order.danh_sach_san_pham, []).some((line) => line.id === productId));
}

/** Tính lại điểm trung bình và số lượt đánh giá của sản phẩm. */
export function refreshRating(productId) {
  const { count, average } = db
    .prepare('SELECT COUNT(*) AS count, AVG(so_sao) AS average FROM danh_gia WHERE ma_san_pham = ?')
    .get(productId);
  const rating = count > 0 ? Number(average.toFixed(1)) : DEFAULT_RATING;
  db.prepare('UPDATE san_pham SET so_luot_danh_gia = ?, diem_danh_gia = ? WHERE id = ?').run(count, rating, productId);
  return { reviewCount: count, rating };
}

/** Tạo đánh giá của khách đã nhận hàng. Tên, ngày và nhãn "đã mua" do server đặt, không tin dữ liệu khách gửi. */
export function addReview({ productId, customerPhone, rating, content }) {
  const user = db.prepare('SELECT ho_ten FROM nguoi_dung WHERE so_dien_thoai = ?').get(customerPhone);
  if (!user) throw new ReviewError('Không tìm thấy tài khoản.', 404);
  if (!Number.isInteger(rating) || rating < MIN_STARS || rating > MAX_STARS) {
    throw new ReviewError(`Vui lòng chọn từ ${MIN_STARS} đến ${MAX_STARS} sao.`);
  }
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) throw new ReviewError('Vui lòng nhập nội dung đánh giá.');
  if (text.length > MAX_REVIEW_LENGTH) throw new ReviewError(`Nội dung đánh giá tối đa ${MAX_REVIEW_LENGTH} ký tự.`);
  if (!hasReceivedProduct(customerPhone, productId)) {
    throw new ReviewError('Bạn chỉ đánh giá được sản phẩm đã mua và đã nhận hàng.', 403);
  }
  if (db.prepare('SELECT 1 FROM danh_gia WHERE ma_san_pham = ? AND so_dien_thoai = ?').get(productId, customerPhone)) {
    throw new ReviewError('Bạn đã đánh giá sản phẩm này rồi.', 409);
  }

  const id = `rev_${crypto.randomUUID()}`;
  const date = new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const stats = withTransaction(() => {
    db.prepare(`
      INSERT INTO danh_gia (id, ma_san_pham, tac_gia, so_dien_thoai, so_sao, noi_dung, da_mua_hang, ngay_tao)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, productId, user.ho_ten, customerPhone, rating, text, date);
    return refreshRating(productId);
  });
  return { row: db.prepare('SELECT * FROM danh_gia WHERE id = ?').get(id), ...stats };
}
