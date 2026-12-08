// Gộp vào admin.html bởi scripts/build_admin.py; dùng Icon, formatVND, adminFetch, ADMIN_API_BASE khai báo ở đó.
const REPORT_RANGES = [
  { id: "7d", label: "7 ngày", previousLabel: "7 ngày trước đó" },
  { id: "30d", label: "30 ngày", previousLabel: "30 ngày trước đó" },
  { id: "12m", label: "12 tháng", previousLabel: "12 tháng trước đó" },
];
const REPORT_REFRESH_MS = 60_000;
const CHART_TICKS = 4;
const MIN_CHART_TOP = 1_000_000; // để trục vẫn có mốc tròn khi chưa có doanh thu
const MAX_AXIS_LABELS = 6; // vừa bề ngang điện thoại
const LOW_STOCK_VISIBLE = 8;
const CARD = "bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs";

// "2026-12-09" -> "09/12"; "2026-12" -> "12/2026"
function formatBucket(key) {
  const [year, month, day] = key.split("-");
  return day ? `${day}/${month}` : `${month}/${year}`;
}

// Nhãn trục hoành cần ngắn: "2026-12" -> "T12"
function formatAxisLabel(key) {
  const [, month, day] = key.split("-");
  return day ? formatBucket(key) : `T${Number(month)}`;
}

function formatCompactVND(amount) {
  const format = (value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  if (amount >= 1e9) return `${format(amount / 1e9)} tỷ`;
  if (amount >= 1e6) return `${format(amount / 1e6)} tr`;
  if (amount >= 1e3) return `${format(amount / 1e3)}k`;
  return format(amount);
}

/** Mốc trục tung tròn số (1, 2, 2,5 hoặc 5 nhân lũy thừa 10) lớn hơn hoặc bằng giá trị cao nhất */
function niceStep(maxValue) {
  const rough = Math.max(maxValue, MIN_CHART_TOP) / CHART_TICKS;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10].map((n) => n * power).find((step) => step >= rough);
}

function RevenueChart({ buckets }) {
  const [activeKey, setActiveKey] = useState(null);
  const step = niceStep(Math.max(...buckets.map((b) => b.revenue)));
  const top = step * CHART_TICKS;
  const labelEvery = Math.ceil(buckets.length / MAX_AXIS_LABELS);
  const ticks = Array.from({ length: CHART_TICKS + 1 }, (_, i) => i * step);

  return (
    <div className="flex gap-3 text-[11px] text-[#707783]">
      <div className="relative w-12 h-56 shrink-0" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(tick / top) * 100}%` }}>
            {formatCompactVND(tick)}
          </span>
        ))}
      </div>
      <div className="flex-1 min-w-0">
        <div className="relative h-56">
          {ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 border-t border-[#EEF0F3]" style={{ bottom: `${(tick / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {buckets.map((bucket, index) => {
              const isActive = activeKey === bucket.key;
              const isRightHalf = index > buckets.length / 2;
              return (
                <div
                  key={bucket.key}
                  tabIndex={0}
                  role="img"
                  aria-label={`${formatBucket(bucket.key)}: ${formatVND(bucket.revenue)}, ${bucket.orders} đơn`}
                  onPointerEnter={() => setActiveKey(bucket.key)}
                  onPointerLeave={() => setActiveKey(null)}
                  onFocus={() => setActiveKey(bucket.key)}
                  onBlur={() => setActiveKey(null)}
                  className="relative flex-1 h-full flex items-end justify-center px-px outline-none"
                >
                  <div
                    className={`w-full max-w-[24px] rounded-t transition-colors ${isActive ? "bg-[#02628e]" : "bg-[#0275A9]"}`}
                    style={{ height: `${(bucket.revenue / top) * 100}%`, minHeight: bucket.revenue > 0 ? 2 : 0 }}
                  />
                  {isActive && (
                    <div className={`absolute top-0 z-10 px-3 py-2 bg-[#141923] text-white rounded-lg shadow-lg whitespace-nowrap pointer-events-none ${isRightHalf ? "right-1/2" : "left-1/2"}`}>
                      <div className="font-bold text-xs">{formatVND(bucket.revenue)}</div>
                      <div className="opacity-80">{formatBucket(bucket.key)} · {bucket.orders} đơn</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex mt-2" aria-hidden="true">
          {buckets.map((bucket, index) => (
            <div key={bucket.key} className="flex-1 min-w-0 flex justify-center">
              {(buckets.length - 1 - index) % labelEvery === 0 && <span className="whitespace-nowrap">{formatAxisLabel(bucket.key)}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RevenueTable({ buckets }) {
  return (
    <div className="max-h-64 overflow-y-auto">
      <table className="w-full text-xs text-left">
        <thead className="text-[#707783] sticky top-0 bg-white">
          <tr><th className="py-2">Thời gian</th><th className="py-2 text-right">Đơn đã giao</th><th className="py-2 text-right">Doanh thu</th></tr>
        </thead>
        <tbody className="divide-y divide-[#F1F3F5] tabular-nums">
          {[...buckets].reverse().map((b) => (
            <tr key={b.key}><td className="py-2">{formatBucket(b.key)}</td><td className="py-2 text-right">{b.orders}</td><td className="py-2 text-right font-bold">{formatVND(b.revenue)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatTile({ label, value, note, onClick }) {
  const content = (
    <>
      <div className="text-xs font-bold text-[#707783] mb-2">{label}</div>
      <div className="text-2xl font-black text-[#141923] tracking-tight">{value}</div>
      <div className="text-[11px] text-[#707783] mt-1">{note}</div>
    </>
  );
  const className = "p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs text-left";
  return onClick
    ? <button type="button" onClick={onClick} className={`${className} hover:border-[#0275A9] transition cursor-pointer`}>{content}</button>
    : <div className={className}>{content}</div>;
}

function RevenueDelta({ current, previous, previousLabel }) {
  if (previous === 0) return <span>Chưa có doanh thu trong {previousLabel}</span>;
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return <span>Bằng {previousLabel}</span>;
  const isUp = percent > 0;
  return (
    <span>
      <span className={`font-bold ${isUp ? "text-emerald-700" : "text-rose-700"}`}>{isUp ? "▲ Tăng" : "▼ Giảm"} {Math.abs(percent).toLocaleString("vi-VN")}%</span>
      {" "}so với {previousLabel}
    </span>
  );
}

function TopProducts({ products }) {
  return (
    <section className={CARD}>
      <h3 className="font-extrabold text-sm text-[#141923]">Hàng bán chạy</h3>
      <p className="text-xs text-[#707783] mt-0.5 mb-3">Theo số lượng trong đơn đã giao, tiền hàng chưa trừ voucher</p>
      {products.length === 0 ? (
        <p className="text-xs text-[#707783] py-4">Chưa có đơn đã giao trong khoảng này.</p>
      ) : (
        <ol className="divide-y divide-[#F1F3F5] text-xs">
          {products.map((p, index) => (
            <li key={p.productId} className="py-2.5 flex items-center gap-3">
              <span className="w-5 text-[#707783] font-bold">{index + 1}</span>
              <span className="flex-1 min-w-0 truncate font-bold text-[#141923]">{p.name}</span>
              <span className="text-[#707783] whitespace-nowrap">{p.quantity} chiếc</span>
              <span className="w-28 text-right font-bold tabular-nums">{formatVND(p.revenue)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function LowStock({ items, onOpenProducts }) {
  const hiddenCount = items.length - LOW_STOCK_VISIBLE;
  return (
    <section className={CARD}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-extrabold text-sm text-[#141923]">Sắp hết hàng</h3>
          <p className="text-xs text-[#707783] mt-0.5">Sản phẩm đang bán còn từ 5 chiếc trở xuống</p>
        </div>
        <button type="button" onClick={onOpenProducts} className="text-xs font-bold text-[#0275A9] hover:underline cursor-pointer whitespace-nowrap">Mở kho</button>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-[#707783] py-4">Mọi sản phẩm đều còn đủ hàng.</p>
      ) : (
        <ul className="divide-y divide-[#F1F3F5] text-xs">
          {items.slice(0, LOW_STOCK_VISIBLE).map((item) => (
            <li key={`${item.productId}|${item.variantName}`} className="py-2.5 flex items-center justify-between gap-3">
              <span className="min-w-0 truncate"><span className="font-bold text-[#141923]">{item.name}</span>{item.variantName && <span className="text-[#707783]"> · {item.variantName}</span>}</span>
              <span className={`px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${item.stock <= 0 ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>
                {item.stock <= 0 ? "Hết hàng" : `Còn ${item.stock}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {hiddenCount > 0 && <p className="text-[11px] text-[#707783] pt-2">và {hiddenCount} phiên bản khác</p>}
    </section>
  );
}

function reportSheets({ buckets, topProducts, lowStock }) {
  return [
    { name: "Doanh thu", header: ["Thời gian", "Đơn đã giao", "Doanh thu (đ)"], rows: buckets.map((b) => [formatBucket(b.key), b.orders, b.revenue]) },
    { name: "Bán chạy", header: ["Sản phẩm", "Số lượng", "Tiền hàng (đ)"], rows: topProducts.map((p) => [p.name, p.quantity, p.revenue]) },
    { name: "Sắp hết hàng", header: ["Sản phẩm", "Phiên bản", "Tồn kho"], rows: lowStock.map((i) => [i.name, i.variantName, i.stock]) },
  ];
}

function ReportsPanel({ pendingOrdersCount, onOpenOrders, onOpenProducts, onError }) {
  const [range, setRange] = useState("30d");
  const [report, setReport] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [isTableView, setIsTableView] = useState(false);

  useEffect(() => {
    let isCurrent = true; // bỏ kết quả của khoảng thời gian cũ nếu admin đã chọn khoảng khác
    const load = () => adminFetch(`${ADMIN_API_BASE}/admin/reports?range=${range}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Máy chủ trả lỗi ${res.status}`))))
      .then((data) => { if (isCurrent) { setReport(data); setLoadError(""); } })
      .catch((err) => { if (isCurrent) setLoadError(err.message); });
    setReport(null); // không để số liệu của khoảng cũ đứng dưới nhãn của khoảng mới
    load();
    const timer = setInterval(load, REPORT_REFRESH_MS);
    return () => { isCurrent = false; clearInterval(timer); };
  }, [range]);

  const { previousLabel } = REPORT_RANGES.find((r) => r.id === range);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex bg-white border border-[#E5E8EC] rounded-xl p-1" role="group" aria-label="Khoảng thời gian">
          {REPORT_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${range === r.id ? "bg-[#0275A9] text-white" : "text-[#707783] hover:text-[#141923]"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <ExportButton fileName="bao-cao-doanh-thu" getSheets={() => reportSheets(report)} onError={onError} disabled={!report} />
      </div>

      {loadError && <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">Không tải được báo cáo: {loadError}</div>}
      {!report && !loadError && <div className={`${CARD} text-xs text-[#707783]`}>Đang tải báo cáo...</div>}

      {report && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile label="Doanh thu" value={formatVND(report.summary.revenue)} note={<RevenueDelta current={report.summary.revenue} previous={report.previous.revenue} previousLabel={previousLabel} />} />
            <StatTile label="Đơn đã giao" value={report.summary.deliveredOrders} note={`Trong ${report.summary.newOrders} đơn đặt, ${report.summary.cancelledOrders} đơn hủy`} />
            <StatTile label="Giá trị trung bình mỗi đơn" value={formatVND(report.summary.averageOrder)} note="Tính trên đơn đã giao" />
            <StatTile label="Đơn cần xử lý" value={pendingOrdersCount} note="Chờ xác nhận, chờ QR, đang xử lý. Bấm để mở" onClick={onOpenOrders} />
          </div>

          <section className={CARD}>
            <div className="flex items-start justify-between gap-3 mb-6">
              <div>
                <h3 className="font-extrabold text-sm text-[#141923]">Doanh thu theo {report.unit === "day" ? "ngày" : "tháng"}</h3>
                <p className="text-xs text-[#707783] mt-0.5">Tổng tiền các đơn đã giao, xếp theo ngày khách đặt</p>
              </div>
              <button type="button" onClick={() => setIsTableView(!isTableView)} className="text-xs font-bold text-[#0275A9] hover:underline cursor-pointer whitespace-nowrap">
                {isTableView ? "Xem biểu đồ" : "Xem bảng số"}
              </button>
            </div>
            {isTableView ? <RevenueTable buckets={report.buckets} /> : <RevenueChart buckets={report.buckets} />}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <TopProducts products={report.topProducts} />
            <LowStock items={report.lowStock} onOpenProducts={onOpenProducts} />
          </div>
        </>
      )}
    </div>
  );
}
