import { db, statusCodeOf } from '../config/db.js';

// Form admin gửi "freeship", dữ liệu mẫu dùng "shipping": cùng một loại
const SHIPPING_TYPES = new Set(['shipping', 'freeship']);

export const normalizeVoucherCode = (code) => String(code || '').toUpperCase().trim();
export const normalizeVoucherType = (type) => (SHIPPING_TYPES.has(type) ? 'shipping' : type);

const VOUCHER_TYPES = new Set(['fixed', 'percent', 'shipping']);
const MAX_PERCENT = 100;

// Định dạng sv-SE cho ra YYYY-MM-DD, so sánh được như chuỗi
const todayInVietnam = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

const isRealDate = (text) => {
  const date = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};

export const isExpired = (voucher) => Boolean(voucher.expiresAt && voucher.expiresAt < todayInVietnam());

/** Trả về thông báo lỗi, hoặc chuỗi rỗng nếu voucher hợp lệ. */
export function voucherProblem({ code, type, value, expiresAt }) {
  if (!code) return 'Mã voucher không được để trống.';
  if (!VOUCHER_TYPES.has(type)) return 'Loại giảm giá không hợp lệ.';
  if (!Number.isFinite(value) || value <= 0) return 'Mức giảm phải lớn hơn 0.';
  if (type === 'percent' && value > MAX_PERCENT) return `Mức giảm phần trăm tối đa ${MAX_PERCENT}%.`;
  if (expiresAt && !isRealDate(expiresAt)) return 'Hạn sử dụng không hợp lệ.';
  return '';
}

const formatMoney = (amount) => `${amount.toLocaleString('vi-VN')}₫`;
const invalid = (message) => ({ valid: false, discount: 0, message });

export function formatVoucher(row) {
  const discountType = normalizeVoucherType(row.loai_giam_gia);
  return {
    code: row.ma_voucher,
    maVoucher: row.ma_voucher,
    discountType,
    loaiGiamGia: discountType,
    value: row.gia_tri_giam,
    giaTriGiam: row.gia_tri_giam,
    minOrder: row.don_toi_thieu,
    donToiThieu: row.don_toi_thieu,
    maxDiscount: row.giam_toi_da || null,
    newCustomerOnly: Boolean(row.chi_khach_moi),
    expiresAt: row.han_dung || '',
    desc: row.mo_ta,
    moTa: row.mo_ta,
  };
}

function hasActiveOrder(customerPhone) {
  return db.prepare('SELECT trang_thai FROM don_hang WHERE so_dien_thoai = ?')
    .all(customerPhone)
    .some((order) => statusCodeOf(order.trang_thai) !== 'cancelled');
}

function discountAmount(voucher, subtotal, shippingFee) {
  const value = Number(voucher.value) || 0;
  if (voucher.discountType === 'shipping') return Math.min(shippingFee, value);
  const raw = voucher.discountType === 'percent' ? Math.round((subtotal * value) / 100) : value;
  return Math.min(raw, voucher.maxDiscount || Infinity, subtotal);
}

/**
 * Nguồn duy nhất tính giảm giá, dùng cho cả ô nhập mã lẫn lúc tạo đơn.
 * customerPhone để trống (chưa đăng nhập) thì chưa xét điều kiện khách mới; lúc tạo đơn luôn có.
 */
export function evaluateVoucher({ code, subtotal, shippingFee, customerPhone }) {
  const row = db.prepare('SELECT * FROM ma_giam_gia WHERE UPPER(ma_voucher) = ?').get(normalizeVoucherCode(code));
  if (!row) return invalid('Mã giảm giá không tồn tại');

  const voucher = formatVoucher(row);
  if (isExpired(voucher)) return invalid(`Mã ${voucher.code} đã hết hạn sử dụng`);
  const minOrder = Number(voucher.minOrder) || 0;
  if (subtotal < minOrder) {
    return invalid(`Đơn hàng tối thiểu ${formatMoney(minOrder)} để áp dụng mã này (cần thêm ${formatMoney(minOrder - subtotal)})`);
  }
  if (voucher.newCustomerOnly && customerPhone && hasActiveOrder(customerPhone)) {
    return invalid(`Mã ${voucher.code} chỉ dành cho đơn hàng đầu tiên của khách mới`);
  }
  if (voucher.discountType === 'shipping' && shippingFee <= 0) {
    return invalid('Đơn hàng đã được miễn phí vận chuyển, không cần dùng mã này');
  }
  return {
    valid: true,
    discount: discountAmount(voucher, subtotal, shippingFee),
    voucher,
    message: `Đã áp dụng mã ${voucher.code}: ${voucher.desc}`,
  };
}
