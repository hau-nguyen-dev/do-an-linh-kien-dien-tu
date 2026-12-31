import { db, safeJsonParse, statusCodeOf, statusLabelOf, withTransaction } from '../config/db.js';
import { OrderError, releaseStock, reserveStock } from './inventory.js';
import { deleteOrderEmails, queueStatusEmail } from './orderEmails.js';
import { cancelPaymentLink, isPayosConfigured, payosOrderCodeOf } from './payos.js';
import { canReuseVoucher } from './vouchers.js';

export const CANCEL_REASON = 'Đơn hàng đã bị hủy';
const EXPIRED_REASON = 'Tự động hủy do quá hạn thanh toán';

const MINUTE_MS = 60_000;
export const PAYOS_PAYMENT_WINDOW_MS = 30 * MINUTE_MS; // payOS tự báo khi có tiền nên chỉ cần giữ hàng ngắn
export const MANUAL_PAYMENT_WINDOW_MS = 24 * 60 * MINUTE_MS; // QR thủ công phải chờ admin đối chiếu sao kê
const WEBHOOK_GRACE_MS = 5 * MINUTE_MS; // khách trả sát giờ thì webhook có thể tới trễ
const DEFAULT_SWEEP_MS = MINUTE_MS;

export function findOrder(rawId) {
  const cleanId = String(rawId || '').replace(/^#+/, '');
  return db.prepare('SELECT * FROM don_hang WHERE ma_don_hang = ? OR ma_don_hang = ?').get(cleanId, '#' + cleanId);
}

const orderLines = (row) => safeJsonParse(row.danh_sach_san_pham, []);

// Hủy link payOS của đơn chưa thanh toán để khách không chuyển tiền vào đơn đã hủy/xóa (lỗi chỉ ghi log)
function cancelPayosLinkOf(row) {
  if (!row.payos_thong_tin || row.da_thanh_toan || !isPayosConfigured()) return;
  cancelPaymentLink(payosOrderCodeOf(row.ma_don_hang), CANCEL_REASON).catch((err) => {
    console.error(`[payOS] Không hủy được link thanh toán của đơn ${row.ma_don_hang}:`, err.message);
  });
}

/** Đổi trạng thái kèm tồn kho: hủy thì hoàn kho, mở lại đơn đã hủy thì trừ kho lại. */
export function changeStatus(row, label, cancelReason = null) {
  const wasCancelled = statusCodeOf(row.trang_thai) === 'cancelled';
  const isCancelled = statusCodeOf(label) === 'cancelled';
  const isReopening = wasCancelled && !isCancelled;
  const holdsStock = !isCancelled && (isReopening || Boolean(row.da_tru_kho));
  withTransaction(() => {
    if (isReopening && !canReuseVoucher(row.ma_voucher)) {
      throw new OrderError(`Mã ${row.ma_voucher} đã hết lượt sử dụng nên không thể mở lại đơn này.`, 409);
    }
    if (isCancelled && row.da_tru_kho) releaseStock(orderLines(row));
    if (isReopening) reserveStock(orderLines(row));
    db.prepare(`
      UPDATE don_hang SET trang_thai = ?, ly_do_huy = ?, da_tru_kho = ?, payos_thong_tin = ?, han_thanh_toan = ?
      WHERE ma_don_hang = ?
    `).run(
      label,
      isCancelled ? (cancelReason ?? row.ly_do_huy) : null,
      holdsStock ? 1 : 0,
      isReopening ? null : row.payos_thong_tin, // link payOS đã bị hủy cùng đơn nên đơn mở lại dùng QR thủ công
      isCancelled ? row.han_thanh_toan : null, // admin đã tự xử lý đơn thì không tự hủy nữa
      row.ma_don_hang,
    );
    queueStatusEmail(row.ma_don_hang, row.trang_thai, label);
  });
  if (isCancelled && !wasCancelled) cancelPayosLinkOf(row);
  return findOrder(row.ma_don_hang);
}

/** Xóa đơn; đơn chưa giao thì trả hàng về kho. */
export function deleteOrder(row) {
  withTransaction(() => {
    if (row.da_tru_kho && statusCodeOf(row.trang_thai) !== 'delivered') releaseStock(orderLines(row));
    db.prepare('DELETE FROM don_hang WHERE ma_don_hang = ?').run(row.ma_don_hang);
    deleteOrderEmails(row.ma_don_hang);
  });
  cancelPayosLinkOf(row);
}

// Đơn có cảnh báo payOS nghĩa là đã có tiền vào (sai số tiền...): để admin đối soát, không tự hủy
function cancelExpiredOrders() {
  const cutoff = new Date(Date.now() - WEBHOOK_GRACE_MS).toISOString();
  const rows = db.prepare(`
    SELECT * FROM don_hang
    WHERE han_thanh_toan <= ? AND da_thanh_toan = 0 AND COALESCE(payos_canh_bao, '') = ''
  `).all(cutoff).filter((row) => statusCodeOf(row.trang_thai) === 'pending_qr');
  for (const row of rows) {
    try {
      changeStatus(row, statusLabelOf('cancelled'), EXPIRED_REASON);
    } catch (err) {
      console.error(`[Đơn hàng] Không tự hủy được đơn quá hạn ${row.ma_don_hang}:`, err.message);
    }
  }
}

/** Định kỳ hủy đơn QR quá hạn thanh toán để trả hàng về kho. ORDER_EXPIRY_SWEEP_MS chỉ dùng cho kiểm thử. */
export function startOrderExpiry() {
  const sweep = () => {
    try {
      cancelExpiredOrders();
    } catch (err) {
      console.error('[Đơn hàng] Lỗi khi quét đơn quá hạn thanh toán:', err.message);
    }
  };
  sweep();
  setInterval(sweep, Number(process.env.ORDER_EXPIRY_SWEEP_MS) || DEFAULT_SWEEP_MS).unref();
}
