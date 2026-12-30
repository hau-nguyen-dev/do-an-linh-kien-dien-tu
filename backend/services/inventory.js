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

const isAmount = (value) => value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
const isStockCount = (value) => isAmount(value) && Number.isInteger(Number(value));
const allValid = (values, check) => values.every((value) => value === undefined || value === null || check(value));

/** Kiểm tra giá và tồn kho admin gửi lên. Trả về thông báo lỗi, hoặc chuỗi rỗng nếu hợp lệ. */
export function productNumbersProblem(body) {
  const variants = body.variants ?? body.bienThe ?? [];
  if (!Array.isArray(variants)) return 'Danh sách phiên bản không hợp lệ.';
  const prices = [body.price, body.giaBan, body.originalPrice, body.giaGoc, ...variants.map((v) => v?.price)];
  if (!allValid(prices, isAmount)) return 'Giá sản phẩm phải là số không âm.';
  const stocks = [body.stock, body.tonKho, ...variants.map((v) => v?.stock)];
  if (!allValid(stocks, isStockCount)) return 'Tồn kho phải là số nguyên không âm.';
  return '';
}

/**
 * Tồn kho sau khi admin lưu form sản phẩm. stockBase = { total, variants: [{ name, stock }] } là số admin nhìn thấy
 * lúc mở form: chỉ cộng phần admin đã thay đổi vào kho hiện tại, để không xóa mất các đơn đặt trong lúc form đang mở.
 * Khớp phiên bản theo tên vì form tạo lại mã phiên bản mỗi lần lưu. Không có stockBase thì lấy nguyên số gửi lên.
 */
export function mergeStockEdit(productRow, { stock, variants, stockBase }) {
  if (!stockBase) return { stock, variants };
  const applyEdit = (current, submitted, base) => (
    [current, submitted, base].every(hasValue) ? Math.max(0, Number(current) + Number(submitted) - Number(base)) : submitted
  );
  const stockByName = (list) => new Map((Array.isArray(list) ? list : []).map((v) => [v.name, v.stock]));
  const currentStocks = stockByName(variantsOf(productRow));
  const baseStocks = stockByName(stockBase.variants);
  const merged = variants.map((v) => ({ ...v, stock: applyEdit(currentStocks.get(v.name), v.stock, baseStocks.get(v.name)) }));
  return {
    variants: merged,
    stock: merged.length > 0
      ? merged.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
      : applyEdit(productRow.ton_kho, stock, stockBase.total),
  };
}
