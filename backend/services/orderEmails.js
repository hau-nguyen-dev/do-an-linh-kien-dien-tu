// Hàng chờ email báo trạng thái đơn hàng. Ghi vào CSDL trước rồi gửi ở chế độ nền, nên email chậm hay lỗi
// không ảnh hưởng tới đặt hàng, và khởi động lại server không làm mất email chưa gửi.
import { db, formatOrder, statusCodeOf } from '../config/db.js';
import { deliverEmail } from './mailer.js';
import { renderOrderEmail } from './orderEmailTemplates.js';
import { configuredBaseUrl } from './payos.js';

const MINUTE_MS = 60_000;
const RETRY_MS = Number(process.env.ORDER_EMAIL_RETRY_MS) || MINUTE_MS; // biến môi trường chỉ dùng cho kiểm thử
const RETRY_DELAYS_MS = [RETRY_MS, 5 * RETRY_MS]; // chờ trước lần thử 2 và 3
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
const MAX_ERROR_LENGTH = 300;
const DEFAULT_HOTLINE = '1900 6868';

// Các mốc gắn với trạng thái đơn; "placed" và "paid" được gọi trực tiếp tại nơi xảy ra
const STATUS_EVENTS = new Set(['shipping', 'delivered', 'cancelled']);

let isSending = false;

function verifiedEmailOf(order) {
  return db.prepare("SELECT email FROM nguoi_dung WHERE id = ? AND email_da_xac_thuc = 1 AND COALESCE(email, '') <> ''")
    .get(order.ma_nguoi_dung)?.email;
}

const findOrderRow = (orderId) => db.prepare('SELECT * FROM don_hang WHERE ma_don_hang = ?').get(orderId);

/** Xếp một email vào hàng chờ; mỗi mốc của một đơn chỉ một lần. Lỗi ở đây không làm hỏng thao tác với đơn hàng. */
export function queueOrderEmail(orderId, event) {
  try {
    const order = findOrderRow(orderId);
    if (!order || !verifiedEmailOf(order)) return;
    db.prepare('INSERT OR IGNORE INTO email_don_hang (ma_don_hang, su_kien) VALUES (?, ?)').run(orderId, event);
    setImmediate(sendPendingEmails);
  } catch (err) {
    console.error(`[Email đơn hàng] Không xếp được email "${event}" của đơn ${orderId}:`, err.message);
  }
}

/** Gọi khi đơn đổi trạng thái (so theo mã trạng thái để bấm lại cùng trạng thái không gửi thêm). */
export function queueStatusEmail(orderId, previousStatus, nextStatus) {
  const previous = statusCodeOf(previousStatus);
  const next = statusCodeOf(nextStatus);
  if (previous === next) return;
  if (previous === 'cancelled') {
    // Đơn được mở lại: các mốc phía sau có thể xảy ra lần nữa và khách cần được báo lại
    db.prepare("DELETE FROM email_don_hang WHERE ma_don_hang = ? AND su_kien IN ('shipping', 'delivered', 'cancelled')").run(orderId);
  }
  if (STATUS_EVENTS.has(next)) queueOrderEmail(orderId, next);
}

export function deleteOrderEmails(orderId) {
  db.prepare('DELETE FROM email_don_hang WHERE ma_don_hang = ?').run(orderId);
}

function finish(entry, status, note = '') {
  db.prepare('UPDATE email_don_hang SET trang_thai = ?, so_lan_thu = ?, loi = ?, ngay_gui = ? WHERE id = ?')
    .run(status, entry.so_lan_thu + 1, note, status === 'sent' ? new Date().toISOString() : null, entry.id);
}

function recordFailure(entry, err) {
  const attempts = entry.so_lan_thu + 1;
  const message = String(err.message).slice(0, MAX_ERROR_LENGTH);
  console.error(`[Email đơn hàng] Lỗi gửi "${entry.su_kien}" của đơn ${entry.ma_don_hang} (lần ${attempts}/${MAX_ATTEMPTS}):`, message);
  if (attempts >= MAX_ATTEMPTS) return finish(entry, 'failed', message);
  db.prepare('UPDATE email_don_hang SET so_lan_thu = ?, loi = ?, thu_lai_luc = ? WHERE id = ?')
    .run(attempts, message, Date.now() + RETRY_DELAYS_MS[attempts - 1], entry.id);
}

async function sendEntry(entry) {
  const row = findOrderRow(entry.ma_don_hang);
  const to = row && verifiedEmailOf(row);
  if (!to) return finish(entry, 'skipped', 'Tài khoản không còn email đã xác thực');
  if (entry.su_kien !== 'cancelled' && statusCodeOf(row.trang_thai) === 'cancelled') {
    return finish(entry, 'skipped', 'Đơn đã hủy trước khi gửi được email');
  }
  const hotline = db.prepare("SELECT gia_tri FROM cai_dat_cua_hang WHERE khoa = 'hotline'").get()?.gia_tri || DEFAULT_HOTLINE;
  const { subject, html } = renderOrderEmail({ event: entry.su_kien, order: formatOrder(row), hotline, baseUrl: configuredBaseUrl() });
  const { mode } = await deliverEmail({ to, subject, html, consoleText: `[Email đơn hàng] Gửi ${to}: ${subject}` });
  if (mode === 'console') return finish(entry, 'skipped', 'Chưa cấu hình email, chỉ in ra terminal');
  return finish(entry, 'sent');
}

/** Gửi lần lượt mọi email đến hạn. Email bị lỗi được hẹn giờ thử lại nên không chặn email khác. */
async function sendPendingEmails() {
  if (isSending) return; // lượt đang chạy sẽ tự lấy email vừa xếp thêm
  isSending = true;
  try {
    const nextDue = db.prepare("SELECT * FROM email_don_hang WHERE trang_thai = 'pending' AND thu_lai_luc <= ? ORDER BY id LIMIT 1");
    for (let entry = nextDue.get(Date.now()); entry; entry = nextDue.get(Date.now())) {
      try {
        await sendEntry(entry);
      } catch (err) {
        recordFailure(entry, err);
      }
    }
  } catch (err) {
    console.error('[Email đơn hàng] Lỗi khi xử lý hàng chờ:', err.message);
  } finally {
    isSending = false;
  }
}

/** Gửi nốt email còn lại từ lần chạy trước và định kỳ thử lại email lỗi. */
export function startOrderEmails() {
  sendPendingEmails();
  setInterval(sendPendingEmails, RETRY_MS).unref();
}

/** Nhật ký email của một đơn cho trang quản trị. */
export function listOrderEmails(orderId) {
  return db.prepare('SELECT * FROM email_don_hang WHERE ma_don_hang = ? ORDER BY id').all(orderId).map((row) => ({
    id: row.id,
    event: row.su_kien,
    status: row.trang_thai,
    attempts: row.so_lan_thu,
    error: row.loi || '',
    createdAt: row.ngay_tao,
    sentAt: row.ngay_gui,
  }));
}
