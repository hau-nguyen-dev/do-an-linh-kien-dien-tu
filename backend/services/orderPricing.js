import { findVariant, getProductRow, OrderError, unitPriceOf, variantsOf } from './inventory.js';
import { evaluateVoucher, normalizeVoucherCode } from './vouchers.js';

const SHIPPING_FEES = new Map([['standard', 0], ['instant', 30000]]);
const MAX_ITEM_QUANTITY = 100;
const MAX_LINES = 50;
const MAX_LABEL_LENGTH = 100;

const label = (value) => String(value || '').slice(0, MAX_LABEL_LENGTH);

// Dòng hàng dựng hoàn toàn từ CSDL; khách chỉ chọn sản phẩm, phiên bản và số lượng
function buildLine(item) {
  const quantity = Number(item?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
    throw new OrderError(`Số lượng mỗi sản phẩm phải từ 1 đến ${MAX_ITEM_QUANTITY}.`);
  }
  const product = getProductRow(item.id);
  if (!product || (product.trang_thai || 'active') !== 'active') {
    throw new OrderError(`Sản phẩm "${label(product?.ten || item.name || item.id)}" hiện không còn bán. Vui lòng xóa khỏi giỏ hàng.`);
  }
  const variants = variantsOf(product);
  const variant = findVariant(variants, item);
  if (variants.length > 0 && !variant) {
    throw new OrderError(`Vui lòng chọn lại phiên bản của "${product.ten}".`);
  }
  const price = unitPriceOf(product, variant);
  if (!Number.isFinite(price) || price <= 0) throw new OrderError(`Sản phẩm "${product.ten}" chưa có giá bán.`);

  return {
    cartItemId: `${product.id}-${variant?.id || 'default'}`,
    id: product.id,
    variantId: variant?.id || '',
    name: product.ten,
    fullName: product.ten_day_du || product.ten,
    variantName: variant?.name || '',
    selectedColor: variant?.options?.[0] ?? label(item.selectedColor),
    selectedStorage: variant ? (variant.options?.[1] ?? '') : label(item.selectedStorage),
    img: variant?.img || product.hinh_anh,
    price,
    quantity,
  };
}

// Gộp các dòng cùng phiên bản để kiểm tra tồn kho trên tổng số lượng
function mergeLines(lines) {
  const merged = new Map();
  for (const line of lines) {
    const existing = merged.get(line.cartItemId);
    merged.set(line.cartItemId, existing ? { ...existing, quantity: existing.quantity + line.quantity } : line);
  }
  return [...merged.values()];
}

/** Tính toàn bộ số tiền của đơn từ CSDL. Ném OrderError nếu giỏ hàng, mã giảm giá hoặc cách giao không hợp lệ. */
export function quoteOrder({ items, shippingMethod = 'standard', voucherCode, customerPhone }) {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_LINES) {
    throw new OrderError('Giỏ hàng trống hoặc không hợp lệ.');
  }
  if (!SHIPPING_FEES.has(shippingMethod)) throw new OrderError('Phương thức giao hàng không hợp lệ.');

  const lines = mergeLines(items.map(buildLine));
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const shippingFee = SHIPPING_FEES.get(shippingMethod);
  const code = normalizeVoucherCode(voucherCode);
  const voucher = code ? evaluateVoucher({ code, subtotal, shippingFee, customerPhone }) : { valid: true, discount: 0 };
  if (!voucher.valid) throw new OrderError(voucher.message);

  return {
    lines,
    subtotal,
    shippingFee,
    discount: voucher.discount,
    total: subtotal + shippingFee - voucher.discount,
    voucherCode: code,
  };
}
