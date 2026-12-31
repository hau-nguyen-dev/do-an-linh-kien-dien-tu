import crypto from 'node:crypto';
import { Router } from 'express';
import { canCustomerCancel, db, formatOrder, statusCodeOf, statusLabelOf, withTransaction } from '../config/db.js';
import { getAdminSession, getCustomerSession, requireAdmin, requireCustomer } from '../middleware/adminAuth.js';
import { OrderError, reserveStock } from '../services/inventory.js';
import { listOrderEmails, queueOrderEmail } from '../services/orderEmails.js';
import { quoteOrder } from '../services/orderPricing.js';
import {
  CANCEL_REASON, MANUAL_PAYMENT_WINDOW_MS, PAYOS_PAYMENT_WINDOW_MS, changeStatus, deleteOrder, findOrder,
} from '../services/orders.js';
import {
  cancelPaymentLink, createPaymentLink, getPublicBaseUrl, isPayosConfigured, payosOrderCodeOf,
} from '../services/payos.js';

const router = Router();

const PAYOS_DESCRIPTION_PREFIX = 'N'; // nội dung chuyển khoản tối đa 9 ký tự: "N" + 8 chữ số của mã đơn
const MAX_BUYER_NAME_LENGTH = 100;

const deadlineAfter = (windowMs) => new Date(Date.now() + windowMs).toISOString();

// Tạo link thanh toán payOS cho đơn VietQR. Lỗi payOS không làm mất đơn: đơn quay về luồng QR thủ công.
async function attachPayosPayment(req, orderId, { total, customerName, phone }) {
  if (!isPayosConfigured()) return;
  const base = getPublicBaseUrl(req);
  if (!base) {
    console.error('[payOS] Thiếu PUBLIC_BASE_URL nên không tạo link thanh toán; đơn dùng QR thủ công.');
    return;
  }
  const orderCode = payosOrderCodeOf(orderId);
  const deadline = deadlineAfter(PAYOS_PAYMENT_WINDOW_MS);
  try {
    const link = await createPaymentLink({
      orderCode,
      amount: total,
      description: `${PAYOS_DESCRIPTION_PREFIX}${orderCode}`,
      returnUrl: `${base}/index.html`,
      cancelUrl: `${base}/index.html`,
      buyerName: String(customerName || '').slice(0, MAX_BUYER_NAME_LENGTH),
      buyerPhone: phone,
      expiredAt: Math.floor(Date.parse(deadline) / 1000),
    });
    // Admin có thể hủy/xóa đơn trong lúc chờ payOS: khi đó phải hủy link vừa tạo để khách không chuyển tiền nhầm
    const current = findOrder(orderId);
    if (!current || statusCodeOf(current.trang_thai) === 'cancelled') {
      await cancelPaymentLink(orderCode, CANCEL_REASON);
      return;
    }
    db.prepare('UPDATE don_hang SET payos_thong_tin = ?, han_thanh_toan = ? WHERE ma_don_hang = ?')
      .run(JSON.stringify(link), deadline, orderId);
  } catch (err) {
    console.error(`[payOS] Lỗi khi tạo hoặc hủy link thanh toán của đơn ${orderId}:`, err.message);
  }
}

const ORDER_ID_PREFIX = 'NET';
const ORDER_ID_DIGITS = 8;
const MAX_ID_ATTEMPTS = 20;
const AWAITING_QR_STATUS = 'Chờ thanh toán VietQR';
const DEFAULT_STATUS = 'Chờ xác nhận';

const PHONE_PATTERN = /^\+?\d{9,15}$/;
const MAX_NAME_LENGTH = 100;
const MAX_ADDRESS_LENGTH = 200;
const MAX_AREA_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;
const MAX_METHOD_LENGTH = 60;

const PAYMENT_METHOD_LABELS = new Map([
  ['cod', 'Thanh toán khi nhận hàng (COD)'],
  ['vietqr', 'Chuyển khoản VietQR'],
]);

const clean = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

// Mã đơn do server cấp: tiền tố + chữ số ngẫu nhiên an toàn, đảm bảo không trùng.
function generateUniqueOrderId() {
  for (let i = 0; i < MAX_ID_ATTEMPTS; i += 1) {
    const candidate = ORDER_ID_PREFIX + crypto.randomInt(10 ** (ORDER_ID_DIGITS - 1), 10 ** ORDER_ID_DIGITS);
    if (!findOrder(candidate)) return candidate;
  }
  throw new Error('Không tạo được mã đơn hàng duy nhất');
}

// GET /api/orders - khách tra theo số điện thoại; xem toàn bộ đơn cần đăng nhập admin
router.get('/', (req, res) => {
  const { phone, customerPhone } = req.query;
  const targetPhone = phone || customerPhone;

  const isAdmin = Boolean(getAdminSession(req));
  if (!targetPhone && !isAdmin) {
    return res.json([]);
  }
  // Khách chỉ xem được đơn của chính số điện thoại đã đăng nhập
  if (targetPhone && !isAdmin && getCustomerSession(req)?.sub !== String(targetPhone)) {
    return res.status(401).json({ message: 'Vui lòng đăng nhập để xem đơn hàng.' });
  }

  let rows;
  if (targetPhone) {
    rows = db.prepare('SELECT * FROM don_hang WHERE so_dien_thoai = ? ORDER BY ngay_tao DESC').all(targetPhone);
  } else {
    rows = db.prepare('SELECT * FROM don_hang ORDER BY ngay_tao DESC').all();
  }
  res.json(rows.map(formatOrder));
});

// GET /api/orders/:id - admin, hoặc khách đã đăng nhập và là chủ đơn
router.get('/:id', (req, res) => {
  const row = findOrder(req.params.id);
  const isOwner = row && getCustomerSession(req)?.sub === row.so_dien_thoai;
  if (!row || (!isOwner && !getAdminSession(req))) {
    return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
  }
  res.json(formatOrder(row));
});

// GET /api/orders/:id/emails - nhật ký email báo trạng thái của đơn, chỉ admin
router.get('/:id/emails', requireAdmin, (req, res) => {
  const row = findOrder(req.params.id);
  if (!row) throw new OrderError('Không tìm thấy đơn hàng', 404);
  res.json(listOrderEmails(row.ma_don_hang));
});

// Đơn luôn gắn với tài khoản đang đăng nhập để chặn đơn rác từ khách vãng lai
function requireAccount(req) {
  const session = getCustomerSession(req);
  if (!session) throw new OrderError('Vui lòng đăng nhập hoặc tạo tài khoản để đặt hàng.', 401);
  const user = db.prepare('SELECT * FROM nguoi_dung WHERE so_dien_thoai = ?').get(session.sub);
  if (!user) throw new OrderError('Số điện thoại này chưa được đăng ký tài khoản. Vui lòng đăng ký để đặt hàng.', 403);
  return user;
}

function rejectRapidOrders(accountPhone) {
  const recent = db.prepare(`
    SELECT 1 FROM don_hang
    WHERE so_dien_thoai = ? AND datetime(ngay_tao) >= datetime('now', '-15 seconds')
  `).get(accountPhone);
  if (recent) throw new OrderError('Bạn vừa tạo đơn hàng cách đây ít giây. Vui lòng chờ 15 giây trước khi đặt đơn tiếp theo.', 429);
}

// Người nhận có thể khác chủ tài khoản; địa chỉ phải đủ số nhà, phường/xã và tỉnh/thành
function readDelivery(body, user) {
  const street = clean(body.address ?? body.diaChi, MAX_ADDRESS_LENGTH);
  const ward = clean(body.ward ?? body.district, MAX_AREA_LENGTH);
  const city = clean(body.city ?? body.tinhThanh, MAX_AREA_LENGTH);
  if (!street || !ward || !city) {
    throw new OrderError('Vui lòng nhập đủ địa chỉ, phường/xã và tỉnh/thành phố nhận hàng.');
  }
  const phone = String(body.phone || user.so_dien_thoai).replace(/[\s.-]/g, '');
  if (!PHONE_PATTERN.test(phone)) throw new OrderError('Số điện thoại người nhận không hợp lệ.');
  return {
    name: clean(body.customerName ?? body.tenKhachHang, MAX_NAME_LENGTH) || user.ho_ten,
    phone,
    address: `${street}, ${ward}, ${city}`,
    note: clean(body.note ?? body.ghiChu, MAX_NOTE_LENGTH),
  };
}

function insertOrder({ user, delivery, quote, paymentMethod }) {
  const id = generateUniqueOrderId();
  // Trạng thái ban đầu do server quyết định, không tin dữ liệu khách gửi
  const isQr = paymentMethod === 'vietqr';
  const status = isQr ? AWAITING_QR_STATUS : DEFAULT_STATUS;
  db.prepare(`
    INSERT INTO don_hang (
      ma_don_hang, ten_khach_hang, so_dien_thoai, sdt_nguoi_nhan, dia_chi, ghi_chu, phuong_thuc_thanh_toan,
      danh_sach_san_pham, tam_tinh, phi_van_chuyen, tien_giam, tong_tien, trang_thai, ma_voucher, ma_nguoi_dung,
      han_thanh_toan, da_tru_kho
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    id, delivery.name, user.so_dien_thoai, delivery.phone, delivery.address, delivery.note,
    PAYMENT_METHOD_LABELS.get(paymentMethod),
    JSON.stringify(quote.lines), quote.subtotal, quote.shippingFee, quote.discount, quote.total, status, quote.voucherCode, user.id,
    isQr ? deadlineAfter(MANUAL_PAYMENT_WINDOW_MS) : null, // có link payOS thì rút ngắn khi tạo link xong
  );
  return id;
}

// POST /api/orders - khách chọn sản phẩm, phiên bản, số lượng; mọi số tiền do server tính
router.post('/', async (req, res) => {
  const body = req.body || {};
  const user = requireAccount(req);
  rejectRapidOrders(user.so_dien_thoai);

  const delivery = readDelivery(body, user);
  const paymentMethod = clean(body.paymentMethod ?? body.phuongThucThanhToan, MAX_METHOD_LENGTH) || 'cod';
  if (!PAYMENT_METHOD_LABELS.has(paymentMethod)) throw new OrderError('Phương thức thanh toán không được hỗ trợ.');
  const quote = quoteOrder({
    items: body.items ?? body.danhSachSanPham,
    shippingMethod: body.shippingMethod,
    voucherCode: body.voucherCode ?? body.maVoucher,
    customerPhone: user.so_dien_thoai,
  });
  // Không dùng tổng tiền khách gửi, chỉ so để khách không bị tính khác số tiền đang hiển thị
  if (Number(body.total ?? body.tongTien) !== quote.total) {
    throw new OrderError('Tổng tiền đơn hàng không khớp giá hiện tại. Vui lòng tải lại trang và thử lại.');
  }

  const id = withTransaction(() => {
    reserveStock(quote.lines);
    return insertOrder({ user, delivery, quote, paymentMethod });
  });

  if (paymentMethod === 'vietqr') {
    await attachPayosPayment(req, id, { total: quote.total, customerName: delivery.name, phone: delivery.phone });
  }
  const created = findOrder(id);
  if (!created) throw new OrderError('Đơn hàng đã bị cửa hàng xóa. Vui lòng liên hệ hotline.', 409);
  queueOrderEmail(created.ma_don_hang, 'placed'); // sau bước payOS vì hạn thanh toán trong email lấy từ đó
  res.status(201).json(formatOrder(created));
});

// POST /api/orders/:id/cancel - khách tự hủy đơn của mình khi cửa hàng chưa xử lý
router.post('/:id/cancel', requireCustomer, (req, res) => {
  const row = findOrder(req.params.id);
  if (!row || row.so_dien_thoai !== req.customer.sub) throw new OrderError('Không tìm thấy đơn hàng.', 404);
  if (!canCustomerCancel(row)) {
    throw new OrderError('Đơn hàng đã được xử lý, đã thanh toán hoặc đã hủy nên không thể tự hủy. Vui lòng liên hệ hotline.', 409);
  }
  const reason = clean(req.body?.reason, MAX_NOTE_LENGTH) || 'Khách hàng yêu cầu hủy';
  res.json(formatOrder(changeStatus(row, statusLabelOf('cancelled'), reason)));
});

// PUT /api/orders/:id/status - admin (guardWrites đã chặn)
router.put('/:id/status', (req, res) => {
  const label = statusLabelOf(String(req.body?.status || req.body?.trangThai || ''));
  if (!label) throw new OrderError('Trạng thái đơn hàng không hợp lệ.');
  const row = findOrder(req.params.id);
  if (!row) throw new OrderError('Không tìm thấy đơn hàng để cập nhật', 404);
  res.json(formatOrder(changeStatus(row, label)));
});

// DELETE /api/orders/:id - admin. Đơn chưa giao thì trả hàng về kho
router.delete('/:id', (req, res) => {
  const row = findOrder(req.params.id);
  if (row) deleteOrder(row);
  res.json({ success: true, id: req.params.id.replace(/^#+/, '') });
});

// Lỗi nghiệp vụ trả thông báo cho người dùng; lỗi khác chuyển cho error handler chung
router.use((err, req, res, next) => {
  if (!(err instanceof OrderError)) return next(err);
  res.status(err.status).json({ success: false, message: err.message });
});

export default router;
