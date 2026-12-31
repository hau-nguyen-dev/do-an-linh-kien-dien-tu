// Nội dung email báo trạng thái đơn hàng: hàm thuần, nhận đơn đã qua formatOrder và trả về { subject, html }.
import { emailLayout, escapeHtml } from './html.js';

const BRAND = 'nét. Tech Store';
const TEXT_STYLE = 'font-size:14px;line-height:1.6;color:#707783;margin:0 0 16px 0;';
const CELL_STYLE = 'padding:8px 0;font-size:13px;border-bottom:1px solid #E5E8EC;';

const formatMoney = (amount) => `${(Number(amount) || 0).toLocaleString('vi-VN')}₫`;
const formatDateTime = (iso) => new Date(iso).toLocaleString('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
});

const paragraph = (html) => `    <p style="${TEXT_STYLE}">${html}</p>`;

function itemRow(item) {
  const variant = item.variantName ? `<br><span style="color:#707783;">${escapeHtml(item.variantName)}</span>` : '';
  return `<tr><td style="${CELL_STYLE}">${escapeHtml(item.name)}${variant}</td>`
    + `<td style="${CELL_STYLE}text-align:center;">x${Number(item.quantity) || 0}</td>`
    + `<td style="${CELL_STYLE}text-align:right;">${formatMoney(item.price * item.quantity)}</td></tr>`;
}

const amountRow = (label, value, style = '') =>
  `<tr><td colspan="2" style="padding:6px 0;font-size:13px;${style}">${label}</td><td style="padding:6px 0;font-size:13px;text-align:right;${style}">${value}</td></tr>`;

function orderTable(order) {
  return [
    '    <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">',
    ...order.items.map(itemRow),
    amountRow('Tạm tính', formatMoney(order.subtotal)),
    order.discount > 0 ? amountRow('Giảm giá', `-${formatMoney(order.discount)}`) : '',
    amountRow('Phí giao hàng', order.shippingFee > 0 ? formatMoney(order.shippingFee) : 'Miễn phí'),
    amountRow('Tổng cộng', formatMoney(order.total), 'font-weight:bold;color:#0275A9;'),
    '    </table>',
  ].join('\n');
}

const deliveryInfo = (order) =>
  paragraph(`<strong>Giao tới:</strong> ${escapeHtml(order.address)}<br><strong>Điện thoại:</strong> ${escapeHtml(order.recipientPhone)}`);

function placedContent(order) {
  const deadline = order.paymentMethod === 'vietqr' && order.paymentDeadline
    ? paragraph(`Vui lòng thanh toán trước <strong>${formatDateTime(order.paymentDeadline)}</strong>. Quá thời hạn này, đơn sẽ tự động hủy.`)
    : '';
  return [
    paragraph('Cảm ơn bạn đã đặt hàng. Cửa hàng đã nhận được đơn của bạn.'),
    deadline,
    orderTable(order),
    paragraph(`<strong>Thanh toán:</strong> ${escapeHtml(order.paymentMethodLabel)}`),
    deliveryInfo(order),
  ];
}

function shippingContent(order) {
  const cashNote = order.paymentMethod === 'cod' && !order.isPaid
    ? paragraph(`Vui lòng chuẩn bị <strong>${formatMoney(order.total)}</strong> để trả cho người giao hàng.`)
    : '';
  return [paragraph('Đơn hàng đang trên đường tới bạn.'), cashNote, deliveryInfo(order)];
}

function cancelledContent(order, hotline) {
  const refund = order.isPaid
    ? paragraph(`Đơn này đã thanh toán ${formatMoney(order.total)}. Vui lòng gọi <strong>${escapeHtml(hotline)}</strong> để được hỗ trợ hoàn tiền.`)
    : '';
  return [
    paragraph('Đơn hàng của bạn đã bị hủy.'),
    order.cancelReason ? paragraph(`<strong>Lý do:</strong> ${escapeHtml(order.cancelReason)}`) : '',
    refund,
  ];
}

/** Các mốc có gửi email, theo tên mốc lưu trong bảng email_don_hang. */
const TEMPLATES = {
  placed: { title: 'Đã nhận đơn hàng', content: placedContent },
  paid: {
    title: 'Đã nhận thanh toán đơn hàng',
    content: (order) => [paragraph(`Cửa hàng đã nhận <strong>${formatMoney(order.total)}</strong> và đang chuẩn bị hàng cho bạn.`), deliveryInfo(order)],
  },
  shipping: { title: 'Đang giao đơn hàng', content: shippingContent },
  delivered: {
    title: 'Đã giao đơn hàng',
    content: () => [paragraph('Cảm ơn bạn đã mua hàng. Nếu hài lòng với sản phẩm, bạn hãy dành ít phút viết đánh giá trên trang sản phẩm nhé.')],
  },
  cancelled: { title: 'Đã hủy đơn hàng', content: cancelledContent },
};

export function renderOrderEmail({ event, order, hotline, baseUrl }) {
  const { title, content } = TEMPLATES[event];
  const link = baseUrl
    ? `    <p style="margin:0 0 20px 0;"><a href="${escapeHtml(`${baseUrl}/index.html#/orders`)}" style="display:inline-block;background:#0275A9;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:bold;padding:11px 20px;border-radius:10px;">Xem đơn hàng</a></p>`
    : '';
  const html = emailLayout([
    `    <h2 style="font-size:17px;margin:0 0 4px 0;color:#141923;">${title}</h2>`,
    `    <p style="font-size:13px;color:#0275A9;font-weight:bold;margin:0 0 16px 0;">Mã đơn: ${escapeHtml(order.id)}</p>`,
    paragraph(`Chào ${escapeHtml(order.customerName)},`),
    ...content(order, hotline),
    link,
    `    <p style="font-size:12px;color:#707783;line-height:1.5;margin:0;">Cần hỗ trợ, vui lòng gọi ${escapeHtml(hotline)}.</p>`,
  ].filter(Boolean).join('\n'));
  return { subject: `${title} ${order.id} — ${BRAND}`, html };
}
