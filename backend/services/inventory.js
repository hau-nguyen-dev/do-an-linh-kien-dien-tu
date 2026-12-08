import { db, safeJsonParse } from '../config/db.js';

/** Lỗi nghiệp vụ khi đặt/đổi đơn: thông báo hiển thị được cho người dùng, kèm mã HTTP. */
export class OrderError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const hasValue = (value) => value !== undefined && value !== null && value !== '';

export function getProductRow(productId) {
  return db.prepare('SELECT * FROM san_pham WHERE id = ?').get(String(productId));
}

export function variantsOf(productRow) {
  const variants = safeJsonParse(productRow.bien_the, []);
  return Array.isArray(variants) ? variants : [];
}

/** Tìm biến thể theo mã; giỏ hàng cũ chưa có mã thì khớp theo tên các lựa chọn. */
export function findVariant(variants, item) {
  if (item.variantId) return variants.find((v) => String(v.id) === String(item.variantId));
  const chosen = [item.selectedColor, item.selectedStorage];
  return variants.find((v) => Array.isArray(v.options) && v.options.length > 0
    && v.options.every((option, i) => option === chosen[i]));
}

/** Cùng công thức với trang chi tiết sản phẩm: giá riêng của biến thể, hoặc giá gốc + chênh lệch. */
export function unitPriceOf(productRow, variant) {
  if (variant && hasValue(variant.price)) return Number(variant.price);
  return Number(productRow.gia_ban) + (Number(variant?.priceDiff) || 0);
}

function availableStock(productRow, variant) {
  return Number(variant && hasValue(variant.stock) ? variant.stock : productRow.ton_kho) || 0;
}

function changeStock(productRow, variantId, delta) {
  const variants = variantsOf(productRow).map((v) => (
    variantId && String(v.id) === String(variantId) && hasValue(v.stock)
      ? { ...v, stock: Math.max(0, Number(v.stock) + delta) }
      : v
  ));
  db.prepare('UPDATE san_pham SET bien_the = ?, ton_kho = MAX(0, COALESCE(ton_kho, 0) + ?) WHERE id = ?')
    .run(JSON.stringify(variants), delta, productRow.id);
}

/** Trừ kho cho các dòng hàng; ném OrderError nếu không đủ. Phải gọi trong transaction. */
export function reserveStock(lines) {
  for (const line of lines) {
    const row = getProductRow(line.id);
    if (!row) throw new OrderError(`Sản phẩm "${line.name}" không còn tồn tại.`, 409);
    const variant = findVariant(variantsOf(row), line);
    const available = availableStock(row, variant);
    if (line.quantity > available) {
      const label = line.variantName ? `${line.name} (${line.variantName})` : line.name;
      throw new OrderError(available > 0 ? `"${label}" chỉ còn ${available} sản phẩm.` : `"${label}" đã hết hàng.`, 409);
    }
    changeStock(row, variant?.id, -line.quantity);
  }
}

/** Hoàn kho cho các dòng hàng; bỏ qua sản phẩm đã bị xóa. Phải gọi trong transaction. */
export function releaseStock(lines) {
  for (const line of lines) {
    const row = getProductRow(line.id);
    if (row) changeStock(row, findVariant(variantsOf(row), line)?.id, line.quantity);
  }
}
