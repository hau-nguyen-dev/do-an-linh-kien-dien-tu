import { db, safeJsonParse, statusCodeOf } from '../config/db.js';

const VN_OFFSET_MS = 7 * 60 * 60_000; // Việt Nam không đổi giờ theo mùa
const DAY_MS = 24 * 60 * 60_000;
const MONTHS_PER_YEAR = 12;
const LOW_STOCK_THRESHOLD = 5;
const TOP_PRODUCTS_LIMIT = 5;

/** Các khoảng báo cáo: số cột và đơn vị của mỗi cột. */
const RANGES = new Map([
  ['7d', { unit: 'day', count: 7 }],
  ['30d', { unit: 'day', count: 30 }],
  ['12m', { unit: 'month', count: MONTHS_PER_YEAR }],
]);

export const isReportRange = (range) => RANGES.has(range);

// SQLite lưu giờ UTC dạng "2026-12-09 01:30:00"; đơn cũ có thể lưu chuỗi ISO
function toMillis(value) {
  const text = String(value || '');
  return Date.parse(/^\d{4}-\d{2}-\d{2} \d/.test(text) ? `${text.replace(' ', 'T')}Z` : text);
}

/** Khóa cột theo giờ Việt Nam: "2026-12-09" hoặc "2026-12". */
function bucketKey(millis, unit) {
  const isoInVietnam = new Date(millis + VN_OFFSET_MS).toISOString();
  return isoInVietnam.slice(0, unit === 'day' ? 10 : 7);
}

/** Khóa của `count` cột liên tiếp, kết thúc cách hiện tại `skip` cột. */
function bucketKeys({ unit, count }, skip, now) {
  const today = new Date(now + VN_OFFSET_MS);
  return Array.from({ length: count }, (_, index) => {
    const stepsBack = skip + count - 1 - index;
    const date = unit === 'day'
      ? new Date(today.getTime() - stepsBack * DAY_MS)
      : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - stepsBack, 1));
    return date.toISOString().slice(0, unit === 'day' ? 10 : 7);
  });
}

function loadOrders(unit) {
  return db.prepare('SELECT so_dien_thoai, danh_sach_san_pham, tong_tien, trang_thai, ngay_tao FROM don_hang').all()
    .map((row) => ({ ...row, millis: toMillis(row.ngay_tao), status: statusCodeOf(row.trang_thai) }))
    .filter((order) => Number.isFinite(order.millis))
    .map((order) => ({ ...order, key: bucketKey(order.millis, unit) }));
}

const sumTotal = (orders) => orders.reduce((sum, order) => sum + (Number(order.tong_tien) || 0), 0);

function summarize(orders) {
  const delivered = orders.filter((order) => order.status === 'delivered');
  const revenue = sumTotal(delivered);
  return {
    revenue,
    deliveredOrders: delivered.length,
    averageOrder: delivered.length > 0 ? Math.round(revenue / delivered.length) : 0,
    newOrders: orders.length,
    cancelledOrders: orders.filter((order) => order.status === 'cancelled').length,
  };
}

function topProducts(deliveredOrders) {
  const totals = new Map();
  for (const line of deliveredOrders.flatMap((order) => safeJsonParse(order.danh_sach_san_pham, []))) {
    const quantity = Number(line.quantity) || 0;
    const current = totals.get(line.id) || { productId: line.id, name: line.name || line.id, quantity: 0, revenue: 0 };
    totals.set(line.id, {
      ...current,
      quantity: current.quantity + quantity,
      revenue: current.revenue + (Number(line.price) || 0) * quantity,
    });
  }
  return [...totals.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, TOP_PRODUCTS_LIMIT);
}

/** Phiên bản (hoặc sản phẩm không có phiên bản) đang bán mà còn ít hàng, hết hàng đứng đầu. */
function lowStockItems() {
  return db.prepare("SELECT id, ten, bien_the, ton_kho FROM san_pham WHERE trang_thai = 'active'").all()
    .flatMap((product) => {
      const variants = safeJsonParse(product.bien_the, []).filter((variant) => Number.isFinite(variant.stock));
      const base = { productId: product.id, name: product.ten };
      return variants.length > 0
        ? variants.map((variant) => ({ ...base, variantName: variant.name || '', stock: variant.stock }))
        : [{ ...base, variantName: '', stock: Number(product.ton_kho) || 0 }];
    })
    .filter((item) => item.stock <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'vi'));
}

/** Doanh thu là tổng tiền các đơn đã giao, xếp theo ngày khách đặt hàng. */
export function buildReport(range, now = Date.now()) {
  const period = RANGES.get(range);
  const orders = loadOrders(period.unit);
  const keys = bucketKeys(period, 0, now);
  const inKeys = (keyList) => {
    const wanted = new Set(keyList);
    return orders.filter((order) => wanted.has(order.key));
  };
  const current = inKeys(keys);
  const delivered = current.filter((order) => order.status === 'delivered');

  return {
    range,
    unit: period.unit,
    buckets: keys.map((key) => {
      const inBucket = delivered.filter((order) => order.key === key);
      return { key, revenue: sumTotal(inBucket), orders: inBucket.length };
    }),
    summary: summarize(current),
    previous: summarize(inKeys(bucketKeys(period, period.count, now))),
    topProducts: topProducts(delivered),
    lowStock: lowStockItems(),
  };
}

/** Khách có tài khoản kèm số đơn và tổng chi tiêu (chỉ tính đơn đã giao). */
export function listCustomers() {
  const ordersByPhone = new Map();
  for (const order of loadOrders('day')) {
    ordersByPhone.set(order.so_dien_thoai, [...(ordersByPhone.get(order.so_dien_thoai) || []), order]);
  }
  return db.prepare('SELECT id, ho_ten, so_dien_thoai, email, ngay_tao FROM nguoi_dung ORDER BY ngay_tao DESC').all().map((user) => {
    const orders = ordersByPhone.get(user.so_dien_thoai) || [];
    const { revenue, newOrders, cancelledOrders } = summarize(orders);
    return {
      id: user.id,
      name: user.ho_ten,
      phone: user.so_dien_thoai,
      email: user.email || '',
      createdAt: user.ngay_tao,
      orderCount: newOrders,
      cancelledCount: cancelledOrders,
      totalSpent: revenue,
      lastOrderAt: orders.length > 0 ? new Date(Math.max(...orders.map((order) => order.millis))).toISOString() : null,
    };
  });
}
