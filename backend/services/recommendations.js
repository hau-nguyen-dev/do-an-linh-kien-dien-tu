import { db, safeJsonParse, statusCodeOf } from '../config/db.js';
import { rankCompanions, rankSimilar } from './recommender.js';

function toRecommenderProduct(row) {
  const specs = Object.values(safeJsonParse(row.thong_so_ky_thuat, {}) || {});
  return {
    id: row.id,
    category: row.ma_danh_muc,
    brand: row.thuong_hieu,
    price: Number(row.gia_ban) || 0,
    specs: [row.thong_so_ngan, ...specs].join(' '),
  };
}

/** Sản phẩm khách mua được ngay: đang bán và còn hàng. */
export function loadSellableProducts() {
  return db.prepare("SELECT * FROM san_pham WHERE COALESCE(trang_thai, 'active') = 'active' AND ton_kho > 0")
    .all().map(toRecommenderProduct);
}

// Đơn cũ có thể lưu dữ liệu sai dạng: bỏ qua dòng hỏng thay vì làm hỏng gợi ý của cả cửa hàng
function productIdsOf(orderLines) {
  const lines = safeJsonParse(orderLines, []);
  if (!Array.isArray(lines)) return [];
  return [...new Set(lines.map((line) => line?.id).filter(Boolean))];
}

/** Giỏ hàng của mọi đơn không bị hủy, mỗi sản phẩm tính một lần dù mua nhiều phiên bản. */
export function loadBaskets() {
  return db.prepare('SELECT so_dien_thoai, danh_sach_san_pham, trang_thai FROM don_hang').all()
    .filter((row) => statusCodeOf(row.trang_thai) !== 'cancelled')
    .map((row) => ({ customer: row.so_dien_thoai, items: productIdsOf(row.danh_sach_san_pham) }));
}

/** Gợi ý cho trang chi tiết: chỉ trả mã sản phẩm vì trang web đã có sẵn danh sách. Null nếu không có sản phẩm. */
export function recommendationsFor(idOrSlug) {
  const row = db.prepare('SELECT * FROM san_pham WHERE id = ? OR duong_dan = ?').get(idOrSlug, idOrSlug);
  if (!row) return null;
  const target = toRecommenderProduct(row);
  const products = loadSellableProducts();
  return {
    similar: rankSimilar(target, products).map(({ id }) => ({ id })),
    companions: rankCompanions(target, products, loadBaskets()),
  };
}
