import { db, statusCodeOf } from '../config/db.js';

// Form admin gửi "freeship", dữ liệu mẫu dùng "shipping": cùng một loại
const SHIPPING_TYPES = new Set(['shipping', 'freeship']);

export const normalizeVoucherCode = (code) => String(code || '').toUpperCase().trim();
export const normalizeVoucherType = (type) => (SHIPPING_TYPES.has(type) ? 'shipping' : type);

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
  if (!row) return invalid('Mã giảm giá không tồn tại hoặc đã hết hạn');

  const voucher = formatVoucher(row);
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
