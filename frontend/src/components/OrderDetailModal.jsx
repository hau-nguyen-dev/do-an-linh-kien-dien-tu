import React, { useState } from 'react';
import Icon from './Icon.jsx';
import { formatDateTime, formatVND } from '../utils/formatters.js';
import { cartItemLabel } from '../utils/cart.js';
import PaymentQrBox from './PaymentQrBox.jsx';

// Số bước đã hoàn thành trên thanh tiến trình theo mã trạng thái của server
const ORDER_STEPS_DONE = { pending: 1, pending_qr: 1, processing: 2, shipping: 3, delivered: 4 };

export function OrderDetailModal({ order, isOpen, onClose, onCancelOrder, onReorder }) {
  if (!isOpen || !order) return null;

  const isCancelled = order.statusCode === "cancelled";
  const isDelivered = order.statusCode === "delivered";
  const stepsDone = ORDER_STEPS_DONE[order.statusCode] || 1;

  const steps = [
    { label: "Đặt hàng", desc: "Đã tiếp nhận đơn" },
    { label: "Xác nhận", desc: stepsDone > 1 ? "nét. đã duyệt" : "Chờ nét. xác nhận" },
    { label: "Vận chuyển", desc: "Đang giao hàng" },
    { label: "Thành công", desc: "Đã nhận hàng" }
  ].map((step, i) => ({ ...step, done: i < stepsDone }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 relative overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-start pb-4 border-b border-[#E5E8EC]">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-[#0275A9] text-base">#{order.orderId}</span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                isCancelled
                  ? "bg-rose-100 text-rose-700"
                  : isDelivered
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}>
                {order.status}
              </span>
            </div>
            <p className="text-xs text-[#707783] mt-0.5">Đặt lúc: {formatDateTime(order.createdAt)}</p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-[#F5F6F8] hover:bg-[#E5E8EC] flex items-center justify-center text-[#707783] hover:text-[#141923] transition"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {/* Tracking Stepper */}
          <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E5E8EC]">
            <h4 className="text-xs font-bold text-[#141923] mb-3">Tiến trình đơn hàng</h4>
            {isCancelled ? (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <Icon name="x" className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Đơn hàng đã hủy ({order.cancelReason || "Khách hàng yêu cầu hủy"}).</span>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 text-center">
                {steps.map((st, i) => (
                  <div key={i} className="flex flex-col items-center">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-1 ${
                      st.done ? "bg-[#0275A9] text-white" : "bg-gray-200 text-gray-500"
                    }`}>
                      {st.done ? <Icon name="check" className="w-3.5 h-3.5" /> : (i + 1)}
                    </div>
                    <span className="text-[11px] font-semibold text-[#141923]">{st.label}</span>
                    <span className="text-[9px] text-[#707783]">{st.desc}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Delivery Info */}
          <div className="p-4 bg-white border border-[#E5E8EC] rounded-xl space-y-2 text-xs">
            <h4 className="font-bold text-[#141923] flex items-center gap-1.5">
              <Icon name="map-pin" className="w-3.5 h-3.5 text-[#0275A9]" />
              <span>Thông tin nhận hàng</span>
            </h4>
            <div className="text-[#141923] font-semibold">
              {order.customer?.fullName} · {order.customer?.phone}
            </div>
            <div className="text-[#707783]">
              {order.customer?.address}
            </div>
            {order.customer?.note && (
              <div className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded">
                Ghi chú: {order.customer?.note}
              </div>
            )}
          </div>

          {/* Items */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#141923]">Sản phẩm ({order.items.length})</h4>
            {order.items.map((it) => (
              <div key={it.cartItemId} className="p-3 bg-[#F8FAFC] border border-[#E5E8EC] rounded-xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <img src={it.img} alt="" className="w-12 h-12 object-contain bg-white rounded-lg p-1 border border-[#E5E8EC]" />
                  <div>
                    <div className="font-bold text-[#141923]">{it.name}</div>
                    <div className="text-[11px] text-[#707783]">
                      Phân loại: {cartItemLabel(it) || "Tiêu chuẩn"}
                    </div>
                    <div className="text-[11px] text-[#0275A9] font-semibold">
                      SL: {it.quantity} x {formatVND(it.price)}
                    </div>
                  </div>
                </div>
                <span className="font-bold text-[#141923]">{formatVND(it.price * it.quantity)}</span>
              </div>
            ))}
          </div>

          {/* Payment & QR */}
          {order.paymentMethod === "vietqr" && !isCancelled && <PaymentQrBox order={order} />}

          {/* Pricing Summary */}
          <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E5E8EC] space-y-1.5 text-xs">
            <div className="flex justify-between text-[#707783]">
              <span>Tạm tính:</span>
              <span>{formatVND(order.subtotal || order.total)}</span>
            </div>
            <div className="flex justify-between text-[#707783]">
              <span>Phí vận chuyển:</span>
              <span>{order.shippingFee ? formatVND(order.shippingFee) : "Miễn phí (0₫)"}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Giảm giá voucher{order.voucherCode && ` (${order.voucherCode})`}:</span>
                <span>-{formatVND(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#141923] font-bold text-sm pt-2 border-t border-[#E5E8EC]">
              <span>Tổng thanh toán:</span>
              <span className="text-[#0275A9]">{formatVND(order.total)}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-[#E5E8EC] flex justify-between items-center gap-3">
          {order.canCancel ? (
            <button
              onClick={() => {
                if (window.confirm("Bạn có chắc chắn muốn hủy đơn hàng này không?")) {
                  onCancelOrder(order.orderId, "Khách hàng yêu cầu hủy trên web");
                }
              }}
              className="px-4 py-2 border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              Hủy đơn hàng
            </button>
          ) : (
            <span className="text-xs text-[#707783]">
              {isCancelled ? "Đơn đã đóng" : order.status}
            </span>
          )}

          <button
            onClick={() => {
              onReorder(order.items);
              onClose();
            }}
            className="px-4 py-2 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            Mua lại đơn này
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// REUSABLE MODAL: PRODUCT REVIEW SUBMISSION
// =========================================================================
export default OrderDetailModal;
