// Gộp vào admin.html bởi scripts/build_admin.py; dùng Icon, formatVND, formatDate, adminFetch, ADMIN_API_BASE khai báo ở đó.
const CUSTOMER_SORTS = {
  newest: { label: "Mới đăng ký", compare: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) },
  spent: { label: "Chi tiêu nhiều nhất", compare: (a, b) => b.totalSpent - a.totalSpent },
  orders: { label: "Nhiều đơn nhất", compare: (a, b) => b.orderCount - a.orderCount },
};

function customerSheets(customers) {
  return [{
    name: "Khách hàng",
    header: ["Họ tên", "Số điện thoại", "Email", "Ngày đăng ký", "Số đơn", "Đơn hủy", "Đã chi (đ)", "Đơn gần nhất"],
    rows: customers.map((c) => [
      c.name, c.phone, c.email, formatDate(c.createdAt), c.orderCount, c.cancelledCount, c.totalSpent, c.lastOrderAt ? formatDate(c.lastOrderAt) : "",
    ]),
  }];
}

function CustomersPanel({ onViewOrders, onError }) {
  const [customers, setCustomers] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  useEffect(() => {
    adminFetch(`${ADMIN_API_BASE}/admin/customers`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Máy chủ trả lỗi ${res.status}`))))
      .then(setCustomers)
      .catch((err) => setLoadError(err.message));
  }, []);

  if (loadError) return <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">Không tải được danh sách khách hàng: {loadError}</div>;
  if (!customers) return <div className="p-6 bg-white rounded-2xl border border-[#E5E8EC] text-xs text-[#707783]">Đang tải danh sách khách hàng...</div>;

  const keyword = search.trim().toLowerCase();
  const visible = customers
    .filter((c) => [c.name, c.phone, c.email].some((text) => text.toLowerCase().includes(keyword)))
    .sort(CUSTOMER_SORTS[sortBy].compare);

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-[#E5E8EC] flex flex-wrap items-center gap-3 shadow-2xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm tên, SĐT, email..."
          aria-label="Tìm khách hàng"
          className="flex-1 min-w-[180px] px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
        />
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sắp xếp" className="px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl bg-white">
          {Object.entries(CUSTOMER_SORTS).map(([id, sort]) => <option key={id} value={id}>{sort.label}</option>)}
        </select>
        <ExportButton fileName="khach-hang" getSheets={() => customerSheets(visible)} onError={onError} disabled={visible.length === 0} />
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-x-auto shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F8FAFC] border-b border-[#E5E8EC] text-[#707783] font-bold">
            <tr>
              <th className="p-4">Khách hàng</th>
              <th className="p-4">Đăng ký</th>
              <th className="p-4 text-right">Số đơn</th>
              <th className="p-4 text-right">Đã chi</th>
              <th className="p-4">Đơn gần nhất</th>
              <th className="p-4" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E8EC]">
            {visible.map((c) => (
              <tr key={c.id}>
                <td className="p-4">
                  <div className="font-bold text-[#141923]">{c.name}</div>
                  <div className="text-[#707783]">{c.phone}{c.email && ` · ${c.email}`}</div>
                </td>
                <td className="p-4 text-[#707783] whitespace-nowrap">{formatDate(c.createdAt)}</td>
                <td className="p-4 text-right tabular-nums">{c.orderCount}{c.cancelledCount > 0 && <span className="text-[#707783]"> ({c.cancelledCount} hủy)</span>}</td>
                <td className="p-4 text-right font-bold tabular-nums whitespace-nowrap">{formatVND(c.totalSpent)}</td>
                <td className="p-4 text-[#707783] whitespace-nowrap">{c.lastOrderAt ? formatDate(c.lastOrderAt) : "Chưa đặt"}</td>
                <td className="p-4 text-right">
                  {c.orderCount > 0 && (
                    <button type="button" onClick={() => onViewOrders(c.phone)} className="font-bold text-[#0275A9] hover:underline cursor-pointer whitespace-nowrap">Xem đơn</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <div className="p-8 text-center text-xs text-[#707783]">{customers.length === 0 ? "Chưa có khách nào đăng ký." : "Không tìm thấy khách phù hợp."}</div>}
      </div>
    </div>
  );
}
