// Gộp vào admin.html bởi scripts/build_admin.py; dùng Icon, formatDate, adminSend khai báo ở đó.
const SUPPORT_TICKET_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "Mới", label: "Mới" },
  { id: "Đang xử lý", label: "Đang xử lý" },
  { id: "Đã xong", label: "Đã xong" },
];

const SUPPORT_STATUS_CLASSES = {
  "Mới": "bg-rose-50 text-rose-700 border-rose-200",
  "Đang xử lý": "bg-amber-50 text-amber-700 border-amber-200",
  "Đã xong": "bg-emerald-50 text-emerald-700 border-emerald-200",
};

function SupportPanel({ tickets = [], onTicketsChanged, onShowToast, onViewOrders }) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState({});
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);

  const visible = tickets
    .filter((t) => statusFilter === "all" || t.status === statusFilter)
    .filter((t) => {
      const kw = search.trim().toLowerCase();
      if (!kw) return true;
      return [t.name, t.phone, t.message, t.adminNote].some((text) => String(text || "").toLowerCase().includes(kw));
    });

  const draftOf = (ticket) => drafts[ticket.id] || { status: ticket.status, adminNote: ticket.adminNote || "" };

  const setDraft = (id, patch, base) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || base), ...patch },
    }));
  };

  const handleSaveTicket = async (ticket) => {
    const draft = draftOf(ticket);
    try {
      const res = await adminSend("PUT", `/support/tickets/${ticket.id}`, {
        status: draft.status,
        adminNote: draft.adminNote,
      });
      onTicketsChanged((prev) => prev.map((item) => (item.id === ticket.id ? res.ticket : item)));
      onShowToast?.("Đã cập nhật phiếu hỗ trợ!", "success");
    } catch (err) {
      onShowToast?.(`Chưa lưu được phiếu hỗ trợ: ${err.message}`, "error");
    }
  };

  const handleDeleteTicket = async (ticketId) => {
    if (!confirm("Xóa phiếu hỗ trợ này khỏi hệ thống?")) return;
    try {
      await adminSend("DELETE", `/support/tickets/${ticketId}`);
      onTicketsChanged((prev) => prev.filter((item) => item.id !== ticketId));
      onShowToast?.("Đã xóa phiếu hỗ trợ!", "success");
    } catch (err) {
      onShowToast?.(`Chưa xóa được phiếu hỗ trợ: ${err.message}`, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-[#E5E8EC] flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {SUPPORT_TICKET_FILTERS.map((f) => {
            const count = f.id === "all" ? tickets.length : tickets.filter((t) => t.status === f.id).length;
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#161E3E] text-white"
                    : "bg-[#F5F6F8] text-[#707783] hover:bg-[#E5E8EC] hover:text-[#141923]"
                }`}
              >
                {f.label} ({count})
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm tên, SĐT, nội dung..."
          className="flex-1 min-w-[200px] max-w-xs px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
        />
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E8EC] p-10 text-center text-xs text-[#707783]">
          {tickets.length === 0
            ? "Chưa có yêu cầu hỗ trợ nào từ chatbot khách hàng."
            : "Không có phiếu hỗ trợ nào khớp bộ lọc hiện tại."}
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((ticket) => {
            const draft = draftOf(ticket);
            const hasHistory = Array.isArray(ticket.history) && ticket.history.length > 0;
            const isExpanded = expandedHistoryId === ticket.id;

            return (
              <div key={ticket.id} className="bg-white rounded-2xl border border-[#E5E8EC] p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F3F5] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-[#161E3E] text-white text-[10px] font-bold">
                        #HT-{ticket.id}
                      </span>
                      <span className="text-sm font-extrabold text-[#141923]">{ticket.name}</span>
                      <span className="text-xs font-bold text-[#0275A9]">{ticket.phone}</span>
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${SUPPORT_STATUS_CLASSES[ticket.status] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                        {ticket.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#707783]">
                      Gửi lúc: {formatDate(ticket.createdAt)}
                      {ticket.updatedAt && ticket.updatedAt !== ticket.createdAt && ` · Cập nhật: ${formatDate(ticket.updatedAt)}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onViewOrders?.(ticket.phone)}
                      className="px-3 py-1.5 rounded-xl bg-[#EAF4FA] hover:bg-[#0275A9] text-[#0275A9] hover:text-white text-xs font-bold transition cursor-pointer"
                    >
                      Tra đơn SĐT này
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTicket(ticket.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E5E8EC] rounded-xl p-3.5 text-xs text-[#141923] leading-relaxed whitespace-pre-line">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#707783] mb-1">Nội dung khách cần hỗ trợ</div>
                  {ticket.message}
                </div>

                {hasHistory && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(isExpanded ? null : ticket.id)}
                      className="text-xs font-bold text-[#0275A9] hover:underline cursor-pointer"
                    >
                      {isExpanded ? "Ẩn đoạn chat trước khi chuyển tiếp" : `Xem lại đoạn chat (${ticket.history.length} tin nhắn)`}
                    </button>
                    {isExpanded && (
                      <div className="mt-2 p-3 rounded-xl bg-[#F5F6F8] border border-[#E5E8EC] space-y-2 max-h-48 overflow-y-auto">
                        {ticket.history.map((h, i) => (
                          <div key={i} className={`text-[11px] ${h.role === "user" ? "text-[#0275A9] font-semibold" : "text-[#141923]"}`}>
                            <span className="font-bold">{h.role === "user" ? "Khách:" : "Bot:"}</span> {h.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs pt-1">
                  <div className="md:col-span-3">
                    <label className="font-bold text-[#141923] block mb-1">Trạng thái xử lý</label>
                    <select
                      value={draft.status}
                      onChange={(e) => setDraft(ticket.id, { status: e.target.value }, draft)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0275A9] focus:outline-none font-semibold"
                    >
                      <option value="Mới">Mới</option>
                      <option value="Đang xử lý">Đang xử lý</option>
                      <option value="Đã xong">Đã xong</option>
                    </select>
                  </div>
                  <div className="md:col-span-7">
                    <label className="font-bold text-[#141923] block mb-1">Ghi chú nội bộ (nhân viên xử lý)</label>
                    <input
                      type="text"
                      value={draft.adminNote}
                      onChange={(e) => setDraft(ticket.id, { adminNote: e.target.value }, draft)}
                      placeholder="VD: Đã gọi tư vấn chốt mẫu iPhone 17 Pro, khách hẹn tối ghé showroom..."
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={() => handleSaveTicket(ticket)}
                      className="w-full px-4 py-2 rounded-xl bg-[#0275A9] hover:bg-[#02628e] text-white font-bold transition cursor-pointer"
                    >
                      Lưu xử lý
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
