/**
 * Định dạng số tiền sang định dạng tiền tệ Việt Nam Đồng (VND)
 */
export function formatVND(amount) {
  if (typeof amount !== 'number') {
    amount = Number(amount) || 0;
  }
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
}

/**
 * Ngày giờ Việt Nam từ thời gian SQLite (UTC, dạng "2026-12-09 01:30:00") hoặc chuỗi ISO
 */
export function formatDateTime(value) {
  const text = String(value || '');
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(text) ? `${text.replace(' ', 'T')}Z` : text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Tạo mã đơn hàng ngẫu nhiên duy nhất định dạng NET-XXXXX
 */
export function generateOrderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 5; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `NET-${rand}`;
}
