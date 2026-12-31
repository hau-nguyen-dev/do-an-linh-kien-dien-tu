// Gộp vào admin.html bởi scripts/build_admin.py; dùng adminFetch, ADMIN_API_BASE, formatDate khai báo ở đó.
const ORDER_EMAIL_REFRESH_MS = 5000;

const ORDER_EMAIL_EVENTS = {
  placed: "Đã nhận đơn",
  paid: "Đã nhận tiền",
  shipping: "Đang giao",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
};

const ORDER_EMAIL_STATUSES = {
  pending: { label: "Đang chờ gửi", className: "bg-amber-50 text-amber-700 border-amber-200" },
  sent: { label: "Đã gửi", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  failed: { label: "Gửi lỗi", className: "bg-rose-50 text-rose-700 border-rose-200" },
  skipped: { label: "Không gửi", className: "bg-slate-50 text-slate-600 border-slate-200" },
};

/** Nhật ký email báo trạng thái trong cửa sổ chi tiết đơn; tự cập nhật vì email được gửi ở chế độ nền. */
function OrderEmailLog({ orderId, orderStatus }) {
  const [entries, setEntries] = useState(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      try {
        const res = await adminFetch(`${ADMIN_API_BASE}/orders/${encodeURIComponent(orderId)}/emails`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (isCurrent) {
          setEntries(data);
          setHasError(false);
        }
      } catch (err) {
        console.error("[OrderEmailLog] Lỗi:", err);
        if (isCurrent) setHasError(true);
      }
    };
    load();
    const timer = setInterval(load, ORDER_EMAIL_REFRESH_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [orderId, orderStatus]);

  // Ẩn khi in: cửa sổ này cũng là phiếu giao hàng đưa cho khách
  return (
    <div className="print:hidden">
      <div className="font-bold text-[#141923] mb-2">Email gửi khách:</div>
      {hasError && <p className="text-rose-700">Không tải được nhật ký email.</p>}
      {!hasError && entries && entries.length === 0 && (
        <p className="text-[#707783]">Chưa có email nào. Chỉ tài khoản có email đã xác thực mới nhận được thông báo.</p>
      )}
      {!hasError && entries && entries.length > 0 && (
        <ul className="divide-y divide-[#E5E8EC] border border-[#E5E8EC] rounded-xl overflow-hidden">
          {entries.map((entry) => {
            const status = ORDER_EMAIL_STATUSES[entry.status] || ORDER_EMAIL_STATUSES.pending;
            return (
              <li key={entry.id} className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#141923]">{ORDER_EMAIL_EVENTS[entry.event] || entry.event}</div>
                  {entry.sentAt && <div className="text-[#707783]">{formatDate(entry.sentAt)}</div>}
                  {entry.error && <div className="text-[#707783] break-words">{entry.error}</div>}
                </div>
                <span className={"shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold " + status.className}>{status.label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
