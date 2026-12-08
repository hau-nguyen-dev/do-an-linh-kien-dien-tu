// Gộp vào admin.html bởi scripts/build_admin.py. Thư viện Excel chỉ tải khi admin bấm xuất file lần đầu.
const SHEETJS_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
// Trình duyệt từ chối chạy nếu file trên CDN khác bản này; đổi phiên bản thì phải tính lại
const SHEETJS_INTEGRITY = "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT";
const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 50;
let sheetJsLoading = null;

function loadSheetJs() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!sheetJsLoading) {
    sheetJsLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SHEETJS_URL;
      script.integrity = SHEETJS_INTEGRITY;
      script.crossOrigin = "anonymous";
      script.onload = () => resolve(window.XLSX);
      script.onerror = () => {
        sheetJsLoading = null; // cho phép thử lại khi có mạng
        reject(new Error("Không tải được thư viện Excel. Hãy kiểm tra kết nối mạng."));
      };
      document.head.appendChild(script);
    });
  }
  return sheetJsLoading;
}

/**
 * sheets: [{ name, header: ["Cột 1", ...], rows: [[giá trị, ...]] }]
 * Chuỗi giữ nguyên dạng chữ nên số điện thoại không mất số 0 ở đầu và nội dung khách nhập không thành công thức.
 */
async function exportExcel(fileName, sheets) {
  const XLSX = await loadSheetJs();
  const workbook = XLSX.utils.book_new();
  sheets.forEach(({ name, header, rows }) => {
    const sheet = XLSX.utils.aoa_to_sheet([header, ...rows]);
    sheet["!cols"] = header.map((title, index) => {
      const longest = Math.max(title.length, ...rows.map((row) => String(row[index] ?? "").length));
      return { wch: Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, longest + 2)) };
    });
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  });
  XLSX.writeFile(workbook, `${fileName}-${new Date().toLocaleDateString("sv-SE")}.xlsx`);
}

/** Nút xuất Excel dùng chung; getSheets được gọi lúc bấm để lấy đúng dữ liệu đang hiển thị */
function ExportButton({ fileName, getSheets, onError, disabled = false }) {
  const [isExporting, setIsExporting] = useState(false);
  const handleClick = async () => {
    setIsExporting(true);
    try {
      await exportExcel(fileName, getSheets());
    } catch (err) {
      onError(err.message || "Không xuất được file Excel.");
    } finally {
      setIsExporting(false);
    }
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isExporting}
      className="px-4 py-2 bg-white border border-[#CBD5E1] hover:border-[#0275A9] hover:text-[#0275A9] disabled:opacity-50 text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
    >
      <Icon name="download" className="w-4 h-4" />
      <span>{isExporting ? "Đang xuất..." : "Xuất Excel"}</span>
    </button>
  );
}
