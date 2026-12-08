import os, sys, re, json
sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Read initial data
with open(os.path.join(ROOT, 'src', 'data', 'products.js'), 'r', encoding='utf-8') as f:
    prod_raw = f.read().lstrip('\ufeff')
    m = re.search(r'export const INITIAL_PRODUCTS\s*=\s*(\[.*?\]);', prod_raw, re.DOTALL)
    prod_code = m.group(1) if m else '[]'

with open(os.path.join(ROOT, 'src', 'data', 'vouchers.js'), 'r', encoding='utf-8') as f:
    vouch_raw = f.read().lstrip('\ufeff')
    m = re.search(r'export const AVAILABLE_VOUCHERS\s*=\s*(\[.*?\]);', vouch_raw, re.DOTALL)
    vouch_code = m.group(1) if m else '[]'

with open(os.path.join(ROOT, 'src', 'data', 'categories.js'), 'r', encoding='utf-8') as f:
    cat_raw = f.read().lstrip('\ufeff')
    m = re.search(r'export const CATEGORIES\s*=\s*(\[.*?\]);', cat_raw, re.DOTALL)
    cat_code = m.group(1) if m else '[]'

template = """<!DOCTYPE html>
<html lang="vi" class="h-full bg-[#F5F6F8]">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>nét. Admin Portal — Quản trị hệ thống thương mại điện tử</title>
  
  <!-- Google Fonts: Inter -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">

  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>

  <!-- React 18, ReactDOM & Babel Standalone -->
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <!-- Quill 2.0 Rich Text Editor (Zero-config, embedded SVG icons, zero 404s) -->
  <link href="https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.snow.css" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.js"></script>
  <style>
    .ql-toolbar.ql-snow {
      border-color: #CBD5E1 !important;
      border-top-left-radius: 0.75rem;
      border-top-right-radius: 0.75rem;
      background: #F8FAFC;
    }
    .ql-container.ql-snow {
      border-color: #CBD5E1 !important;
      border-bottom-left-radius: 0.75rem;
      border-bottom-right-radius: 0.75rem;
      font-family: inherit !important;
      font-size: 14px !important;
      background: #FFFFFF;
    }
    .ql-editor {
      min-height: 380px !important;
      line-height: 1.7 !important;
      color: #141923 !important;
      padding: 18px 22px !important;
    }
    .ql-editor h1 { font-size: 1.6rem !important; font-weight: 800 !important; margin: 1.2rem 0 0.6rem !important; color: #141923 !important; }
    .ql-editor h2 { font-size: 1.35rem !important; font-weight: 700 !important; margin: 1rem 0 0.5rem !important; color: #141923 !important; }
    .ql-editor h3 { font-size: 1.15rem !important; font-weight: 700 !important; margin: 0.8rem 0 0.4rem !important; color: #141923 !important; }
    .ql-editor table { width: 100% !important; border-collapse: collapse !important; margin: 14px 0 !important; }
    .ql-editor th, .ql-editor td { border: 1px solid #CBD5E1 !important; padding: 10px 14px !important; }
    .ql-editor th { background: #F8FAFC !important; font-weight: 700 !important; }
    .ql-editor img { max-width: 100% !important; border-radius: 0.75rem !important; margin: 12px auto !important; display: block !important; box-shadow: 0 1px 3px rgba(0,0,0,0.1) !important; }
  </style>


  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: {
            sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
          },
          colors: {
            net: {
              blue: '#0275A9',
              'blue-dark': '#02628e',
              'blue-soft': '#EAF4FA',
              'blue-light': '#9FCBE2',
              navy: '#161E3E',
              dark: '#141923',
              muted: '#707783',
              border: '#E5E8EC',
              gray: '#F5F6F8',
            }
          }
        }
      }
    };
  </script>
  <style>
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: #F1F3F5; }
    ::-webkit-scrollbar-thumb { background: #C5CBD5; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #A0A8B5; }
    @media print {
      .no-print { display: none !important; }
      .print-only { display: block !important; }
    }
  </style>
</head>
<body class="h-full font-sans text-[#141923] antialiased selection:bg-[#0275A9] selection:text-white">

  <div id="root"></div>

  <script type="text/babel">
const { useState, useEffect, useMemo, useRef } = React;

// 1. DEFAULT DATA
const DEFAULT_PRODUCTS = __DEFAULT_PRODUCTS__;
const DEFAULT_VOUCHERS = __DEFAULT_VOUCHERS__;
const DEFAULT_CATEGORIES = __DEFAULT_CATEGORIES__;

// Available image gallery for admin quick selection
const PRESET_IMAGES = [
  { label: "iPhone 16 Pro", path: "src/assets/img/phone-iphone-16-pro.png" },
  { label: "Samsung S24 Ultra", path: "src/assets/img/phone-samsung-s24.png" },
  { label: "Oppo Reno 12 Pro", path: "src/assets/img/phone-oppo-reno12.png" },
  { label: "Xiaomi 14T Pro", path: "src/assets/img/phone-xiaomi-14t.png" },
  { label: "MacBook Air M3", path: "src/assets/img/eco-macbook-air-m3.png" },
  { label: "iPad Air M2", path: "src/assets/img/eco-ipad-air-m2.png" },
  { label: "Apple Watch Series 10", path: "src/assets/img/eco-apple-watch-10.png" },
  { label: "Sony WH-1000XM5", path: "src/assets/img/eco-sony-wh1000xm5.png" },
  { label: "Banner Phụ Kiện", path: "src/assets/img/banner-accessories.png" },
  { label: "Banner Góc làm việc", path: "src/assets/img/banner-workspace.png" },
  { label: "Banner Thu cũ đổi mới", path: "src/assets/img/banner-trade-in.png" },
];

// Utility: Storage & Formatters
// 100% Pure SQLite Database Architecture — Không dùng LocalStorage mock

function formatVND(amount) {
  if (typeof amount !== 'number') amount = Number(amount) || 0;
  return new Intl.NumberFormat('vi-VN').format(amount) + '₫';
}

function formatDate(isoStr) {
  if (!isoStr) return '--';
  try {
    const d = new Date(isoStr);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit', minute: '2-digit',
      day: '2-digit', month: '2-digit', year: 'numeric'
    });
  } catch {
    return isoStr;
  }
}

function toVietnameseSlug(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// SVG Icon Component
function Icon({ name, className = "w-5 h-5", size = 20 }) {
  const icons = {
    "layout-dashboard": (
      <path d="M3 3h7v9H3zm11 0h7v5h-7zm0 9h7v9h-7zM3 16h7v5H3z" />
    ),
    "shopping-bag": (
      <>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </>
    ),
    "package": (
      <>
        <path d="m7.5 4.27 9 5.15" />
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <path d="m3.3 7 8.7 5 8.7-5" />
        <path d="M12 22V12" />
      </>
    ),
    "tag": (
      <>
        <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
        <path d="M7 7h.01" />
      </>
    ),
    "message-square": (
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    ),
    "search": (
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </>
    ),
    "plus": (
      <path d="M5 12h14m-7-7v14" />
    ),
    "external-link": (
      <>
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        <polyline points="15 3 21 3 21 9" />
        <line x1="10" y1="14" x2="21" y2="3" />
      </>
    ),
    "check-circle": (
      <>
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </>
    ),
    "clock": (
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>
    ),
    "truck": (
      <>
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </>
    ),
    "x-circle": (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="m15 9-6 6" />
        <path d="m9 9 6 6" />
      </>
    ),
    "trash-2": (
      <>
        <path d="M3 6h18" />
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        <line x1="10" y1="11" x2="10" y2="17" />
        <line x1="14" y1="11" x2="14" y2="17" />
      </>
    ),
    "edit": (
      <>
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
      </>
    ),
    "refresh-cw": (
      <>
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
        <path d="M8 16H3v5" />
      </>
    ),
    "printer": (
      <>
        <polyline points="6 9 6 2 18 2 18 9" />
        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
        <rect width="12" height="8" x="6" y="14" />
      </>
    ),
    "x": (
      <path d="M18 6 6 18M6 6l12 12" />
    ),
    "trending-up": (
      <>
        <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
        <polyline points="16 7 22 7 22 13" />
      </>
    ),
    "dollar-sign": (
      <>
        <line x1="12" y1="2" x2="12" y2="22" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </>
    ),
    "star": (
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor" />
    ),
    "upload": (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </>
    ),
    "qr-code": (
      <>
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1" />
      </>
    ),
    "log-out": (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </>
    )
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {icons[name] || <circle cx="12" cy="12" r="10" />}
    </svg>
  );
}

// Status Badge Component
function formatOrderId(id) {
  if (!id) return "";
  return "#" + String(id).replace(/^#+/, "");
}

function OrderStatusBadge({ status, statusCode }) {
  const configs = {
    pending: { bg: "bg-amber-50 text-amber-700 border-amber-200", icon: "clock", label: "Chờ xác nhận" },
    "Chờ xác nhận": { bg: "bg-amber-50 text-amber-700 border-amber-200", icon: "clock", label: "Chờ xác nhận" },
    pending_qr: { bg: "bg-sky-50 text-sky-700 border-sky-200", icon: "qr-code", label: "Chờ thanh toán QR" },
    "Chờ thanh toán QR": { bg: "bg-sky-50 text-sky-700 border-sky-200", icon: "qr-code", label: "Chờ thanh toán QR" },
    "Chờ thanh toán VietQR": { bg: "bg-sky-50 text-sky-700 border-sky-200", icon: "qr-code", label: "Chờ thanh toán QR" },
    processing: { bg: "bg-blue-50 text-[#0275A9] border-blue-200", icon: "refresh-cw", label: "Đang xử lý" },
    "Đang xử lý": { bg: "bg-blue-50 text-[#0275A9] border-blue-200", icon: "refresh-cw", label: "Đang xử lý" },
    shipping: { bg: "bg-purple-50 text-purple-700 border-purple-200", icon: "truck", label: "Đang giao hàng" },
    "Đang giao": { bg: "bg-purple-50 text-purple-700 border-purple-200", icon: "truck", label: "Đang giao hàng" },
    "Đang giao hàng": { bg: "bg-purple-50 text-purple-700 border-purple-200", icon: "truck", label: "Đang giao hàng" },
    delivered: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "check-circle", label: "Đã giao hàng" },
    "Đã giao": { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "check-circle", label: "Đã giao hàng" },
    "Đã giao hàng": { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "check-circle", label: "Đã giao hàng" },
    "Đã hoàn thành": { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "check-circle", label: "Đã giao hàng" },
    "Đã giao hàng thành công": { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "check-circle", label: "Đã giao hàng" },
    cancelled: { bg: "bg-rose-50 text-rose-700 border-rose-200", icon: "x-circle", label: "Đã hủy" },
    "Đã hủy": { bg: "bg-rose-50 text-rose-700 border-rose-200", icon: "x-circle", label: "Đã hủy" },
  };

  const conf = configs[statusCode] || configs[status] || {
    bg: "bg-gray-100 text-gray-700 border-gray-200",
    icon: "clock",
    label: status || "Chờ xử lý",
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${conf.bg}`}>
      <Icon name={conf.icon} className="w-3.5 h-3.5" />
      <span>{conf.label}</span>
    </span>
  );
}

function RichTextEditor({ initialValue = "", onChange, editorId = "product-quill-editor" }) {
  const editorDivRef = React.useRef(null);
  const quillRef = React.useRef(null);
  const [activeMode, setActiveMode] = React.useState("edit"); // "edit" | "preview"
  const [content, setContent] = React.useState(initialValue || "");
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    let isMounted = true;
    if (editorDivRef.current && window.Quill && !quillRef.current) {
      try {
        const quill = new window.Quill(editorDivRef.current, {
          theme: "snow",
          placeholder: "Soạn thảo bài viết đánh giá, cấu hình, thông số chi tiết (hỗ trợ tiêu đề H1/H2, bảng biểu, in đậm/nghiêng, chèn ảnh, video, danh sách)...",
          modules: {
            toolbar: [
              [{ header: [1, 2, 3, false] }],
              ["bold", "italic", "underline", "strike"],
              [{ color: [] }, { background: [] }],
              [{ list: "ordered" }, { list: "bullet" }],
              ["blockquote", "code-block"],
              [{ align: [] }],
              ["link", "image", "video"],
              ["clean"],
            ],
            table: true,
          },
        });

        if (initialValue) {
          quill.clipboard.dangerouslyPasteHTML(initialValue);
        }

        quill.on("text-change", () => {
          if (!isMounted) return;
          const html = quill.root.innerHTML;
          setContent(html);
          if (onChange) onChange(html);
        });

        quillRef.current = quill;
      } catch (err) {
        console.warn("[Quill Init Error]", err);
      }
    }

    return () => {
      isMounted = false;
      quillRef.current = null;
    };
  }, []);

  // Update content if initialValue changes externally
  React.useEffect(() => {
    if (quillRef.current && initialValue && quillRef.current.root.innerHTML !== initialValue) {
      quillRef.current.clipboard.dangerouslyPasteHTML(initialValue);
      setContent(initialValue);
    }
  }, [initialValue]);

  // Bộ thao tác Bảng biểu (Table Operations)
  const handleInsertBlankTable = () => {
    if (!quillRef.current) return;
    try {
      quillRef.current.focus();
      let sel = quillRef.current.getSelection();
      if (!sel) {
        const len = quillRef.current.getLength();
        quillRef.current.setSelection(len, 0);
      }
      const tableModule = quillRef.current.getModule("table");
      if (tableModule && typeof tableModule.insertTable === "function") {
        tableModule.insertTable(5, 2);
      } else {
        const html = "<table><tbody><tr><td>Thông số</td><td>Chi tiết</td></tr><tr><td>Màn hình</td><td>...</td></tr><tr><td>CPU</td><td>...</td></tr><tr><td>RAM</td><td>...</td></tr><tr><td>Pin</td><td>...</td></tr></tbody></table><p><br></p>";
        const range = quillRef.current.getSelection() || { index: quillRef.current.getLength() };
        quillRef.current.clipboard.dangerouslyPasteHTML(range.index, html);
      }
      const updated = quillRef.current.root.innerHTML;
      setContent(updated);
      if (onChange) onChange(updated);
    } catch (e) {
      console.warn("Table insert error:", e);
    }
  };

  const handleInsertSpecsTemplate = () => {
    if (!quillRef.current) return;
    try {
      quillRef.current.focus();
      const range = quillRef.current.getSelection() || { index: quillRef.current.getLength() };
      const template = `<h3>Thông số kỹ thuật chi tiết</h3><table><tbody><tr><td><strong>Màn hình</strong></td><td>6.3 inch, Super Retina XDR OLED, 120Hz ProMotion</td></tr><tr><td><strong>Vi xử lý (CPU)</strong></td><td>Apple A18 Pro 6 nhân (3nm), GPU 6 nhân</td></tr><tr><td><strong>RAM</strong></td><td>8 GB</td></tr><tr><td><strong>Camera sau</strong></td><td>Chính 48MP Fusion + Góc siêu rộng 48MP + Telephoto 5x 12MP</td></tr><tr><td><strong>Camera trước</strong></td><td>12MP TrueDepth với Autofocus</td></tr><tr><td><strong>Pin &amp; Sạc</strong></td><td>Thời lượng xem video lên tới 27 giờ, Sạc nhanh 50% trong 30 phút</td></tr><tr><td><strong>Hệ điều hành</strong></td><td>iOS 18 tích hợp Apple Intelligence</td></tr><tr><td><strong>Trọng lượng</strong></td><td>199 g</td></tr><tr><td><strong>Kết nối &amp; Tiện ích</strong></td><td>5G, Wi-Fi 7, Bluetooth 5.3, Cổng USB-C tốc độ 10Gb/s</td></tr></tbody></table><p><br></p>`;
      quillRef.current.clipboard.dangerouslyPasteHTML(range.index, template);
      const updated = quillRef.current.root.innerHTML;
      setContent(updated);
      if (onChange) onChange(updated);
    } catch (e) {
      console.warn("Template insert error:", e);
    }
  };

  const handleTableAction = (action) => {
    if (!quillRef.current) return;
    try {
      quillRef.current.focus();
      const tableModule = quillRef.current.getModule("table");
      if (!tableModule) return;
      if (action === "insertRow") tableModule.insertRowBelow();
      else if (action === "insertCol") tableModule.insertColumnRight();
      else if (action === "deleteRow") tableModule.deleteRow();
      else if (action === "deleteCol") tableModule.deleteColumn();
      else if (action === "deleteTable") {
        if (confirm("Bạn có chắc muốn xóa toàn bộ bảng này không?")) {
          tableModule.deleteTable();
        }
      }
      const updated = quillRef.current.root.innerHTML;
      setContent(updated);
      if (onChange) onChange(updated);
    } catch (e) {
      console.warn("Table action error:", e);
    }
  };

  return (
    <div className={`space-y-3 ${isFullscreen ? "fixed inset-0 z-[100] bg-white p-6 overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-150" : ""}`}>
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFC] border border-[#CBD5E1] p-3 rounded-xl">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveMode("edit")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeMode === "edit" ? "bg-[#0275A9] text-white shadow-2xs" : "bg-white text-[#707783] hover:text-[#141923] border border-[#E5E8EC]"
            }`}
          >
            <Icon name="file-text" className="w-3.5 h-3.5" />
            <span>Soạn thảo bài viết</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode("preview")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeMode === "preview" ? "bg-[#0275A9] text-white shadow-2xs" : "bg-white text-[#707783] hover:text-[#141923] border border-[#E5E8EC]"
            }`}
          >
            <Icon name="eye" className="w-3.5 h-3.5" />
            <span>Xem trước giao diện khách hàng (Live Preview)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#707783] hidden sm:inline">Trình soạn thảo chuẩn Word (Quill WYSIWYG)</span>
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="px-2.5 py-1.5 bg-white border border-[#CBD5E1] hover:border-[#0275A9] text-[#141923] font-semibold text-xs rounded-lg transition cursor-pointer flex items-center gap-1"
          >
            <Icon name={isFullscreen ? "minimize-2" : "maximize-2"} className="w-3.5 h-3.5" />
            <span>{isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}</span>
          </button>
        </div>
      </div>

      {/* Editor Body */}
      {activeMode === "edit" ? (
        <div className="border border-[#CBD5E1] rounded-xl overflow-hidden shadow-2xs bg-white">
          {/* Table Quick Tools Bar */}
          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-[#F1F5F9] border-b border-[#CBD5E1] text-xs">
            <span className="font-bold text-[#334155] flex items-center gap-1 mr-1 text-[11px] uppercase tracking-wider">
              <Icon name="grid" className="w-3.5 h-3.5 text-[#0275A9]" />
              <span>Kẻ bảng:</span>
            </span>

            <button
              type="button"
              onClick={handleInsertSpecsTemplate}
              className="px-2.5 py-1 bg-[#0275A9] hover:bg-[#02628e] text-white font-bold rounded shadow-2xs transition flex items-center gap-1 cursor-pointer"
              title="Chèn ngay mẫu bảng thông số kỹ thuật 2 cột chuẩn thiết bị công nghệ"
            >
              <Icon name="file-text" className="w-3 h-3" />
              <span>📊 Mẫu bảng thông số kỹ thuật</span>
            </button>

            <button
              type="button"
              onClick={handleInsertBlankTable}
              className="px-2.5 py-1 bg-white hover:bg-[#EAF4FA] text-[#0275A9] font-bold border border-[#CBD5E1] hover:border-[#0275A9] rounded shadow-2xs transition flex items-center gap-1 cursor-pointer"
              title="Chèn bảng trống 5 dòng 2 cột"
            >
              <Icon name="plus" className="w-3 h-3" />
              <span>+ Bảng trống (2 cột)</span>
            </button>

            <div className="h-4 w-px bg-[#CBD5E1] mx-1"></div>

            <button
              type="button"
              onClick={() => handleTableAction("insertRow")}
              className="px-2 py-1 bg-white hover:bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1] rounded text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer"
              title="Thêm dòng mới bên dưới con trỏ"
            >
              <span>➕ Thêm dòng</span>
            </button>

            <button
              type="button"
              onClick={() => handleTableAction("insertCol")}
              className="px-2 py-1 bg-white hover:bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1] rounded text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer"
              title="Thêm cột mới bên phải con trỏ"
            >
              <span>➕ Thêm cột</span>
            </button>

            <button
              type="button"
              onClick={() => handleTableAction("deleteRow")}
              className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 border border-[#CBD5E1] hover:border-rose-300 rounded text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer"
              title="Xóa dòng tại vị trí con trỏ"
            >
              <span>❌ Xóa dòng</span>
            </button>

            <button
              type="button"
              onClick={() => handleTableAction("deleteCol")}
              className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 border border-[#CBD5E1] hover:border-rose-300 rounded text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer"
              title="Xóa cột tại vị trí con trỏ"
            >
              <span>❌ Xóa cột</span>
            </button>

            <button
              type="button"
              onClick={() => handleTableAction("deleteTable")}
              className="px-2 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ml-auto"
              title="Xóa hoàn toàn bảng này"
            >
              <Icon name="trash-2" className="w-3 h-3" />
              <span>Xóa bảng</span>
            </button>
          </div>

          <div ref={editorDivRef} style={{ minHeight: "380px" }} />
        </div>
      ) : (
        <div className="p-6 bg-white border border-[#CBD5E1] rounded-xl shadow-2xs min-h-[420px] max-h-[700px] overflow-y-auto">
          <div className="text-xs font-bold text-[#0275A9] mb-4 pb-2 border-b border-[#E5E8EC] flex items-center gap-2">
            <Icon name="check-circle" className="w-4 h-4 text-emerald-600" />
            <span>Xem trước bài viết thực tế sẽ xuất hiện trên trang chi tiết sản phẩm:</span>
          </div>
          <div
            className="product-rich-desc text-[#141923] text-sm leading-relaxed space-y-4"
            dangerouslySetInnerHTML={{
              __html: content || "<p class='text-[#707783] italic'>Chưa có nội dung mô tả nào. Hãy bấm sang tab Soạn thảo để viết bài.</p>",
            }}
          />
        </div>
      )}
    </div>
  );
}

// =========================================================================
function ProductFormModal({ product, onClose, onSave, categories, presetImages }) {
  const isEditing = Boolean(product && product.id);

  // 1. Basic Commercial Information & Pricing
  const [name, setName] = useState(product?.name || "");
  const [fullName, setFullName] = useState(product?.fullName || product?.tenDayDu || product?.name || "");
  const [brand, setBrand] = useState(product?.brand || "apple");
  const [category, setCategory] = useState(product?.category || "phones");
  const [price, setPrice] = useState(() => Number(product?.price ?? product?.giaBan) || 0);
  const [hasDiscount, setHasDiscount] = useState(() => {
    if (product?.hasDiscount !== undefined) return Boolean(product.hasDiscount);
    const orig = Number(product?.originalPrice ?? product?.giaGoc) || 0;
    const p = Number(product?.price ?? product?.giaBan) || 0;
    return orig > p && orig > 0;
  });
  const [originalPrice, setOriginalPrice] = useState(() => {
    const orig = Number(product?.originalPrice ?? product?.giaGoc) || 0;
    const p = Number(product?.price ?? product?.giaBan) || 0;
    if (orig > p) return orig;
    return 0;
  });
  const [discountAmount, setDiscountAmount] = useState(() => {
    if (product?.discountAmount !== undefined && (product?.hasDiscount || (product?.originalPrice && product?.originalPrice > product?.price))) {
      return product.discountAmount;
    }
    const orig = Number(product?.originalPrice ?? product?.giaGoc) || 0;
    const p = Number(product?.price ?? product?.giaBan) || 0;
    if (orig > p) return orig - p;
    return 0;
  });
  const [customPercent, setCustomPercent] = useState(() => {
    const orig = Number(product?.originalPrice ?? product?.giaGoc) || 0;
    const p = Number(product?.price ?? product?.giaBan) || 0;
    if (orig > p && orig > 0) {
      return String(Math.round(((orig - p) / orig) * 100));
    }
    return "";
  });
  const [isInstallment, setIsInstallment] = useState(() => {
    if (product?.isInstallment !== undefined) return Boolean(product.isInstallment);
    if (product?.category === "accessories" || (product?.price && product.price < 1000000)) return false;
    return true;
  });
  const [stock, setStock] = useState(product?.stock ?? 50);
  const [status, setStatus] = useState(product?.status || "active");
  const [badge, setBadge] = useState(product?.badge || product?.huyHieu || "");
  const [gift, setGift] = useState(product?.gift || product?.quaTang || "");
  const [specsShort, setSpecsShort] = useState(product?.specsShort || product?.thongSoNgan || "");

  // 2. Images & Gallery
  const [gallery, setGallery] = useState(() => {
    if (product?.gallery && product.gallery.length > 0) return product.gallery;
    if (product?.img) return [product.img];
    return [presetImages[0]?.path || "src/assets/img/phone-iphone-16-pro.png"];
  });
  const [img, setImg] = useState(() => {
    if (product?.img) return product.img;
    return gallery[0] || presetImages[0]?.path || "src/assets/img/phone-iphone-16-pro.png";
  });
  const [customUrl, setCustomUrl] = useState("");

  // 3. Hệ thống Phân loại hàng Đa nhóm (Khai báo trước để đồng bộ 2 chiều toàn diện)
  const [hasVariants, setHasVariants] = useState(() => {
    return Boolean(
      (product?.variantGroups && product.variantGroups.length > 0) ||
      (product?.variants && product.variants.length > 0) ||
      (product?.colors && product.colors.length > 0)
    );
  });

  const [variantGroups, setVariantGroups] = useState(() => {
    const baseImg = product?.img || (product?.gallery?.[0] || "");
    if (product?.variantGroups && product.variantGroups.length > 0) {
      return product.variantGroups.map((g, i) => ({
        id: g.id || ("grp_" + (i + 1)),
        name: g.name || ("Nhóm " + (i + 1)),
        options: (g.options && g.options.length > 0)
          ? g.options.map((o, j) => ({
              id: o.id || ("opt_" + (i + 1) + "_" + (j + 1)),
              name: o.name || ("Lựa chọn " + (j + 1)),
              img: o.img || "",
              priceDiff: o.priceDiff !== undefined ? Number(o.priceDiff) : 0,
            }))
          : [{ id: "opt_" + (i + 1) + "_1", name: "", img: "", priceDiff: 0 }]
      }));
    }
    // Migration: nếu sản phẩm cũ có colors & storageOptions
    const legacyGroups = [];
    if (product?.colors && product.colors.length > 0) {
      legacyGroups.push({
        id: "grp_colors",
        name: product.variantGroupName || product.variantGroup1Name || "Màu sắc",
        options: product.colors.map((c, idx) => ({
          id: c.id || `c_${idx}`,
          name: c.name,
          img: c.img || product.gallery?.[idx] || baseImg,
          priceDiff: 0,
        })),
      });
    }
    if (product?.storageOptions && product.storageOptions.length > 1) {
      legacyGroups.push({
        id: "grp_storage",
        name: product.variantGroup2Name || "Dung lượng",
        options: product.storageOptions.map((s, idx) => ({
          id: s.id || `s_${idx}`,
          name: s.label || s.name,
          img: "",
          priceDiff: s.priceDiff || 0,
        })),
      });
    }
    return legacyGroups.length > 0 ? legacyGroups : [
      { id: "grp_1", name: "Màu sắc", options: [{ id: "opt_1_1", name: "", img: "", priceDiff: 0 }] }
    ];
  });

  const [combinationPrices, setCombinationPrices] = useState(() => {
    const prices = {};
    if (product?.variants && product.variants.length > 0) {
      product.variants.forEach((v) => {
        const key = v.name || (v.options ? v.options.join(" · ") : v.group1);
        if (v.price !== undefined) {
          prices[key] = v.price;
        }
      });
    }
    return prices;
  });

  const [combinationOrigPrices, setCombinationOrigPrices] = useState(() => {
    const origs = {};
    if (product?.variants && product.variants.length > 0) {
      product.variants.forEach((v) => {
        const key = v.name || (v.options ? v.options.join(" · ") : v.group1);
        if (v.originalPrice !== undefined) {
          origs[key] = v.originalPrice;
        } else if (v.giaGoc !== undefined) {
          origs[key] = v.giaGoc;
        }
      });
    }
    return origs;
  });

  const [combinationDiscounts, setCombinationDiscounts] = useState(() => {
    const discs = {};
    if (product?.variants && product.variants.length > 0) {
      product.variants.forEach((v) => {
        const key = v.name || (v.options ? v.options.join(" · ") : v.group1);
        if (v.hasDiscount !== undefined) {
          discs[key] = Boolean(v.hasDiscount);
        }
      });
    }
    return discs;
  });

  const [combinationStocks, setCombinationStocks] = useState(() => {
    const init = {};
    if (product?.variants && Array.isArray(product.variants)) {
      product.variants.forEach((v) => {
        const k = v.name || (v.options && v.options.join(" · "));
        if (k && v.stock !== undefined) {
          init[k] = v.stock;
        }
      });
    }
    return init;
  });

  const [batchPriceInput, setBatchPriceInput] = useState("");
  const [batchOrigPriceInput, setBatchOrigPriceInput] = useState("");
  const [batchStockInput, setBatchStockInput] = useState("");
  const [batchDiscountPctInput, setBatchDiscountPctInput] = useState("");

  // =========================================================================
  // HANDLERS ĐỒNG BỘ 2 CHIỀU GIỮA PHẦN 1 VÀ PHẦN 3
  // =========================================================================

  const handleToggleDiscount = (enabled) => {
    setHasDiscount(enabled);
    if (!enabled) {
      setOriginalPrice(0);
      setDiscountAmount(0);
      setCustomPercent("");
      setCombinationDiscounts((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => { next[k] = false; });
        return next;
      });
      // Khi tắt giảm giá -> đặt giá bán biến thể về giá gốc
      setCombinationPrices((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (combinationOrigPrices[k] !== undefined && combinationOrigPrices[k] !== "") {
            next[k] = combinationOrigPrices[k];
          }
        });
        return next;
      });
    } else {
      const currentP = Number(price) || 0;
      const orig = currentP > 0 ? currentP : 1000000;
      const pct = 10;
      const disc = Math.round((orig * pct) / 100);
      const saleP = Math.max(0, orig - disc);
      setOriginalPrice(orig);
      setDiscountAmount(disc);
      setCustomPercent(String(pct));
      setPrice(saleP);
      // Bật giảm giá cho toàn bộ biến thể và áp dụng mức giảm 10%
      setCombinationDiscounts((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => { next[k] = true; });
        return next;
      });
      setCombinationPrices((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          const vOrig = Number(combinationOrigPrices[k]) || orig;
          next[k] = Math.round(vOrig * 0.9);
        });
        return next;
      });
    }
  };

  const handlePercentInputChange = (val) => {
    setCustomPercent(val);
    const pct = Number(val);
    if (!val || isNaN(pct) || pct <= 0) {
      setDiscountAmount(0);
      if (originalPrice > 0) {
        setPrice(originalPrice);
      }
      return;
    }
    setHasDiscount(true);
    let orig = Number(originalPrice) || 0;
    const p = Number(price) || 0;
    if (orig <= 0) {
      orig = p > 0 ? p : 1000000;
      setOriginalPrice(orig);
    }
    const safePct = Math.min(Math.max(pct, 1), 99);
    const disc = Math.round((orig * safePct) / 100);
    const newPrice = Math.max(0, orig - disc);
    setDiscountAmount(disc);
    setPrice(newPrice);

    // Đồng bộ mức giảm % cho các biến thể
    setCombinationPrices((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        if (combinationDiscounts[k] !== false) {
          const vOrig = Number(combinationOrigPrices[k]) || orig;
          next[k] = Math.round(vOrig * (1 - safePct / 100));
        }
      });
      return next;
    });
  };

  const handleDiscountAmountChange = (val) => {
    const disc = Math.max(0, Number(val) || 0);
    setDiscountAmount(disc);
    if (disc === 0) {
      setCustomPercent("");
      if (originalPrice > 0) {
        setPrice(originalPrice);
      }
      return;
    }
    setHasDiscount(true);
    let orig = Number(originalPrice) || 0;
    const p = Number(price) || 0;
    if (orig <= 0) {
      orig = p > 0 ? p : disc;
      setOriginalPrice(orig);
    }
    if (orig > 0) {
      const calcPrice = Math.max(0, orig - disc);
      setPrice(calcPrice);
      const pct = Math.min(99, Math.round((disc / orig) * 100));
      setCustomPercent(String(pct));

      // Đồng bộ mức giảm tiền sang các biến thể
      setCombinationPrices((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (combinationDiscounts[k] !== false) {
            const vOrig = Number(combinationOrigPrices[k]) || orig;
            next[k] = Math.max(0, vOrig - disc);
          }
        });
        return next;
      });
    }
  };

  const handleOriginalPriceChange = (val) => {
    const orig = Math.max(0, Number(val) || 0);
    const oldOrig = Number(originalPrice) || 0;
    const delta = orig - oldOrig;
    setOriginalPrice(orig);
    const p = Number(price) || 0;
    if (orig > p && orig > 0) {
      const disc = orig - p;
      setDiscountAmount(disc);
      setCustomPercent(String(Math.round((disc / orig) * 100)));
    } else {
      setDiscountAmount(0);
      setCustomPercent("");
    }

    // Đồng bộ thay đổi giá gốc sang biến thể
    if (delta !== 0) {
      setCombinationOrigPrices((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          const cur = Number(next[k]) || orig;
          next[k] = Math.max(0, cur + delta);
        });
        return next;
      });
    }
  };

  const handlePriceChange = (val) => {
    const p = Math.max(0, Number(val) || 0);
    const oldP = Number(price) || 0;
    const delta = p - oldP;
    setPrice(p);
    if (hasDiscount) {
      let orig = Number(originalPrice) || 0;
      if (orig > p && orig > 0) {
        const disc = orig - p;
        setDiscountAmount(disc);
        setCustomPercent(String(Math.round((disc / orig) * 100)));
      } else {
        setOriginalPrice(p);
        setDiscountAmount(0);
        setCustomPercent("");
      }
    }

    // Đồng bộ thay đổi giá bán sang các biến thể
    if (delta !== 0) {
      setCombinationPrices((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          const cur = Number(next[k]) || p;
          next[k] = Math.max(0, cur + delta);
        });
        return next;
      });
    }
  };

  const handleBaseStockChange = (val) => {
    const total = Math.max(0, parseInt(val, 10) || 0);
    setStock(total);
    if (hasVariants) {
      const keys = Object.keys(combinationStocks);
      if (keys.length > 0) {
        const perVar = Math.floor(total / keys.length);
        const rem = total % keys.length;
        const updated = {};
        keys.forEach((k, idx) => {
          updated[k] = perVar + (idx === 0 ? rem : 0);
        });
        setCombinationStocks(updated);
      }
    }
  };

  const handleMultipleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const validFiles = files.filter((f) => f.size <= 2 * 1024 * 1024);
    if (validFiles.length < files.length) {
      alert("Một số hình ảnh vượt quá 2MB đã được bỏ qua để tối ưu dung lượng bộ nhớ.");
    }
    const readers = validFiles.map((file) => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (evt) => resolve(evt.target.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    });
    Promise.all(readers).then((results) => {
      const successful = results.filter(Boolean);
      if (successful.length > 0) {
        setGallery((prev) => {
          const merged = [...prev, ...successful];
          if (!img || prev.length === 0) setImg(successful[0]);
          return merged;
        });
      }
    });
  };

  const handleAddPreset = (path) => {
    if (!gallery.includes(path)) {
      setGallery((prev) => [...prev, path]);
      if (!img) setImg(path);
    } else {
      setImg(path);
    }
  };

  const handleAddCustomUrl = () => {
    const trimmed = customUrl.trim();
    if (!trimmed) return;
    if (!gallery.includes(trimmed)) {
      setGallery((prev) => [...prev, trimmed]);
      if (!img) setImg(trimmed);
      setCustomUrl("");
    }
  };

  const handleRemoveImage = (idxToRemove) => {
    if (gallery.length <= 1) {
      alert("Sản phẩm cần có ít nhất 1 hình ảnh đại diện.");
      return;
    }
    const targetUrl = gallery[idxToRemove];
    const updated = gallery.filter((_, idx) => idx !== idxToRemove);
    if (targetUrl === img) setImg(updated[0]);
    setGallery(updated);
  };

  const handleAddVariantGroup = () => {
    const newIdx = variantGroups.length + 1;
    setVariantGroups([
      ...variantGroups,
      {
        id: "grp_" + Date.now(),
        name: `Nhóm ${newIdx}`,
        options: [{ id: "opt_" + Date.now() + "_1", name: "", img: "", priceDiff: 0 }],
      },
    ]);
  };
  const handleAddGroup = handleAddVariantGroup;

  const handleRemoveVariantGroup = (groupIdx) => {
    if (variantGroups.length <= 1) {
      alert("Cần giữ lại ít nhất 1 nhóm phân loại, hoặc bạn có thể tắt tính năng Biến thể ở công tắc phía trên.");
      return;
    }
    setVariantGroups(variantGroups.filter((_, idx) => idx !== groupIdx));
  };
  const handleRemoveGroup = handleRemoveVariantGroup;

  const handleUpdateGroupName = (groupIdx, val) => {
    setVariantGroups((prev) =>
      prev.map((g, idx) => (idx === groupIdx ? { ...g, name: val } : g))
    );
  };

  const handleAddVariantOption = (groupIdx) => {
    setVariantGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== groupIdx) return g;
        return {
          ...g,
          options: [
            ...g.options,
            { id: "opt_" + Date.now(), name: "", img: "", priceDiff: 0 },
          ],
        };
      })
    );
  };
  const handleAddOption = handleAddVariantOption;

  const handleRemoveVariantOption = (groupIdx, optIdx) => {
    setVariantGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== groupIdx) return g;
        if (g.options.length <= 1) {
          alert("Mỗi nhóm cần ít nhất 1 lựa chọn.");
          return g;
        }
        return {
          ...g,
          options: g.options.filter((_, i) => i !== optIdx),
        };
      })
    );
  };
  const handleRemoveOption = handleRemoveVariantOption;

  const handleUpdateOption = (groupIdx, optIdx, field, val) => {
    setVariantGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== groupIdx) return g;
        return {
          ...g,
          options: g.options.map((o, i) => {
            if (i !== optIdx) return o;
            return { ...o, [field]: val };
          }),
        };
      })
    );
  };

  const handleApplyBatchPrice = (combosList) => {
    if (batchPriceInput === "" || isNaN(batchPriceInput)) {
      alert("Vui lòng nhập giá bán hợp lệ!");
      return;
    }
    const p = Math.max(0, Number(batchPriceInput) || 0);
    const updated = { ...combinationPrices };
    combosList.forEach((c) => {
      updated[c.key] = p;
    });
    setCombinationPrices(updated);
    setBatchPriceInput("");
  };

  const handleUpdateCombinationPrice = (key, val) => {
    setCombinationPrices((prev) => ({ ...prev, [key]: val }));
  };

  const handleApplyBatchStock = (combosList) => {
    if (batchStockInput === "" || isNaN(batchStockInput)) {
      alert("Vui lòng nhập số lượng tồn kho hợp lệ!");
      return;
    }
    const s = Math.max(0, parseInt(batchStockInput, 10) || 0);
    const updated = { ...combinationStocks };
    combosList.forEach((c) => {
      updated[c.key] = s;
    });
    setCombinationStocks(updated);
    setBatchStockInput("");
  };

  const handleUpdateCombinationStock = (key, val) => {
    setCombinationStocks((prev) => ({ ...prev, [key]: val }));
  };

  const handleUpdateCombinationOrigPrice = (key, val) => {
    setCombinationOrigPrices((prev) => ({ ...prev, [key]: val }));
    const isDisc = combinationDiscounts[key];
    if (isDisc === false) {
      setCombinationPrices((prev) => ({ ...prev, [key]: val }));
    }
  };

  const handleUpdateCombinationPercent = (key, val, origVal) => {
    const orig = origVal !== "" && origVal !== undefined ? Number(origVal) : (Number(price) || 0);
    if (val === "" || isNaN(val)) {
      setCombinationPrices((prev) => ({ ...prev, [key]: orig }));
      return;
    }
    const pct = Math.min(99, Math.max(1, Number(val) || 0));
    const sale = Math.round(orig * (1 - pct / 100));
    setCombinationPrices((prev) => ({ ...prev, [key]: sale }));
  };

  const handleToggleCombinationDiscount = (key, enabled, origVal) => {
    setCombinationDiscounts((prev) => ({ ...prev, [key]: enabled }));
    const orig = origVal !== "" && origVal !== undefined ? Number(origVal) : (Number(originalPrice) || Number(price) || 0);
    if (!enabled) {
      setCombinationPrices((prev) => ({ ...prev, [key]: orig }));
    } else {
      const currentP = combinationPrices[key] !== undefined ? Number(combinationPrices[key]) : orig;
      if (orig > currentP && currentP > 0) {
        // Giữ nguyên mức giá giảm đang có
      } else {
        const sale = Math.round(orig * 0.9);
        setCombinationPrices((prev) => ({ ...prev, [key]: sale }));
      }
    }
  };

  const handleApplyBatchDiscount = (combosList) => {
    const pct = Number(batchDiscountPctInput);
    if (!batchDiscountPctInput || isNaN(pct) || pct <= 0 || pct >= 100) {
      alert("Vui lòng nhập mức % giảm hợp lệ (từ 1 đến 99)!");
      return;
    }
    const newDiscs = { ...combinationDiscounts };
    const newPrices = { ...combinationPrices };
    combosList.forEach((c) => {
      newDiscs[c.key] = true;
      const orig = c.displayOrigPrice > 0 ? c.displayOrigPrice : (Number(price) || 0);
      newPrices[c.key] = Math.round(orig * (1 - pct / 100));
    });
    setCombinationDiscounts(newDiscs);
    setCombinationPrices(newPrices);
    setBatchDiscountPctInput("");
  };

  const handleSyncGlobalDiscountToVariants = (combosList) => {
    if (!hasDiscount || discountPercent <= 0) {
      alert("Vui lòng thiết lập mức giảm giá (% hoặc số tiền) ở Phần 1 trước khi đồng bộ!");
      return;
    }
    const newDiscs = { ...combinationDiscounts };
    const newPrices = { ...combinationPrices };
    combosList.forEach((c) => {
      newDiscs[c.key] = true;
      const orig = c.displayOrigPrice > 0 ? c.displayOrigPrice : (Number(originalPrice) || Number(price) || 0);
      const sale = Math.round(orig * (1 - discountPercent / 100));
      newPrices[c.key] = sale;
    });
    setCombinationDiscounts(newDiscs);
    setCombinationPrices(newPrices);
  };

  const handleApplyBatchOrigPrice = (combosList) => {
    if (batchOrigPriceInput === "" || isNaN(batchOrigPriceInput)) {
      alert("Vui lòng nhập giá gốc hợp lệ!");
      return;
    }
    const p = Math.max(0, Number(batchOrigPriceInput) || 0);
    const updated = { ...combinationOrigPrices };
    combosList.forEach((c) => {
      updated[c.key] = p;
    });
    setCombinationOrigPrices(updated);
    setBatchOrigPriceInput("");
  };

  // 4. Rich Description (Includes All Technical Specs & Highlights in Word format)
  const [desc, setDesc] = useState(product?.desc || "");

  // Submit Handler
  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      if (!name.trim()) {
      alert("Vui lòng nhập tên sản phẩm!");
      return;
    }

    const primaryImg = img || gallery[0] || "src/assets/img/phone-iphone-16-pro.png";
    const finalGallery = gallery.length > 0 ? gallery : [primaryImg];

    // Xây dựng danh sách tổ hợp biến thể và nhóm phân loại (hỗ trợ N nhóm)
    const currentBasePrice = Number(price) || 0;
    let finalCombinations = [];
    const finalVariantGroups = [];

    if (hasVariants) {
      variantGroups.forEach((g) => {
        const validOptions = (g.options || []).filter((o) => o.name && o.name.trim());
        if (validOptions.length > 0) {
          finalVariantGroups.push({
            id: g.id || ("grp_" + Date.now()),
            name: (g.name || "").trim() || "Phân loại",
            options: validOptions,
          });
        }
      });

      if (finalVariantGroups.length > 0) {
        const groupOptions = finalVariantGroups.map((g) => g.options);
        const cartesianCombos = groupOptions.reduce(
          (acc, curr) => acc.flatMap((d) => curr.map((e) => [...d, e])),
          [[]]
        );

        finalCombinations = cartesianCombos.map((combo, idx) => {
          const names = combo.map((item) => item.name);
          const key = names.join(" · ");
          const comboImg = combo.find((item) => item.img)?.img || primaryImg;
          const diffSum = combo.reduce((sum, item) => sum + (Number(item.priceDiff) || 0), 0);
          let combPrice = combinationPrices[key];
          if (combPrice === undefined) {
            const foundV = product?.variants?.find((v) => v.name === key || (v.options && v.options.join(" · ") === key));
            if (foundV && foundV.priceDiff !== undefined) {
              combPrice = currentBasePrice + Number(foundV.priceDiff);
            } else if (foundV && foundV.price !== undefined && (!product.price || Number(product.price) === currentBasePrice)) {
              combPrice = Number(foundV.price);
            } else {
              combPrice = currentBasePrice + diffSum;
            }
          }

          let rawStock = combinationStocks[key];
          let combStock = 10;
          if (rawStock !== undefined && rawStock !== "") {
            combStock = Math.max(0, parseInt(rawStock, 10) || 0);
          } else {
            const foundV = product?.variants?.find((v) => v.name === key || (v.options && v.options.join(" · ") === key));
            if (foundV && foundV.stock !== undefined) {
              combStock = Math.max(0, parseInt(foundV.stock, 10) || 0);
            }
          }

          // Cờ áp dụng giảm giá riêng cho biến thể
          let combHasDiscount = combinationDiscounts[key];
          if (combHasDiscount === undefined) {
            const foundV = product?.variants?.find((v) => v.name === key || (v.options && v.options.join(" · ") === key));
            if (!product?.hasDiscount && hasDiscount) {
              combHasDiscount = true;
            } else if (foundV && foundV.hasDiscount !== undefined) {
              combHasDiscount = Boolean(foundV.hasDiscount);
            } else {
              combHasDiscount = Boolean(hasDiscount);
            }
          }

          // Giá niêm yết gốc của biến thể
          const currentBaseOrig = (hasDiscount && Number(originalPrice) > 0) ? Number(originalPrice) : currentBasePrice;
          let rawOrigPrice = combinationOrigPrices[key];
          let combOrigPrice = currentBasePrice;
          if (rawOrigPrice !== undefined && rawOrigPrice !== "") {
            combOrigPrice = Number(rawOrigPrice) || (currentBaseOrig + diffSum);
          } else {
            const foundV = product?.variants?.find((v) => v.name === key || (v.options && v.options.join(" · ") === key));
            if (foundV && (foundV.originalPrice !== undefined || foundV.giaGoc !== undefined)) {
              combOrigPrice = Number(foundV.originalPrice ?? foundV.giaGoc) || (currentBaseOrig + diffSum);
            } else {
              combOrigPrice = currentBaseOrig + diffSum;
            }
          }

          const numCombPrice = combPrice === "" ? currentBasePrice : Number(combPrice) || currentBasePrice;

          return {
            id: "comb_" + idx + "_" + combo.map((item) => item.id || "").join("_"),
            key,
            name: key,
            options: names,
            group1: names[0] || "",
            group2: names[1] || "",
            img: comboImg,
            originalPrice: combOrigPrice,
            hasDiscount: Boolean(combHasDiscount),
            price: numCombPrice,
            stock: combStock,
            priceDiff: numCombPrice - currentBasePrice,
          };
        });
      }
    }

    // Tinh toan gia dai dien san pham (Single Source of Truth tu bien the)
    let effectivePrice = Number(price) || 0;
    let effectiveOrigPrice = (hasDiscount && Number(originalPrice) > 0) ? Number(originalPrice) : null;
    let effectiveHasDiscount = Boolean(hasDiscount && effectiveOrigPrice && effectiveOrigPrice > effectivePrice);
    let effectiveDiscountAmount = effectiveHasDiscount ? (effectiveOrigPrice - effectivePrice) : 0;

    if (hasVariants && finalCombinations.length > 0) {
      // Ton trong 100% lua chon cua nguoi dung o bang bien the (khong ghi de bien the 1)
      const minComb = finalCombinations.reduce((min, c) => (c.price < min.price ? c : min), finalCombinations[0]);
      effectivePrice = minComb.price;
      effectiveOrigPrice = minComb.originalPrice || minComb.price;
      effectiveHasDiscount = finalCombinations.some((c) => c.hasDiscount);
      effectiveDiscountAmount = effectiveHasDiscount && effectiveOrigPrice > effectivePrice ? (effectiveOrigPrice - effectivePrice) : 0;
    }

    const BRAND_MAP = {
      apple: "Apple", samsung: "Samsung", xiaomi: "Xiaomi", oppo: "OPPO",
      sony: "Sony", marshall: "Marshall", anker: "Anker", other: "Khác"
    };
    const CAT_MAP = {
      phones: "Điện thoại", laptops: "Laptop", tablets: "Máy tính bảng",
      audio: "Âm thanh", watches: "Đồng hồ", accessories: "Phụ kiện"
    };

    onSave({
      ...product,
      name: name.trim(),
      fullName: (fullName.trim() || name.trim()),
      ten: name.trim(),
      tenDayDu: (fullName.trim() || name.trim()),
      brand,
      brandLabel: BRAND_MAP[brand] || brand,
      tenThuongHieu: BRAND_MAP[brand] || brand,
      category,
      categoryLabel: CAT_MAP[category] || category,
      tenDanhMuc: CAT_MAP[category] || category,
      hasDiscount: effectiveHasDiscount,
      price: effectivePrice,
      giaBan: effectivePrice,
      originalPrice: effectiveOrigPrice,
      giaGoc: effectiveOrigPrice,
      discountAmount: effectiveDiscountAmount,
      giamTruTrucTiep: effectiveDiscountAmount,
      isInstallment: isInstallment ? 1 : 0,
      img: primaryImg,
      gallery: finalGallery,
      stock: (hasVariants && finalCombinations.length > 0)
        ? finalCombinations.reduce((sum, c) => sum + (Number(c.stock) || 0), 0)
        : (Number(stock) || 0),
      ton_kho: (hasVariants && finalCombinations.length > 0)
        ? finalCombinations.reduce((sum, c) => sum + (Number(c.stock) || 0), 0)
        : (Number(stock) || 0),
      status,
      badge: badge.trim(),
      huyHieu: badge.trim(),
      gift: gift.trim(),
      quaTang: gift.trim(),
      specsShort: specsShort.trim(),
      thongSoNgan: specsShort.trim(),
      coTraGop: isInstallment ? 1 : 0,
      hinhAnh: primaryImg,
      albumAnh: finalGallery,
      tonKho: (hasVariants && finalCombinations.length > 0)
        ? finalCombinations.reduce((sum, c) => sum + (Number(c.stock) || 0), 0)
        : (Number(stock) || 0),
      variants: hasVariants ? finalCombinations : [],
      variantGroups: hasVariants ? finalVariantGroups : [],
      colors: hasVariants && finalVariantGroups[0] ? finalVariantGroups[0].options.map((o) => ({ id: o.id, name: o.name, img: o.img })) : [],
      storageOptions: hasVariants && finalVariantGroups[1] ? finalVariantGroups[1].options.map((o) => ({ id: o.id, label: o.name, priceDiff: 0 })) : [],
      variantGroupName: hasVariants && finalVariantGroups[0] ? finalVariantGroups[0].name : "",
      variantGroup2Name: hasVariants && finalVariantGroups[1] ? finalVariantGroups[1].name : "",
      specsDetailed: product?.specsDetailed || {},
      thongSoKyThuat: product?.thongSoKyThuat || {},
      status: status || "active",
      trangThai: status || "active",
      desc: desc.trim(),
      baiVietMoTa: desc.trim(),
    });
    } catch (err) {
      console.error("[ProductFormModal] Lỗi submit form:", err);
      alert("Đã xảy ra lỗi khi chuẩn bị dữ liệu cập nhật: " + err.message);
    }
  };

  const numPrice = Number(price) || 0;
  const numOrig = hasDiscount ? (Number(originalPrice) || 0) : 0;
  const numDisc = hasDiscount ? (Number(discountAmount) || 0) : 0;
  const discountPercent = hasDiscount && numOrig > numPrice && numOrig > 0 ? Math.round(((numOrig - numPrice) / numOrig) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-150 border border-[#E5E8EC]">
        
        {/* Header (Cohesive Single-Page Form) */}
        <div className="p-5 border-b border-[#E5E8EC] flex items-center justify-between bg-white rounded-t-2xl">
          <div>
            <h3 className="font-extrabold text-base text-[#141923] flex items-center gap-2">
              <Icon name="package" className="w-5 h-5 text-[#0275A9]" />
              <span>{isEditing ? `Chỉnh sửa: ${product.name}` : "Thêm sản phẩm mới"}</span>
            </h3>
            <p className="text-xs text-[#707783] mt-0.5">
              Form quản lý sản phẩm nhất quán trên 1 trang duy nhất: Thông tin, Giá bán, Biến thể và Bài viết mô tả.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#707783] hover:text-[#141923] hover:bg-[#F5F6F8] rounded-xl transition cursor-pointer"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body: Single-Page Scrollable Layout */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {/* =========================================================================
              PHẦN 1: THÔNG TIN CƠ BẢN, GIÁ BÁN & CHÍNH SÁCH
              ========================================================================= */}
          <div className="bg-[#F8FAFC] border border-[#E5E8EC] rounded-2xl p-5 space-y-5">
            <div className="flex items-center gap-2 border-b border-[#E5E8EC] pb-3">
              <span className="w-6 h-6 rounded-lg bg-[#0275A9] text-white flex items-center justify-center text-xs font-black">1</span>
              <h4 className="font-extrabold text-sm text-[#141923]">Thông tin cơ bản & Giá bán thương mại</h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Cột Trái: Tên, Hãng, Danh mục, Badge */}
              <div className="space-y-4">
                <div>
                  <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                    Tên sản phẩm (Ngắn gọn) *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: iPhone 16 Pro"
                    className="w-full px-4 py-2.5 text-xs font-bold border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                    Tên hiển thị đầy đủ trang chi tiết (Full Name)
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Apple iPhone 16 Pro Chính Hãng VN/A"
                    className="w-full px-4 py-2.5 text-xs font-bold border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                  <p className="text-[11px] text-[#707783] mt-1">Đồng bộ với tiêu đề trang chi tiết sản phẩm (PDP).</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                      Thương hiệu *
                    </label>
                    <select
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs font-bold border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                    >
                      <option value="apple">Apple</option>
                      <option value="samsung">Samsung</option>
                      <option value="xiaomi">Xiaomi</option>
                      <option value="oppo">OPPO</option>
                      <option value="sony">Sony</option>
                      <option value="marshall">Marshall</option>
                      <option value="anker">Anker</option>
                      <option value="other">Thương hiệu khác</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                      Danh mục *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs font-bold border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                    >
                      <option value="phones">📱 Điện thoại</option>
                      <option value="laptops">💻 Laptop</option>
                      <option value="tablets">📱 Máy tính bảng</option>
                      <option value="audio">🎧 Âm thanh / Tai nghe</option>
                      <option value="watches">⌚ Đồng hồ thông minh</option>
                      <option value="accessories">🔌 Phụ kiện công nghệ</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                    Huy hiệu sản phẩm (Badge)
                  </label>
                  <input
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="VD: TRẢ GÓP 0%, HOT DEAL, BÁN CHẠY, MỚI RA MẮT..."
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {["TRẢ GÓP 0%", "HOT DEAL", "BÁN CHẠY", "MỚI RA MẮT"].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBadge(b)}
                        className="px-2 py-0.5 bg-white border border-[#CBD5E1] hover:border-[#0275A9] hover:text-[#0275A9] rounded text-[10px] font-semibold text-[#707783] transition cursor-pointer"
                      >
                        +{b}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setBadge("")}
                      className="px-2 py-0.5 bg-white border border-rose-200 text-rose-600 rounded text-[10px] font-semibold hover:bg-rose-50 transition cursor-pointer"
                    >
                      Xóa badge
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                    Quà tặng kèm theo (Gift)
                  </label>
                  <input
                    type="text"
                    value={gift}
                    onChange={(e) => setGift(e.target.value)}
                    placeholder="Ví dụ: Tặng gói bảo hành VIP 12 tháng, hoặc Tặng củ sạc 45W..."
                    className="w-full px-4 py-2.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[#141923] font-bold text-xs uppercase tracking-wider mb-1.5">
                    Thông số tóm tắt ngắn (Specs Short)
                  </label>
                  <input
                    type="text"
                    value={specsShort}
                    onChange={(e) => setSpecsShort(e.target.value)}
                    placeholder="Ví dụ: Apple A18 Pro · Super Retina XDR 120Hz · Fusion 48MP"
                    className="w-full px-4 py-2.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                </div>
              </div>

              {/* Cột Phải: Giá & Khuyến mãi (Sản phẩm đơn) HOẶC Thông báo biến thể (Sản phẩm có biến thể) */}
              <div className="space-y-4">
                {hasVariants ? (
                  <div className="p-4 bg-[#EAF4FA]/70 border border-[#0275A9]/30 rounded-xl space-y-2.5 shadow-2xs">
                    <div className="flex items-center gap-2 text-[#0275A9]">
                      <span className="text-base font-black">ℹ️</span>
                      <h5 className="font-extrabold text-xs uppercase tracking-wider">
                        Sản phẩm có biến thể phân loại
                      </h5>
                    </div>
                    <p className="text-xs text-[#334155] leading-relaxed">
                      Giá niêm yết gốc, chương trình giảm giá và số lượng tồn kho được quản lý chi tiết theo từng phiên bản ở <span className="font-bold text-[#0275A9]">Phần 3 (Bảng phân loại hàng)</span> bên dưới.
                    </p>
                    <div className="pt-2 border-t border-[#0275A9]/15 flex items-center justify-between text-xs">
                      <span className="text-[#64748B] font-medium">Tổng tồn kho tự động:</span>
                      <span className="font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {Object.values(combinationStocks).reduce((sum, s) => sum + (s === "" ? 0 : (Math.max(0, parseInt(s, 10)) || 0)), 0)} máy
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-white rounded-xl border border-[#E5E8EC] space-y-3.5 shadow-2xs">
                    {/* 1. Ô nhập Giá bán thực tế */}
                    <div>
                      <label className="block text-[#0275A9] font-black text-xs uppercase tracking-wider mb-1 flex items-center justify-between">
                        <span>Giá bán thực tế (Khách thanh toán) *</span>
                        <span className="text-[#0275A9] font-black text-xs truncate">
                          = {formatVND(numPrice)}
                        </span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        required
                        value={price}
                        onChange={(e) => handlePriceChange(e.target.value)}
                        placeholder="Nhập giá bán thực tế..."
                        className="w-full px-3.5 py-2.5 text-xs font-black border-2 border-[#0275A9] rounded-xl focus:outline-none bg-[#EAF4FA]/40 text-[#0275A9]"
                      />
                    </div>

                    {/* 2. Giảm giá cho sản phẩm đơn */}
                    <div className="pt-2 border-t border-[#F1F3F5]">
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={hasDiscount}
                            onChange={(e) => handleToggleDiscount(e.target.checked)}
                            className="w-4 h-4 text-[#0275A9] rounded border-[#CBD5E1] focus:ring-[#0275A9] cursor-pointer"
                          />
                          <span className="font-bold text-xs text-[#141923] uppercase">
                            Áp dụng giảm giá (Khuyến mãi)
                          </span>
                        </label>
                        {hasDiscount && numDisc > 0 ? (
                          <span className="px-2.5 py-0.5 bg-rose-100 text-rose-700 rounded-full font-bold text-xs">
                            Tiết kiệm {formatVND(numDisc)} (-{discountPercent}%)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded font-bold text-[10px]">
                            Bán đúng giá niêm yết
                          </span>
                        )}
                      </div>

                      {hasDiscount ? (
                        <div className="space-y-3 bg-rose-50/20 p-3 rounded-xl border border-rose-200 animate-in fade-in duration-150">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[#707783] font-bold text-[11px] uppercase mb-1">
                                Giá niêm yết gốc (Gạch ngang)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                value={originalPrice}
                                onChange={(e) => handleOriginalPriceChange(e.target.value)}
                                placeholder="VD: 500000..."
                                className="w-full px-3 py-2 text-xs font-bold border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white text-[#141923]"
                              />
                              <div className="text-[11px] text-[#707783] line-through mt-0.5 truncate">
                                = {formatVND(numOrig)}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[#707783] font-bold text-[11px] uppercase mb-1 flex items-center justify-between">
                                <span>Mức giảm %</span>
                                <span className="text-[#0275A9] lowercase text-[10px] font-normal">nhập %</span>
                              </label>
                              <div className="relative">
                                <input
                                  type="number"
                                  min="1"
                                  max="99"
                                  step="1"
                                  value={customPercent}
                                  onChange={(e) => handlePercentInputChange(e.target.value)}
                                  placeholder="VD: 10, 20..."
                                  className="w-full pl-3 pr-8 py-2 text-xs font-bold border border-rose-300 rounded-xl focus:border-rose-600 focus:outline-none bg-white text-rose-700"
                                />
                                <span className="absolute right-3 top-2 text-xs font-bold text-rose-600">%</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-[#F8FAFC] rounded-xl border border-dashed border-[#CBD5E1] text-xs text-[#707783]">
                          Sản phẩm bán đúng giá niêm yết gốc (không gạch ngang).
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Trả góp 0% Switch */}
                <div className="p-3.5 bg-white rounded-xl border border-[#E5E8EC] shadow-2xs">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInstallment}
                      onChange={(e) => setIsInstallment(e.target.checked)}
                      className="mt-0.5 w-4 h-4 text-[#0275A9] rounded border-[#CBD5E1] focus:ring-[#0275A9] cursor-pointer"
                    />
                    <div>
                      <div className="font-bold text-xs text-[#141923]">
                        Hỗ trợ trả góp 0% qua thẻ tín dụng (is_installment)
                      </div>
                      <p className="text-[11px] text-[#707783] mt-0.5">
                        Khi bật: Hiển thị nhãn TRẢ GÓP 0% và nút tính lãi suất trả góp trên trang sản phẩm.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Tồn kho & Trạng thái kinh doanh */}
                <div className={hasVariants ? "space-y-3" : "grid grid-cols-2 gap-3"}>
                  {!hasVariants && (
                    <div className="p-3 bg-white rounded-xl border border-[#E5E8EC]">
                      <label className="block text-[#141923] font-bold text-[11px] uppercase mb-1">
                        Số lượng tồn kho *
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-bold border rounded-lg focus:outline-none border-[#CBD5E1] focus:border-[#0275A9] bg-white font-mono"
                      />
                    </div>
                  )}

                  <div className="p-3 bg-white rounded-xl border border-[#E5E8EC]">
                    <label className="block text-[#141923] font-bold text-[11px] uppercase mb-1">
                      Trạng thái bán
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-bold border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                    >
                      <option value="active">🟢 Đang bán</option>
                      <option value="inactive">⚪ Tạm ẩn</option>
                    </select>
                    <p className="text-[10px] text-[#707783] mt-1">
                      {status === "active" ? "Hiển thị công khai" : "Ẩn khỏi cửa hàng"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* =========================================================================
              PHẦN 2: HÌNH ẢNH SẢN PHẨM (ĐẠI DIỆN & THƯ VIỆN)
              ========================================================================= */}
          <div className="bg-[#F8FAFC] border border-[#E5E8EC] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E8EC] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0275A9] text-white flex items-center justify-center text-xs font-black">2</span>
                <h4 className="font-extrabold text-sm text-[#141923]">Hình ảnh sản phẩm & Bộ sưu tập ({gallery.length} ảnh)</h4>
              </div>
              <span className="text-xs text-[#707783]">Click ảnh để đặt làm ảnh đại diện chính</span>
            </div>

            {/* Gallery Thumbnails List */}
            <div className="flex flex-wrap gap-3 items-center">
              {gallery.map((gImg, idx) => {
                const isPrimary = img === gImg;
                return (
                  <div
                    key={idx}
                    className={`relative w-24 h-24 rounded-xl border-2 p-1.5 bg-white transition group flex items-center justify-center ${
                      isPrimary ? "border-[#0275A9] shadow-md ring-2 ring-[#0275A9]/20" : "border-[#E5E8EC] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <img
                      src={gImg}
                      alt=""
                      onClick={() => setImg(gImg)}
                      className="w-full h-full object-contain cursor-pointer"
                    />
                    {isPrimary ? (
                      <span className="absolute top-1 left-1 bg-[#0275A9] text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded shadow-2xs">
                        Chính
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setImg(gImg)}
                        className="absolute bottom-1 inset-x-1 text-[9px] bg-[#141923]/80 hover:bg-[#0275A9] text-white font-bold py-0.5 rounded opacity-0 group-hover:opacity-100 transition cursor-pointer text-center"
                      >
                        Đặt chính
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-700 text-white flex items-center justify-center text-xs shadow-md opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      title="Xóa ảnh này"
                    >
                      ×
                    </button>
                  </div>
                );
              })}

              {/* Upload Button */}
              <label className="w-24 h-24 rounded-xl border-2 border-dashed border-[#CBD5E1] hover:border-[#0275A9] hover:bg-[#EAF4FA]/40 bg-white flex flex-col items-center justify-center text-center p-2 cursor-pointer transition">
                <Icon name="upload" className="w-5 h-5 text-[#0275A9] mb-1" />
                <span className="text-[10px] font-bold text-[#141923]">+ Tải ảnh</span>
                <span className="text-[9px] text-[#707783]">Max 2MB</span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleMultipleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Custom URL Input & Preset Images Bar */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <div className="flex-1 flex gap-2 w-full">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Dán đường dẫn ảnh trực tuyến (https://...)"
                  className="flex-1 px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomUrl}
                  className="px-4 py-1.5 bg-white border border-[#CBD5E1] hover:border-[#0275A9] text-[#141923] text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                >
                  Thêm URL
                </button>
              </div>

              {/* Presets Quick Pick */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
                <span className="text-[11px] text-[#707783] shrink-0 font-medium">Kho ảnh mẫu:</span>
                {presetImages.map((preset) => (
                  <button
                    key={preset.path}
                    type="button"
                    onClick={() => handleAddPreset(preset.path)}
                    className="p-1 rounded-lg border border-[#E5E8EC] hover:border-[#0275A9] bg-white shrink-0 cursor-pointer"
                    title={preset.name}
                  >
                    <img src={preset.path} alt="" className="w-6 h-6 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* =========================================================================
              PHẦN 3: PHÂN LOẠI HÀNG / BIẾN THỂ (KHÔNG GIỚI HẠN SỐ NHÓM, CHỨC NĂNG ĐỒNG NHẤT: ẢNH + CHỮ)
              ========================================================================= */}
          <div className="bg-[#F8FAFC] border border-[#E5E8EC] rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E5E8EC] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0275A9] text-white flex items-center justify-center text-xs font-black">3</span>
                <div>
                  <h4 className="font-extrabold text-sm text-[#141923]">Phân loại hàng / Biến thể (Tùy chọn)</h4>
                  <p className="text-[11px] text-[#707783]">Thêm không giới hạn nhóm phân loại (Màu sắc, Dung lượng, Kích cỡ, Công suất, Bảo hành...). Các nhóm có chức năng hoàn toàn giống nhau (Ảnh + Chữ).</p>
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={hasVariants}
                  onChange={(e) => setHasVariants(e.target.checked)}
                  className="w-4 h-4 text-[#0275A9] rounded border-[#CBD5E1] focus:ring-[#0275A9] cursor-pointer"
                />
                <span className="text-xs font-bold text-[#141923]">Sản phẩm có nhiều phân loại</span>
              </label>
            </div>

            {hasVariants && (() => {
              // Tính toán tổ hợp động từ các nhóm hợp lệ
              const validGroups = variantGroups.filter((g) => (g.name || "").trim() && g.options.some((o) => (o.name || "").trim()));
              const groupOptions = validGroups.map((g) => g.options.filter((o) => (o.name || "").trim()));
              
              const liveCombos = validGroups.length > 0 ? groupOptions.reduce(
                (acc, curr) => acc.flatMap((d) => curr.map((e) => [...d, e])),
                [[]]
              ).map((combo, idx) => {
                const names = combo.map((item) => item.name);
                const key = names.join(" · ");
                const comboImg = combo.find((item) => item.img)?.img || (img || (gallery && gallery[0]) || "");
                const foundV = product?.variants?.find((v) => v.name === key || (v.options && v.options.join(" · ") === key));

                // 1. Giá niêm yết gốc của biến thể
                let rawOrigPrice = combinationOrigPrices[key];
                let vOrigPrice;
                if (rawOrigPrice !== undefined) {
                  vOrigPrice = rawOrigPrice;
                } else if (foundV && (foundV.originalPrice !== undefined || foundV.giaGoc !== undefined)) {
                  vOrigPrice = foundV.originalPrice ?? foundV.giaGoc;
                } else {
                  const diffSum = combo.reduce((sum, item) => sum + (Number(item.priceDiff) || 0), 0);
                  vOrigPrice = (numOrig || numPrice) + diffSum;
                }

                // 2. Trạng thái giảm giá của biến thể
                let rawDisc = combinationDiscounts[key];
                let vHasDiscount;
                if (rawDisc !== undefined) {
                  vHasDiscount = Boolean(rawDisc);
                } else if (foundV && foundV.hasDiscount !== undefined) {
                  vHasDiscount = Boolean(foundV.hasDiscount);
                } else {
                  vHasDiscount = Boolean(hasDiscount);
                }

                // 3. Giá bán thực tế của biến thể
                let rawPrice = combinationPrices[key];
                let vPrice;
                if (rawPrice !== undefined) {
                  vPrice = rawPrice;
                } else if (foundV && foundV.price !== undefined) {
                  vPrice = foundV.price;
                } else {
                  const diffSum = combo.reduce((sum, item) => sum + (Number(item.priceDiff) || 0), 0);
                  vPrice = vHasDiscount ? (numPrice + diffSum) : ((numOrig || numPrice) + diffSum);
                }

                // 4. Tồn kho của biến thể
                let rawStock = combinationStocks[key];
                let vStock;
                if (rawStock !== undefined) {
                  vStock = rawStock;
                } else if (foundV && foundV.stock !== undefined) {
                  vStock = foundV.stock;
                } else {
                  vStock = 10;
                }

                const displayOrigPrice = vOrigPrice === "" ? 0 : Number(vOrigPrice);
                const displayPrice = vPrice === "" ? 0 : Number(vPrice);
                const displayStock = vStock === "" ? 0 : (Math.max(0, parseInt(vStock, 10)) || 0);

                return {
                  id: "comb_" + idx,
                  key,
                  name: key,
                  options: names,
                  img: comboImg,
                  originalPrice: vOrigPrice,
                  displayOrigPrice,
                  hasDiscount: vHasDiscount,
                  price: vPrice,
                  displayPrice,
                  stock: vStock,
                  displayStock,
                  priceDiff: displayPrice - numPrice,
                };
              }) : [];

              return (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* DANH SÁCH CÁC NHÓM PHÂN LOẠI (CHỨC NĂNG HOÀN TOÀN GIỐNG NHAU) */}
                  <div className="space-y-4">
                    {variantGroups.map((group, grpIdx) => (
                      <div key={group.id || grpIdx} className="p-4 bg-white border border-[#E5E8EC] rounded-xl space-y-3 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E8EC] pb-2.5">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="px-2.5 py-0.5 bg-[#EAF4FA] text-[#0275A9] font-black text-xs rounded-md">
                              Nhóm {grpIdx + 1}
                            </span>
                            <label className="text-xs font-bold text-[#707783] shrink-0">Tên nhóm:</label>
                            <input
                              type="text"
                              value={group.name}
                              onChange={(e) => handleUpdateGroupName(grpIdx, e.target.value)}
                              placeholder="VD: Màu sắc, Dung lượng, Kích cỡ, Công suất, Bảo hành..."
                              className="w-full max-w-xs px-2.5 py-1 text-xs font-bold text-[#141923] border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-[#F8FAFC]"
                            />
                          </div>
                          <div className="flex items-center gap-2 self-start sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleAddOption(grpIdx)}
                              className="px-3 py-1.5 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            >
                              <Icon name="plus" className="w-3.5 h-3.5" />
                              <span>Thêm lựa chọn</span>
                            </button>
                            {variantGroups.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveGroup(grpIdx)}
                                className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 text-xs font-bold rounded-lg transition cursor-pointer"
                                title="Xóa nhóm phân loại này"
                              >
                                Xóa nhóm
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Danh sách lựa chọn của nhóm này (Ảnh + Chữ đồng nhất) */}
                        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                          {group.options.map((opt, optIdx) => (
                            <div key={opt.id || optIdx} className="p-2.5 bg-[#F8FAFC] border border-[#E5E8EC] rounded-lg flex items-center gap-2.5">
                              {/* Thumbnail xem trước ảnh */}
                              <div className="w-10 h-10 rounded-lg bg-white border border-[#CBD5E1] flex items-center justify-center shrink-0 overflow-hidden">
                                {opt.img ? (
                                  <img src={opt.img} alt={opt.name} className="w-full h-full object-contain p-0.5" onError={(e) => { e.target.style.display = 'none'; }} />
                                ) : (
                                  <Icon name="image" className="w-4 h-4 text-[#94A3B8]" />
                                )}
                              </div>

                              {/* Ô nhập URL ảnh */}
                              <div className="w-2/5 min-w-0">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={opt.img || ""}
                                    onChange={(e) => handleUpdateOption(grpIdx, optIdx, "img", e.target.value)}
                                    placeholder="URL ảnh (tùy chọn)..."
                                    className="w-full px-2 py-1 text-xs border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                                  />
                                  {gallery && gallery.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextImg = gallery[optIdx % gallery.length] || gallery[0];
                                        handleUpdateOption(grpIdx, optIdx, "img", nextImg);
                                      }}
                                      className="px-2 py-1 text-[10px] font-semibold text-[#0275A9] hover:bg-[#EAF4FA] border border-[#CBD5E1] rounded-lg transition shrink-0 cursor-pointer"
                                      title="Lấy ảnh từ thư viện sản phẩm"
                                    >
                                      Mẫu
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Ô nhập tên lựa chọn (Chữ) */}
                              <div className="flex-1 min-w-0">
                                <input
                                  type="text"
                                  value={opt.name}
                                  onChange={(e) => handleUpdateOption(grpIdx, optIdx, "name", e.target.value)}
                                  placeholder="Tên lựa chọn (VD: Titan Sa Mạc, 128 GB, 65W, Size L...)"
                                  className="w-full px-2.5 py-1 text-xs font-bold border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                                />
                              </div>

                              {/* Nút xóa lựa chọn */}
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(grpIdx, optIdx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition cursor-pointer shrink-0"
                                title="Xóa lựa chọn này"
                              >
                                <Icon name="trash-2" className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* NÚT THÊM NHÓM MỚI (KHÔNG GIỚI HẠN SỐ NHÓM) */}
                  <div className="text-center py-2">
                    <button
                      type="button"
                      onClick={handleAddGroup}
                      className="px-5 py-2.5 bg-white hover:bg-[#EAF4FA] text-[#0275A9] border-2 border-dashed border-[#0275A9]/40 hover:border-[#0275A9] text-xs font-extrabold rounded-xl transition cursor-pointer inline-flex items-center gap-2 shadow-2xs"
                    >
                      <Icon name="plus" className="w-4 h-4 text-[#0275A9]" />
                      <span>+ Thêm nhóm phân loại mới (Nhóm {variantGroups.length + 1})</span>
                    </button>
                  </div>

                  {/* BẢNG PHÂN LOẠI HÀNG: GIÁ GỐC, TÙY CHỌN GIẢM GIÁ, GIÁ BÁN & TỒN KHO */}
                  {(() => {
                    const totalVariantStock = liveCombos.reduce((sum, c) => sum + (c.displayStock || 0), 0);
                    return (
                      <div className="p-4 bg-white border border-[#E5E8EC] rounded-xl space-y-3.5 shadow-2xs">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E5E8EC] pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="font-extrabold text-xs text-[#141923] uppercase">
                                Bảng phân loại hàng: Giá gốc, Giảm giá, Giá bán & Tồn kho
                              </h5>
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-black">
                                Tổng kho: {totalVariantStock} máy
                              </span>
                            </div>
                            <p className="text-[11px] text-[#707783] mt-0.5">
                              Tùy chọn tích chọn giảm giá cho từng phiên bản. Biến thể bỏ tích sẽ bán đúng giá niêm yết gốc.
                            </p>
                          </div>

                          {/* Bộ công cụ thao tác hàng loạt */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Áp dụng giảm giá nhanh theo % cho tất cả biến thể */}
                            <div className="flex items-center gap-1 bg-rose-50/70 p-1 rounded-lg border border-rose-200">
                              <span className="text-[10px] font-bold text-rose-700 pl-1 hidden sm:inline">Giảm giá:</span>
                              <input
                                type="number"
                                min="1"
                                max="99"
                                value={batchDiscountPctInput}
                                onChange={(e) => setBatchDiscountPctInput(e.target.value)}
                                placeholder="%"
                                className="w-12 px-1 py-0.5 text-xs font-bold border border-rose-300 rounded focus:border-rose-600 focus:outline-none bg-white text-center text-rose-700"
                              />
                              <span className="text-[10px] font-bold text-rose-700">%</span>
                              <button
                                type="button"
                                onClick={() => handleApplyBatchDiscount(liveCombos)}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded transition cursor-pointer"
                              >
                                Áp dụng tất cả
                              </button>
                            </div>

                            {/* Áp dụng tồn kho nhanh */}
                            <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-lg border border-[#CBD5E1]">
                              <span className="text-[10px] font-bold text-[#707783] pl-1 hidden sm:inline">Kho:</span>
                              <input
                                type="number"
                                min="0"
                                value={batchStockInput}
                                onChange={(e) => setBatchStockInput(e.target.value)}
                                placeholder="Kho..."
                                className="w-14 px-1 py-0.5 text-xs font-bold border border-[#CBD5E1] rounded focus:border-emerald-600 focus:outline-none bg-white text-center"
                              />
                              <button
                                type="button"
                                onClick={() => handleApplyBatchStock(liveCombos)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded transition cursor-pointer"
                              >
                                Áp kho
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="border border-[#E5E8EC] rounded-xl overflow-hidden divide-y divide-[#E5E8EC] max-h-96 overflow-y-auto">
                          {/* Header bảng */}
                          <div className="bg-[#F8FAFC] px-3.5 py-2 flex items-center text-[10px] font-extrabold text-[#707783] uppercase gap-2">
                            <div className="flex-1">Tổ hợp phiên bản</div>
                            <div className="w-24 text-center">Tồn kho</div>
                            <div className="w-36 text-right">Giá niêm yết gốc</div>
                            <div className="w-32 text-center">Giảm giá?</div>
                            <div className="w-40 text-right">Giá bán thực tế</div>
                          </div>

                          {/* Các dòng tổ hợp */}
                          {liveCombos.map((combo) => {
                            const cStock = combo.displayStock;
                            const isDisc = combo.hasDiscount;
                            const origP = combo.displayOrigPrice;
                            const saleP = combo.displayPrice;
                            const diff = origP - saleP;

                            return (
                              <div key={combo.key} className="px-3.5 py-2.5 flex items-center justify-between hover:bg-[#F8FAFC] gap-2">
                                <div className="flex-1 flex items-center gap-2 min-w-0">
                                  {combo.img && (
                                    <img src={combo.img} alt={combo.name} className="w-7 h-7 rounded object-contain border border-[#E5E8EC] shrink-0" />
                                  )}
                                  <span className="text-xs font-bold text-[#141923] truncate" title={combo.name}>{combo.name}</span>
                                </div>

                                {/* 1. Cột Tồn kho */}
                                <div className="w-24 flex items-center justify-center gap-1 shrink-0">
                                  <input
                                    type="number"
                                    min="0"
                                    value={combo.stock}
                                    onChange={(e) => handleUpdateCombinationStock(combo.key, e.target.value)}
                                    placeholder="10"
                                    className="w-14 px-1.5 py-1 text-xs font-bold text-center border border-[#CBD5E1] rounded-lg focus:border-emerald-600 focus:outline-none bg-white"
                                  />
                                </div>

                                {/* 2. Cột Giá niêm yết gốc */}
                                <div className="w-36 flex items-center justify-end shrink-0">
                                  <input
                                    type="number"
                                    step="10000"
                                    min="0"
                                    value={combo.originalPrice}
                                    onChange={(e) => handleUpdateCombinationOrigPrice(combo.key, e.target.value)}
                                    placeholder="28490000"
                                    className="w-32 px-2 py-1 text-xs font-bold text-right text-[#707783] border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                                  />
                                </div>

                                {/* 3. Cột Giảm giá riêng cho biến thể (Checkbox + Ô nhập % trực tiếp) */}
                                <div className="w-32 flex flex-col items-center justify-center shrink-0">
                                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={isDisc}
                                      onChange={(e) => handleToggleCombinationDiscount(combo.key, e.target.checked, combo.originalPrice)}
                                      className="w-3.5 h-3.5 text-rose-600 rounded border-[#CBD5E1] focus:ring-rose-500 cursor-pointer"
                                    />
                                    <span className={`text-[11px] font-bold ${isDisc ? "text-rose-600" : "text-[#707783]"}`}>
                                      {isDisc ? "Áp dụng" : "Không giảm"}
                                    </span>
                                  </label>
                                  {isDisc ? (
                                    <div className="flex items-center gap-1 mt-1">
                                      <span className="text-[10px] text-rose-600 font-bold">-</span>
                                      <input
                                        type="number"
                                        min="1"
                                        max="99"
                                        value={diff > 0 && origP > 0 ? Math.round((diff / origP) * 100) : ""}
                                        onChange={(e) => handleUpdateCombinationPercent(combo.key, e.target.value, origP)}
                                        placeholder="%"
                                        className="w-12 px-1 py-0.5 text-xs font-bold text-center border border-rose-300 rounded focus:border-rose-600 focus:outline-none bg-rose-50/50 text-rose-700"
                                      />
                                      <span className="text-[10px] text-rose-600 font-bold">%</span>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-[#707783] mt-0.5">Bán đúng giá gốc</span>
                                  )}
                                </div>

                                {/* 4. Cột Giá bán thực tế (Khách thanh toán) */}
                                <div className="w-40 flex flex-col items-end justify-center shrink-0">
                                  <input
                                    type="number"
                                    step="10000"
                                    min="0"
                                    value={combo.price}
                                    onChange={(e) => handleUpdateCombinationPrice(combo.key, e.target.value)}
                                    className={`w-36 px-2 py-1 text-xs font-black text-right rounded-lg focus:outline-none ${
                                      isDisc
                                        ? "text-rose-700 border border-rose-300 bg-rose-50/40 focus:border-rose-600"
                                        : "text-[#0275A9] border border-[#CBD5E1] bg-white focus:border-[#0275A9]"
                                    }`}
                                  />
                                  {isDisc && diff > 0 && (
                                    <span className="text-[9px] text-rose-600 font-bold mt-0.5">
                                      Tiết kiệm: {formatVND(diff)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>

          {/* =========================================================================
              PHẦN 4: BÀI VIẾT MÔ TẢ & THÔNG SỐ KỸ THUẬT (QUILL WYSIWYG 2.0 KẺ BẢNG)
              ========================================================================= */}
          <div className="bg-[#F8FAFC] border border-[#E5E8EC] rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#E5E8EC] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0275A9] text-white flex items-center justify-center text-xs font-black">4</span>
                <h4 className="font-extrabold text-sm text-[#141923]">Bài viết mô tả & Thông số kỹ thuật (Soạn thảo văn bản & Kẻ bảng)</h4>
              </div>
              <p className="text-xs text-[#707783] mt-1">
                Soạn thảo nội dung đánh giá chi tiết, chèn hình ảnh và kẻ bảng thông số kỹ thuật trực tiếp bằng trình soạn thảo.
              </p>
            </div>

            <RichTextEditor
              editorId="product-unified-desc-editor"
              initialValue={desc}
              onChange={(content) => setDesc(content)}
            />
          </div>

        </form>

        {/* Modal Footer (Sticky Summary Bar) */}
        <div className="p-4 px-6 border-t border-[#E5E8EC] flex items-center justify-between bg-white rounded-b-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-[#E5E8EC] bg-[#F8FAFC] flex items-center justify-center p-1 shrink-0">
              <img
                src={img || "src/assets/img/phone-iphone-16-pro.png"}
                alt=""
                className="w-full h-full object-contain"
                onError={(e) => { e.target.onerror = null; e.target.src = "src/assets/img/phone-iphone-16-pro.png"; }}
              />
            </div>
            <div className="text-xs">
              <div className="font-bold text-[#141923] truncate max-w-xs">{name || "Chưa đặt tên sản phẩm"}</div>
              <div className="text-[11px] text-[#707783] flex items-center gap-2">
                <span className="font-bold text-[#0275A9]">{hasVariants ? "Theo bảng biến thể" : formatVND(numPrice)}</span>
                {numDisc > 0 && <span className="text-rose-600 font-semibold">(Tiết kiệm {formatVND(numDisc)})</span>}
                {isInstallment && <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 rounded">Trả góp 0%</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#141923] hover:bg-[#F5F6F8] transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-6 py-2.5 rounded-xl bg-[#0275A9] hover:bg-[#02628e] text-xs font-bold text-white transition shadow-sm active:scale-98 cursor-pointer flex items-center gap-2"
            >
              <Icon name="check" className="w-4 h-4" />
              <span>{isEditing ? "Cập nhật sản phẩm" : "Lưu sản phẩm mới"}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

// =========================================================================
// XÁC THỰC ADMIN: đăng nhập, token phiên, gọi API kèm Authorization
// =========================================================================
const ADMIN_TOKEN_KEY = "net_admin_token";
const ADMIN_API_BASE = (location.protocol.startsWith("http") && location.port !== "5173")
  ? location.origin + "/api"
  : "http://" + (location.hostname || "localhost") + ":5000/api";

function adminFetch(url, options = {}) {
  const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(url, { ...options, headers }).then((res) => {
    if (res.status === 401) {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      window.dispatchEvent(new Event("net-admin-unauthorized"));
    }
    return res;
  });
}

function AdminLogin({ onLoggedIn }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(ADMIN_API_BASE + "/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setError(data.message || "Đăng nhập thất bại. Vui lòng thử lại.");
        return;
      }
      sessionStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      onLoggedIn();
    } catch (err) {
      setError("Không kết nối được máy chủ. Hãy kiểm tra backend đã chạy chưa.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8] px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm bg-white rounded-2xl border border-[#E5E8EC] shadow-sm p-8 space-y-5">
        <div className="text-center space-y-1">
          <div className="text-3xl font-black text-[#0275A9]">nét.</div>
          <h1 className="text-sm font-extrabold text-[#141923]">Đăng nhập Quản trị</h1>
          <p className="text-xs text-[#707783]">Chỉ dành cho quản trị viên cửa hàng</p>
        </div>
        <div>
          <label className="text-xs font-bold text-[#141923] block mb-1">Tên đăng nhập</label>
          <input
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-3 py-2.5 border border-[#CBD5E1] rounded-xl text-sm focus:outline-none focus:border-[#0275A9]"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-[#141923] block mb-1">Mật khẩu</label>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2.5 border border-[#CBD5E1] rounded-xl text-sm focus:outline-none focus:border-[#0275A9]"
          />
        </div>
        {error && <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</div>}
        <button
          type="submit"
          disabled={loading || !username || !password}
          className="w-full py-3 bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-white text-xs font-bold rounded-xl transition cursor-pointer"
        >
          {loading ? "Đang đăng nhập..." : "Đăng nhập"}
        </button>
      </form>
    </div>
  );
}

function AdminGate() {
  const [authState, setAuthState] = useState("checking"); // "checking" | "loggedOut" | "loggedIn"

  useEffect(() => {
    const onUnauthorized = () => setAuthState("loggedOut");
    window.addEventListener("net-admin-unauthorized", onUnauthorized);
    if (!sessionStorage.getItem(ADMIN_TOKEN_KEY)) {
      setAuthState("loggedOut");
    } else {
      adminFetch(ADMIN_API_BASE + "/admin/me")
        .then((res) => setAuthState(res.ok ? "loggedIn" : "loggedOut"))
        .catch(() => setAuthState("loggedOut"));
    }
    return () => window.removeEventListener("net-admin-unauthorized", onUnauthorized);
  }, []);

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAuthState("loggedOut");
  };

  if (authState === "checking") {
    return <div className="min-h-screen flex items-center justify-center text-xs text-[#707783]">Đang kiểm tra phiên đăng nhập...</div>;
  }
  if (authState === "loggedOut") {
    return <AdminLogin onLoggedIn={() => setAuthState("loggedIn")} />;
  }
  return <AdminApp onLogout={handleLogout} />;
}

// =========================================================================
// TAB THANH TOÁN & MÃ QR: nhập tài khoản thủ công hoặc tải ảnh mã QR, xác nhận đã nhận tiền
// =========================================================================
const BANK_SUGGESTIONS = ["MB", "VCB", "TCB", "ACB", "BIDV", "VPB", "TPB", "CTG", "STB", "SHB", "OCB", "MSB", "VIB", "HDB", "EIB", "LPB", "AGRIBANK", "SCB"];
const MAX_QR_UPLOAD_BYTES = 1.5 * 1024 * 1024;

function PaymentsPanel({ orders, onOrdersChanged }) {
  const [form, setForm] = useState({ bankId: "", accountNo: "", accountName: "" });
  const [qrState, setQrState] = useState({ hasQrImage: false, qrImageVersion: "" });
  const [message, setMessage] = useState(null);
  const [qrMessage, setQrMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });
  const [pwMessage, setPwMessage] = useState(null);
  const [payosEnabled, setPayosEnabled] = useState(false);
  const [payosMessage, setPayosMessage] = useState(null);
  const [payosBusy, setPayosBusy] = useState(false);

  const applyConfig = (c) => {
    setPayosEnabled(Boolean(c.payosEnabled));
    setForm({ bankId: c.bankId || "", accountNo: c.accountNo || "", accountName: c.accountName || "" });
    setQrState({ hasQrImage: Boolean(c.hasQrImage), qrImageVersion: c.qrImageVersion || "" });
  };

  useEffect(() => {
    adminFetch(ADMIN_API_BASE + "/payment/config")
      .then((res) => res.json())
      .then(applyConfig)
      .catch((err) => console.warn("[Admin] Không tải được cấu hình thanh toán:", err));
  }, []);

  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await adminFetch(ADMIN_API_BASE + "/payment/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Lưu cấu hình thất bại." });
        return;
      }
      applyConfig(data.config);
      setMessage({ type: "ok", text: "Đã lưu tài khoản nhận tiền. Mã QR trên cửa hàng cập nhật ngay." });
    } catch (err) {
      setMessage({ type: "error", text: "Không kết nối được máy chủ." });
    } finally {
      setSaving(false);
    }
  };

  const handleQrFile = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setQrMessage(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setQrMessage({ type: "error", text: "Chỉ nhận ảnh PNG, JPEG hoặc WebP." });
      return;
    }
    if (file.size > MAX_QR_UPLOAD_BYTES) {
      setQrMessage({ type: "error", text: "Ảnh quá lớn, vui lòng chọn ảnh nhỏ hơn 1,5MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await adminFetch(ADMIN_API_BASE + "/payment/qr-image", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: reader.result }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        applyConfig(data.config);
        setQrMessage({ type: "ok", text: "Đã tải ảnh mã QR lên. Khách sẽ thấy ảnh này khi thanh toán." });
      } else {
        setQrMessage({ type: "error", text: data.message || "Tải ảnh thất bại." });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveQr = async () => {
    if (!confirm("Gỡ ảnh mã QR đã tải lên? Cửa hàng sẽ tự tạo mã QR từ thông tin tài khoản (nếu đã nhập).")) return;
    const res = await adminFetch(ADMIN_API_BASE + "/payment/qr-image", { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      applyConfig(data.config);
      setQrMessage({ type: "ok", text: "Đã gỡ ảnh mã QR." });
    }
  };

  const handleRegisterPayosWebhook = async () => {
    if (!confirm("Đăng ký địa chỉ webhook của cửa hàng này với payOS? payOS sẽ gửi một giao dịch mẫu để kiểm tra.")) return;
    setPayosBusy(true);
    setPayosMessage(null);
    try {
      const res = await adminFetch(ADMIN_API_BASE + "/payment/payos/confirm-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPayosMessage({ type: "ok", text: "Đã đăng ký webhook: " + data.webhookUrl });
      } else {
        setPayosMessage({ type: "error", text: data.message || "Đăng ký webhook thất bại." });
      }
    } catch (err) {
      setPayosMessage({ type: "error", text: "Không kết nối được máy chủ." });
    } finally {
      setPayosBusy(false);
    }
  };

  const handleConfirmOrder = async (orderId) => {
    if (!confirm("Xác nhận đã nhận đủ tiền cho đơn #" + orderId + "? Chỉ dùng khi đã đối chiếu sao kê ngân hàng.")) return;
    const res = await adminFetch(ADMIN_API_BASE + "/payment/orders/" + encodeURIComponent(orderId) + "/confirm", { method: "POST" });
    if (res.ok) {
      if (onOrdersChanged) onOrdersChanged();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.message || "Không xác nhận được đơn hàng.");
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMessage(null);
    const res = await adminFetch(ADMIN_API_BASE + "/admin/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pwForm),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setPwForm({ currentPassword: "", newPassword: "" });
      setPwMessage({ type: "ok", text: "Đã đổi mật khẩu." });
    } else {
      setPwMessage({ type: "error", text: data.message || "Đổi mật khẩu thất bại." });
    }
  };

  const hasBankInfo = Boolean(form.bankId && form.accountNo && form.accountName);
  const autoQrUrl = hasBankInfo
    ? "https://img.vietqr.io/image/" + encodeURIComponent(form.bankId) + "-" + encodeURIComponent(form.accountNo)
      + "-compact2.png?amount=10000&addInfo=NET12345678&accountName=" + encodeURIComponent(form.accountName)
    : "";
  const uploadedQrUrl = qrState.hasQrImage ? ADMIN_API_BASE + "/payment/qr-image?v=" + qrState.qrImageVersion : "";
  const previewUrl = uploadedQrUrl || autoQrUrl;
  const pendingOrders = (orders || []).filter((o) => o.paymentMethod === "vietqr" && !o.isPaid && o.statusCode !== "cancelled");
  const messageClass = (m) => (m.type === "ok" ? "text-emerald-700 bg-emerald-50 border-emerald-200" : "text-rose-700 bg-rose-50 border-rose-200");
  const inputClass = "w-full px-3 py-2.5 border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#0275A9]";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <form onSubmit={handleSave} className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-4">
            <div>
              <h3 className="font-extrabold text-sm text-[#141923]">1. Nhập thông tin tài khoản nhận tiền</h3>
              <p className="text-xs text-[#707783]">Nếu không tải ảnh QR (mục 2), cửa hàng tự tạo mã VietQR đã điền sẵn số tiền và nội dung cho từng đơn.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-bold text-[#141923] block mb-1">Ngân hàng (mã VietQR)</label>
                <input list="net-bank-list" value={form.bankId} onChange={(e) => updateField("bankId", e.target.value.toUpperCase())}
                  placeholder="VD: SHB, MB, VCB" className={inputClass} />
                <datalist id="net-bank-list">{BANK_SUGGESTIONS.map((b) => <option key={b} value={b} />)}</datalist>
              </div>
              <div>
                <label className="font-bold text-[#141923] block mb-1">Số tài khoản</label>
                <input value={form.accountNo} onChange={(e) => updateField("accountNo", e.target.value)} inputMode="numeric"
                  placeholder="Chỉ gồm chữ số" className={inputClass} />
              </div>
              <div>
                <label className="font-bold text-[#141923] block mb-1">Chủ tài khoản (HOA, không dấu)</label>
                <input value={form.accountName} onChange={(e) => updateField("accountName", e.target.value.toUpperCase())}
                  placeholder="NGUYEN VAN A" className={inputClass} />
              </div>
            </div>
            {message && <div className={"text-xs border rounded-lg px-3 py-2 " + messageClass(message)}>{message.text}</div>}
            <button type="submit" disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer">
              {saving ? "Đang lưu..." : "Lưu tài khoản nhận tiền"}
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-3 text-xs">
            <div>
              <h3 className="font-extrabold text-sm text-[#141923]">2. Hoặc tải ảnh mã QR của bạn lên</h3>
              <p className="text-[#707783]">Dùng ảnh QR chụp từ app ngân hàng (PNG, JPEG, WebP, dưới 1,5MB). Khi có ảnh, khách sẽ thấy ảnh này, kèm số tiền và nội dung cần nhập.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="px-4 py-2.5 rounded-xl bg-[#141923] hover:bg-[#0275A9] text-white font-bold transition cursor-pointer">
                {qrState.hasQrImage ? "Đổi ảnh QR" : "Chọn ảnh QR"}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleQrFile} className="hidden" />
              </label>
              {qrState.hasQrImage && (
                <button type="button" onClick={handleRemoveQr}
                  className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer">
                  Gỡ ảnh
                </button>
              )}
            </div>
            {qrMessage && <div className={"border rounded-lg px-3 py-2 " + messageClass(qrMessage)}>{qrMessage.text}</div>}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-3 text-center">
          <h3 className="font-extrabold text-sm text-[#141923] text-left">Khách sẽ thấy mã này</h3>
          {previewUrl ? (
            <>
              <img src={previewUrl} alt="Mã QR xem trước" className="w-52 mx-auto rounded-xl border border-[#E5E8EC]" />
              <p className="text-[11px] text-[#707783]">
                {qrState.hasQrImage ? "Ảnh bạn đã tải lên." : "Mã tự tạo (mẫu 10.000₫)."} Hãy quét thử bằng app ngân hàng để kiểm tra đúng chủ tài khoản.
              </p>
            </>
          ) : (
            <p className="text-xs text-[#707783] py-10">Nhập thông tin tài khoản hoặc tải ảnh QR để xem trước.</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-3 text-xs">
        <div>
          <h3 className="font-extrabold text-sm text-[#141923]">payOS - thanh toán QR tự động</h3>
          <p className="text-[#707783]">
            {payosEnabled
              ? "Đã cấu hình khóa payOS trên máy chủ. Bấm nút bên dưới một lần sau khi deploy (hoặc khi đổi địa chỉ cửa hàng) để payOS biết nơi gửi thông báo khi khách chuyển khoản."
              : "Chưa cấu hình khóa payOS trên máy chủ (PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY). Cửa hàng đang dùng QR thủ công ở trên."}
          </p>
        </div>
        <button type="button" onClick={handleRegisterPayosWebhook} disabled={!payosEnabled || payosBusy}
          className="px-5 py-2.5 rounded-xl bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer">
          {payosBusy ? "Đang đăng ký..." : "Đăng ký webhook payOS"}
        </button>
        {payosMessage && <div className={"border rounded-lg px-3 py-2 " + messageClass(payosMessage)}>{payosMessage.text}</div>}
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-3">
        <h3 className="font-extrabold text-sm text-[#141923]">3. Đơn chờ thanh toán chuyển khoản ({pendingOrders.length})</h3>
        <p className="text-xs text-[#707783]">Kiểm tra sao kê ngân hàng, thấy khách đã chuyển đúng số tiền và nội dung thì bấm xác nhận.</p>
        {pendingOrders.length === 0 ? (
          <p className="text-xs text-[#707783]">Không có đơn nào đang chờ thanh toán.</p>
        ) : (
          <div className="divide-y divide-[#E5E8EC] text-xs">
            {pendingOrders.map((o) => (
              <div key={o.orderId} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-black text-[#0275A9]">#{o.orderId}</span>
                  <span className="text-[#707783]"> · {o.customerName} · {formatDate(o.createdAt)}</span>
                  {o.payosWarning && <div className="text-rose-600 font-bold mt-0.5">Cần đối soát: {o.payosWarning}</div>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-[#141923]">{formatVND(o.total)}</span>
                  <button onClick={() => handleConfirmOrder(o.orderId)}
                    className="px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 font-bold cursor-pointer">
                    Xác nhận đã nhận tiền
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-3 text-xs max-w-xl">
        <h3 className="font-extrabold text-sm text-[#141923]">4. Đổi mật khẩu quản trị</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="password" autoComplete="current-password" placeholder="Mật khẩu hiện tại" value={pwForm.currentPassword}
            onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className={inputClass} />
          <input type="password" autoComplete="new-password" placeholder="Mật khẩu mới (từ 8 ký tự)" value={pwForm.newPassword}
            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className={inputClass} />
        </div>
        {pwMessage && <div className={"border rounded-lg px-3 py-2 " + messageClass(pwMessage)}>{pwMessage.text}</div>}
        <button type="submit" disabled={!pwForm.currentPassword || !pwForm.newPassword}
          className="px-5 py-2.5 rounded-xl bg-[#141923] hover:bg-[#0275A9] disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer">
          Đổi mật khẩu
        </button>
      </form>
    </div>
  );
}

function AdminApp({ onLogout }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState(DEFAULT_PRODUCTS);
  const [backendStatus, setBackendStatus] = useState("checking"); // "online" | "offline" | "checking"
  const [vouchers, setVouchers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [replyingReviewId, setReplyingReviewId] = useState(null);
  const [reviewReplyContent, setReviewReplyContent] = useState("");
  const [comments, setComments] = useState([]);
  const [replyingCommentId, setReplyingCommentId] = useState(null);
  const [replyContent, setReplyContent] = useState("");

  // State quản lý Banners, Articles, FAQs, Settings từ Backend SQLite
  const [banners, setBanners] = useState([]);
  const [articles, setArticles] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [storeSettings, setStoreSettings] = useState({});
  const [heroForm, setHeroForm] = useState({
    tag: "01 / CHIẾN DỊCH CHÍNH",
    title: "Đỉnh cao.\\nTrong tầm tay.",
    description: "Titan sa mạc. Nâng cấp camera 48MP Fusion và chip A18 Pro tối tân. Sẵn sàng cho mọi sáng tạo đỉnh cao.",
    buttonText: "Khám phá ngay",
    buttonLink: "#/product/p1",
    priceText: "28.490.000₫",
    img: "src/assets/img/hero-iphone-16-pro.png",
  });
  const [editingArticle, setEditingArticle] = useState(null);
  const [isArticleModalOpen, setIsArticleModalOpen] = useState(false);

  const BACKEND_URL = ADMIN_API_BASE;

  // Nạp danh sách đơn hàng trực tiếp từ Database SQLite
  const fetchOrdersFromDb = async () => {
    try {
      const res = await adminFetch(`${BACKEND_URL}/orders`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setOrders(data);
          return data;
        }
      }
    } catch (err) {
      console.warn("[Admin] Chưa kết nối được Backend orders:", err);
    }
  };

  // Nạp danh sách sản phẩm trực tiếp từ Database SQLite
  const fetchProductsFromDb = async () => {
    try {
      const res = await adminFetch(`${BACKEND_URL}/products`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setProducts(data);
          setBackendStatus("online");
          return data;
        }
      }
    } catch (err) {
      console.warn("[Admin] Chưa kết nối được Backend products:", err);
      setBackendStatus("offline");
    }
  };

  // Kiểm tra sức khỏe kết nối Backend
  const checkBackendHealth = async () => {
    try {
      const res = await adminFetch(`${BACKEND_URL}/health`);
      if (res.ok) {
        setBackendStatus("online");
        return true;
      }
      setBackendStatus("offline");
      return false;
    } catch {
      setBackendStatus("offline");
      return false;
    }
  };

  useEffect(() => {
    checkBackendHealth();
    const timer = setInterval(() => {
      checkBackendHealth();
      fetchOrdersFromDb();
      adminFetch(`${BACKEND_URL}/products/reviews`)
        .then((res) => res.json())
        .then((data) => { if (Array.isArray(data)) setReviews(data); })
        .catch(() => {});
      adminFetch(`${BACKEND_URL}/comments`)
        .then((res) => res.json())
        .then((data) => { if (Array.isArray(data)) setComments(data); })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Nạp toàn bộ dữ liệu thật trực tiếp từ SQLite Database khi mở Admin
  useEffect(() => {
    fetchProductsFromDb();

    fetchOrdersFromDb();

    adminFetch(`${BACKEND_URL}/banners`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setBanners(data);
          const h = data.find((b) => b.id === "hero");
          if (h) setHeroForm({ ...h });
        }
      })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend banners:", err));

    adminFetch(`${BACKEND_URL}/articles`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setArticles(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend articles:", err));

    adminFetch(`${BACKEND_URL}/faqs`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setFaqs(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend faqs:", err));

    adminFetch(`${BACKEND_URL}/settings`)
      .then((res) => res.json())
      .then((data) => { if (data) setStoreSettings(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend settings:", err));

    adminFetch(`${BACKEND_URL}/comments`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setComments(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend comments:", err));

    adminFetch(`${BACKEND_URL}/vouchers`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setVouchers(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend vouchers:", err));

    adminFetch(`${BACKEND_URL}/products/reviews`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setReviews(data); })
      .catch((err) => console.warn("[Admin] Chưa kết nối được Backend reviews:", err));
  }, []);

  // Sync back to storage on change
  // Đơn hàng đồng bộ 100% qua Database SQLite (Đã loại bỏ lưu ảo net_orders)
  // Sản phẩm đồng bộ 100% qua Database SQLite (Đã loại bỏ lưu ảo net_products)
  // Vouchers lưu trực tiếp vào SQLite
  // Reviews lưu trực tiếp vào SQLite

  // Modals & UI States
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Filters
  const [orderFilter, setOrderFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [productCatFilter, setProductCatFilter] = useState("all");
  const [productSearch, setProductSearch] = useState("");

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleReplyReview = async (reviewId) => {
    if (!reviewReplyContent.trim()) {
      showToast("Vui lòng nhập nội dung phản hồi", "info");
      return;
    }
    try {
      const res = await adminFetch(`${BACKEND_URL}/products/reviews/${encodeURIComponent(reviewId)}/reply`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: reviewReplyContent.trim() })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const clean = reviewReplyContent.trim();
      setReviews((prev) =>
        Array.isArray(prev)
          ? prev.map((r) => (r.id === reviewId ? { ...r, reply: clean } : r))
          : prev
      );
      setReplyingReviewId(null);
      setReviewReplyContent("");
      showToast("Đã gửi phản hồi đánh giá thành công!", "success");
    } catch (err) {
      showToast("Lỗi khi gửi phản hồi: " + err.message, "rose");
    }
  };

  const handleReplyComment = async (commentId) => {
    if (!replyContent.trim()) {
      showToast("Vui lòng nhập nội dung phản hồi", "info");
      return;
    }
    try {
      await adminFetch(`${BACKEND_URL}/comments/${commentId}/reply`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: replyContent.trim() })
      });
      setComments(prev => prev.map(c => c.id === commentId ? { ...c, reply: replyContent.trim() } : c));
      setReplyingCommentId(null);
      setReplyContent("");
      showToast("Đã gửi phản hồi của QTV thành công!", "success");
    } catch (err) {
      showToast("Lỗi khi gửi phản hồi: " + err.message, "rose");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!confirm("Bạn có chắc muốn xóa bình luận này khỏi hệ thống?")) return;
    try {
      await adminFetch(`${BACKEND_URL}/comments/${commentId}`, { method: "DELETE" });
      setComments(prev => prev.filter(c => c.id !== commentId));
      showToast("Đã xóa bình luận thành công!", "info");
    } catch (err) {
      showToast("Lỗi khi xóa: " + err.message, "rose");
    }
  };

  // Order Handlers (100% Real Database SQLite)
  const handleStatusChange = async (orderId, newStatus) => {
    const cleanId = String(orderId).replace(/^#+/, "");
    try {
      const res = await adminFetch(`${BACKEND_URL}/orders/${encodeURIComponent(cleanId)}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, trangThai: newStatus }),
      });
      const updated = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(updated.message || `HTTP ${res.status}`);
      await fetchOrdersFromDb();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(updated);
      }
      showToast(`Đã cập nhật trạng thái đơn #${cleanId} thành: ${updated.status || newStatus}!`, "success");
    } catch (err) {
      console.error("[handleStatusChange] Lỗi:", err);
      showToast(`Lỗi cập nhật trạng thái đơn: ${err.message}`, "error");
    }
  };

  // Product Handlers (100% Real Database SQLite)
  const handleSaveProduct = async (prodData) => {
    try {
      if (prodData.id) {
        // Cập nhật sản phẩm thật vào SQLite qua API PUT
        const res = await adminFetch(`${BACKEND_URL}/products/${prodData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(prodData),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || `Mã lỗi HTTP: ${res.status}`);
        }
        await fetchProductsFromDb();
        showToast(`✅ Đã lưu cập nhật sản phẩm "${prodData.name}" vào Database SQLite!`, "success");
        setEditingProduct(null);
      } else {
        // Thêm sản phẩm mới thật vào SQLite qua API POST
        const newProd = {
          ...prodData,
          id: "p_" + Date.now(),
          slug: prodData.slug || prodData.duongDan || toVietnameseSlug(prodData.name || ""),
          duongDan: prodData.duongDan || prodData.slug || toVietnameseSlug(prodData.name || ""),
          rating: 5.0,
          reviewCount: 0,
          stock: prodData.stock ?? 50,
        status: prodData.status || "active",
        trangThai: prodData.status || "active",
        };
        const res = await adminFetch(`${BACKEND_URL}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newProd),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || `Mã lỗi HTTP: ${res.status}`);
        }
        await fetchProductsFromDb();
        showToast(`✅ Đã thêm sản phẩm "${newProd.name}" vào Database SQLite thành công!`, "success");
        setEditingProduct(null);
      }
    } catch (err) {
      console.error("[handleSaveProduct] Lỗi ghi Database:", err);
      alert(`❌ LỖI LƯU DATABASE SQLITE:\n\nKhông thể kết nối đến máy chủ Backend (Port 5000).\nDữ liệu CHƯA được lưu vào Database SQLite!\n\nChi tiết lỗi: ${err.message}\n\nHãy đảm bảo bạn đã khởi động file "start_backend.bat" rồi thử lưu lại.`);
      showToast(`❌ Không thể lưu vào Database SQLite! Hãy kiểm tra Backend.`, "error");
    }
  };

  const handleToggleProductStatus = async (p) => {
    const nextStatus = p.status === "active" ? "inactive" : "active";
    const nextLabel = nextStatus === "active" ? "Đang bán" : "Tạm ẩn";
    try {
      const res = await adminFetch(`${BACKEND_URL}/products/${p.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, trangThai: nextStatus }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchProductsFromDb();
      showToast(`Đã chuyển trạng thái "${p.name}" sang: ${nextLabel}!`, "success");
    } catch (err) {
      console.error("[handleToggleProductStatus] Lỗi:", err);
      showToast(`Lỗi cập nhật trạng thái: ${err.message}`, "error");
    }
  };

  const handleDeleteProduct = async (productId) => {
    const p = products.find((x) => x.id === productId);
    if (!confirm(`Bạn có chắc muốn xóa vĩnh viễn sản phẩm "${p?.name || productId}" khỏi Database SQLite?`)) return;
    try {
      const res = await adminFetch(`${BACKEND_URL}/products/${productId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Mã lỗi HTTP: ${res.status}`);
      await fetchProductsFromDb();
      showToast(`✅ Đã xóa sản phẩm khỏi Database: ${p?.name || productId}`, "info");
    } catch (err) {
      console.error("[handleDeleteProduct] Lỗi xóa Database:", err);
      alert(`❌ LỖI XÓA SẢN PHẨM KHỎI DATABASE SQLITE:\n\nKhông thể kết nối đến máy chủ Backend (Port 5000).\nHãy đảm bảo file "start_backend.bat" đang chạy.`);
      showToast(`❌ Không thể xóa khỏi Database SQLite!`, "error");
    }
  };

  // Voucher Handlers
  const handleCreateVoucher = async (newVoucher) => {
    try {
      await adminFetch(`${BACKEND_URL}/vouchers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newVoucher.code,
          discountType: newVoucher.type,
          value: newVoucher.discount,
          minOrder: newVoucher.minSpend,
          maxDiscount: newVoucher.maxDiscount,
          newCustomerOnly: newVoucher.newCustomerOnly,
          desc: newVoucher.desc
        })
      });
      showToast(`Đã lưu voucher ${newVoucher.code} vào SQLite!`, "success");
    } catch {
      showToast(`Đã tạo voucher ${newVoucher.code} (cục bộ)!`, "info");
    }
    setVouchers((prev) => [newVoucher, ...prev.filter(v => v.code !== newVoucher.code)]);
    setIsVoucherModalOpen(false);
  };

  const handleDeleteVoucher = async (code) => {
    if (!confirm(`Bạn có chắc muốn xóa mã voucher "${code}" khỏi SQLite?`)) return;
    try {
      await adminFetch(`${BACKEND_URL}/vouchers/${encodeURIComponent(code)}`, { method: "DELETE" });
      showToast(`Đã xóa mã voucher ${code} khỏi SQLite!`, "info");
    } catch {
      showToast(`Đã xóa mã voucher ${code} (cục bộ)!`, "info");
    }
    setVouchers((prev) => prev.filter((v) => v.code !== code));
  };

  // Review Handlers
  const handleDeleteReview = async (reviewId) => {
    if (!confirm("Bạn có chắc muốn xóa đánh giá này khỏi SQLite?")) return;
    try {
      await adminFetch(`${BACKEND_URL}/products/reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE" });
      showToast("Đã xóa đánh giá vi phạm khỏi SQLite!", "success");
    } catch {
      showToast("Đã xóa đánh giá vi phạm (cục bộ)!", "info");
    }
    setReviews((prev) => {
      if (Array.isArray(prev)) {
        return prev.filter((r) => r.id !== reviewId);
      }
      const updated = { ...prev };
      for (const prodId in updated) {
        updated[prodId] = updated[prodId].filter((r) => r.id !== reviewId);
      }
      return updated;
    });
  };

  // Banner Handlers
  const handleSaveHeroBanner = async () => {
    try {
      await adminFetch(`${BACKEND_URL}/banners/hero`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(heroForm),
      });
      setBanners((prev) => prev.map((b) => (b.id === "hero" ? { ...b, ...heroForm } : b)));
      showToast("Đã lưu chiến dịch Hero Banner thành công!", "success");
    } catch {
      showToast("Lỗi lưu Hero Banner vào Backend", "error");
    }
  };

  const handleSavePromoBanner = async (bannerId, bannerData) => {
    try {
      await adminFetch(`${BACKEND_URL}/banners/${bannerId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bannerData),
      });
      setBanners((prev) => prev.map((b) => (b.id === bannerId ? { ...b, ...bannerData } : b)));
      showToast(`Đã lưu Banner "${bannerId}" thành công!`, "success");
    } catch {
      showToast("Lỗi lưu Banner vào Backend", "error");
    }
  };

  // Article Handlers
  const handleSaveArticle = async (articleData) => {
    if (articleData.id) {
      try {
        await adminFetch(`${BACKEND_URL}/articles/${articleData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(articleData),
        });
        setArticles((prev) => prev.map((a) => (a.id === articleData.id ? { ...a, ...articleData } : a)));
        showToast(`Đã cập nhật bài viết: ${articleData.title}!`, "success");
      } catch {
        showToast("Lỗi cập nhật bài viết", "error");
      }
    } else {
      try {
        const res = await adminFetch(`${BACKEND_URL}/articles`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(articleData),
        });
        const created = await res.json();
        setArticles((prev) => [created, ...prev]);
        showToast(`Đã xuất bản bài viết mới!`, "success");
      } catch {
        showToast("Lỗi thêm bài viết mới", "error");
      }
    }
    setIsArticleModalOpen(false);
    setEditingArticle(null);
  };

  const handleDeleteArticle = async (artId) => {
    if (!confirm("Bạn có chắc muốn xóa bài viết này không?")) return;
    try {
      await adminFetch(`${BACKEND_URL}/articles/${artId}`, { method: "DELETE" });
      setArticles((prev) => prev.filter((a) => a.id !== artId));
      showToast("Đã xóa bài viết thành công!", "info");
    } catch {
      showToast("Lỗi xóa bài viết", "error");
    }
  };

  // Settings Handlers
  const handleSaveSettings = async (newSettings) => {
    try {
      await adminFetch(`${BACKEND_URL}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newSettings),
      });
      setStoreSettings((prev) => ({ ...prev, ...newSettings }));
      showToast("Đã lưu toàn bộ Cấu hình Cửa hàng & Showrooms!", "success");
    } catch {
      showToast("Lỗi lưu cấu hình", "error");
    }
  };

  // KPI Calculations (100% Real SQLite Database)
  // Doanh thu thực tế: Chỉ tính các đơn đã giao hàng thành công (delivered)
  const deliveredOrders = orders.filter((o) => o.statusCode === "delivered" || o.status === "Đã giao hàng" || o.status === "Đã giao" || o.status === "Đã giao hàng thành công");
  const totalRevenue = deliveredOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalOrdersCount = orders.length;
  // Đơn cần xử lý gấp: Chờ xác nhận, Chờ thanh toán QR, Đang xử lý
  const pendingOrdersCount = orders.filter((o) => {
    const st = o.statusCode || o.status;
    return ["pending", "pending_qr", "processing", "Chờ xác nhận", "Chờ thanh toán QR", "Đang xử lý"].includes(st);
  }).length;
  const inStockCount = products.filter((p) => (p.status || p.trangThai || "active") === "active").length;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F5F6F8] text-[#141923]">
      
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg bg-[#141923] text-white text-xs font-semibold animate-in fade-in slide-in-from-top-2">
          <Icon name="check-circle" className="w-4 h-4 text-emerald-400" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* SIDEBAR */}
      <aside className="w-full md:w-64 bg-white border-r border-[#E5E8EC] flex flex-col shrink-0">
        <div className="p-6 border-b border-[#E5E8EC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-black tracking-tighter text-[#141923]">nét<span className="text-[#0275A9]">.</span></span>
            <span className="px-2 py-0.5 bg-[#0275A9] text-white text-[10px] font-extrabold uppercase rounded tracking-wider">
              Admin
            </span>
          </div>
          <a
            href="index.html"
            target="_blank"
            title="Mở trang bán hàng khách xem"
            className="p-1.5 text-[#707783] hover:text-[#0275A9] hover:bg-[#F5F6F8] rounded-lg transition"
          >
            <Icon name="external-link" className="w-4 h-4" />
          </a>
        </div>

        <nav className="p-4 space-y-1.5 flex-1">
          {[
            { id: "overview", label: "Tổng quan", icon: "layout-dashboard" },
            { id: "orders", label: "Quản lý đơn hàng", icon: "shopping-bag", badge: pendingOrdersCount > 0 ? pendingOrdersCount : null },
            { id: "products", label: "Kho sản phẩm", icon: "package" },
            { id: "banners", label: "Chiến dịch & Banner", icon: "image" },
            { id: "articles", label: "Bài viết & Tin tức", icon: "newspaper" },
            { id: "vouchers", label: "Mã ưu đãi", icon: "ticket" },
            { id: "reviews", label: "Đánh giá khách hàng", icon: "star", badge: (Array.isArray(reviews) ? reviews.filter(r => !r.reply).length : 0) || null },
            { id: "comments", label: "Hỏi đáp & Bình luận", icon: "message-square", badge: comments.filter(c => !c.reply).length || null },
            { id: "payments", label: "Thanh toán & QR", icon: "qr-code" },
            { id: "settings", label: "Cấu hình cửa hàng", icon: "settings" },
          ].map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isActive
                    ? "bg-[#EAF4FA] text-[#0275A9]"
                    : "text-[#707783] hover:bg-[#F5F6F8] hover:text-[#141923]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon name={item.icon} className="w-4 h-4" />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold animate-pulse">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-[#E5E8EC] bg-[#F8FAFC]">
          <div className="text-xs font-bold text-[#141923] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Chế độ Quản trị Khách hàng</span>
          </div>
          <p className="text-[10px] text-[#707783] mt-1">
            Đồng bộ 2 chiều tức thì với giao diện Storefront
          </p>
          <button
            onClick={onLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-bold text-[#141923] hover:bg-white hover:text-rose-600 transition cursor-pointer"
          >
            <Icon name="log-out" className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        
        {/* TOPBAR */}
        <header className="h-16 bg-white border-b border-[#E5E8EC] px-6 flex items-center justify-between sticky top-0 z-30">
          <div>
            <h1 className="text-base font-extrabold text-[#141923] capitalize">
              {activeTab === "overview" && "Bảng điều khiển Tổng quan"}
              {activeTab === "orders" && "Quản lý Đơn đặt hàng"}
              {activeTab === "products" && "Quản lý Kho sản phẩm"}
              {activeTab === "banners" && "Chiến dịch Quảng cáo & Banner Trang chủ"}
              {activeTab === "articles" && "Quản lý Bài viết & Tin tức Công nghệ"}
              {activeTab === "vouchers" && "Mã khuyến mãi & Voucher"}
              {activeTab === "reviews" && "Kiểm duyệt Nhận xét"}
              {activeTab === "comments" && "Hỏi đáp & Bình luận Sản phẩm"}
              {activeTab === "payments" && "Thanh toán & Mã QR Napas 247"}
              {activeTab === "settings" && "Cấu hình Cửa hàng & Showrooms"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {backendStatus === "online" && (
              <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Đã kết nối Database SQLite (Port 5000)</span>
              </div>
            )}
            {backendStatus === "offline" && (
              <div className="flex items-center gap-2 px-3 py-1 bg-rose-50 border border-rose-300 text-rose-700 rounded-full text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                <span>🔴 Mất kết nối Backend (Chưa chạy start_backend.bat)</span>
              </div>
            )}
            {backendStatus === "checking" && (
              <div className="flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-700 rounded-full text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                <span>Đang kiểm tra kết nối...</span>
              </div>
            )}
            <div className="text-xs font-medium text-[#707783] hidden sm:block">
              Hệ thống: <span className="font-bold text-[#141923]">nét. Store Manager</span>
            </div>
          </div>
        </header>

        {/* TAB PANELS */}
        <div className="p-6 flex-1">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs">
                  <div className="flex items-center justify-between text-[#707783] mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Doanh thu thực tế</span>
                    <Icon name="trending-up" className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-black text-[#0275A9] tracking-tight">{formatVND(totalRevenue)}</div>
                  <div className="text-[11px] text-[#707783] mt-1">Đã loại trừ đơn hàng hủy</div>
                </div>

                <div className="p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs">
                  <div className="flex items-center justify-between text-[#707783] mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Tổng số đơn hàng</span>
                    <Icon name="shopping-bag" className="w-4 h-4 text-[#0275A9]" />
                  </div>
                  <div className="text-2xl font-black text-[#141923] tracking-tight">{totalOrdersCount} đơn</div>
                  <div className="text-[11px] text-[#707783] mt-1">Tất cả giao dịch trên hệ thống</div>
                </div>

                <div className="p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs">
                  <div className="flex items-center justify-between text-[#707783] mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Đơn cần xử lý gấp</span>
                    <Icon name="clock" className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-2xl font-black text-amber-600 tracking-tight">{pendingOrdersCount} đơn</div>
                  <div className="text-[11px] text-[#707783] mt-1">Chờ QR & Đang xử lý</div>
                </div>

                <div className="p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs">
                  <div className="flex items-center justify-between text-[#707783] mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Sản phẩm trên kệ</span>
                    <Icon name="package" className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="text-2xl font-black text-[#141923] tracking-tight">{inStockCount} sản phẩm</div>
                  <div className="text-[11px] text-[#707783] mt-1">Đang kích hoạt bán</div>
                </div>
              </div>

              {/* Recent Orders Overview */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-extrabold text-sm text-[#141923]">Đơn hàng mới nhất cần duyệt</h3>
                    <p className="text-xs text-[#707783] mt-0.5">Xử lý ngay để chuyển hàng cho khách</p>
                  </div>
                  <button
                    onClick={() => setActiveTab("orders")}
                    className="text-xs font-bold text-[#0275A9] hover:underline cursor-pointer"
                  >
                    Xem tất cả đơn →
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="p-8 text-center text-[#707783] text-xs">Chưa có đơn hàng nào được ghi nhận.</div>
                ) : (
                  <div className="divide-y divide-[#E5E8EC]">
                    {orders.slice(0, 5).map((o) => (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <div className="font-bold text-[#141923]">#{o.id} — {o.customerName}</div>
                          <div className="text-[#707783] text-[11px] mt-0.5">{o.recipientPhone} · {formatDate(o.createdAt)}</div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="font-black text-[#0275A9]">{formatVND(o.total || 0)}</span>
                          <OrderStatusBadge status={o.status} statusCode={o.statusCode} />
                          <button
                            onClick={() => setSelectedOrder(o)}
                            className="px-3 py-1.5 bg-[#F5F6F8] hover:bg-[#E5E8EC] rounded-lg font-bold text-[#141923] transition cursor-pointer"
                          >
                            Chi tiết
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="bg-white p-4 rounded-2xl border border-[#E5E8EC] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0">
                  {[
                    { id: "all", label: "Tất cả" },
                    { id: "pending", label: "Chờ xác nhận" },
                    { id: "pending_qr", label: "Chờ QR" },
                    { id: "processing", label: "Đang xử lý" },
                    { id: "shipping", label: "Đang giao" },
                    { id: "delivered", label: "Đã giao" },
                    { id: "cancelled", label: "Đã hủy" },
                  ].map((st) => (
                    <button
                      key={st.id}
                      onClick={() => setOrderFilter(st.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                        orderFilter === st.id
                          ? "bg-[#0275A9] text-white"
                          : "bg-[#F5F6F8] text-[#707783] hover:text-[#141923]"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Tìm mã đơn, tên, SĐT..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  />
                </div>
              </div>

              {/* Orders Table */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E5E8EC] text-[#707783] font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-4">Mã đơn</th>
                      <th className="p-4">Khách hàng</th>
                      <th className="p-4">Ngày đặt</th>
                      <th className="p-4">Thanh toán</th>
                      <th className="p-4">Tổng tiền</th>
                      <th className="p-4">Trạng thái</th>
                      <th className="p-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EC]">
                    {orders
                      .filter((o) => (orderFilter === "all" ? true : (o.statusCode === orderFilter || o.status === orderFilter)))
                      .filter((o) => {
                        if (!orderSearch) return true;
                        const s = orderSearch.toLowerCase();
                        return (
                          (o.id || "").toLowerCase().includes(s) ||
                          (o.customerName || "").toLowerCase().includes(s) ||
                          (o.phone || "").includes(s) ||
                          (o.recipientPhone || "").includes(s)
                        );
                      })
                      .map((o) => (
                        <tr key={o.id} className="hover:bg-[#F8FAFC] transition">
                          <td className="p-4 font-bold text-[#141923]">{formatOrderId(o.id)}</td>
                          <td className="p-4">
                            <div className="font-bold text-[#141923]">{o.customerName}</div>
                            <div className="text-[#707783] text-[11px]">{o.recipientPhone}</div>
                          </td>
                          <td className="p-4 text-[#707783]">{formatDate(o.createdAt)}</td>
                          <td className="p-4 uppercase text-[11px] font-bold text-[#707783]">
                            {o.paymentMethod === "vietqr" ? "VietQR ⚡" : "COD 💵"}
                          </td>
                          <td className="p-4 font-black text-[#0275A9]">{formatVND(o.total || 0)}</td>
                          <td className="p-4">
                            <OrderStatusBadge status={o.status} statusCode={o.statusCode} />
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => setSelectedOrder(o)}
                              className="px-3 py-1.5 bg-[#EAF4FA] text-[#0275A9] hover:bg-[#0275A9] hover:text-white rounded-lg font-bold text-xs transition cursor-pointer"
                            >
                              Xem & Xử lý
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "products" && (
            <div className="space-y-4">
              {/* Product Controls */}
              <div className="bg-white p-4 rounded-2xl border border-[#E5E8EC] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-center gap-3">
                  <select
                    value={productCatFilter}
                    onChange={(e) => setProductCatFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white font-medium"
                  >
                    <option value="all">Tất cả danh mục</option>
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label || c.name}</option>
                    ))}
                  </select>

                  <div className="relative w-64">
                    <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Tìm tên, thương hiệu..."
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                    />
                  </div>
                </div>

                <button
                  onClick={() => setEditingProduct({})}
                  className="px-4 py-2 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Icon name="plus" className="w-4 h-4" />
                  <span>Thêm sản phẩm mới</span>
                </button>
              </div>

              {/* Product Table */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E5E8EC] text-[#707783] font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-4">Sản phẩm</th>
                      <th className="p-4">Hãng</th>
                      <th className="p-4">Danh mục</th>
                      <th className="p-4">Giá bán</th>
                      <th className="p-4">Tồn kho</th>
                      <th className="p-4">Trạng thái</th>
                      <th className="p-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EC]">
                    {products
                      .filter((p) => (productCatFilter === "all" ? true : p.category === productCatFilter))
                      .filter((p) => {
                        if (!productSearch) return true;
                        const s = productSearch.toLowerCase();
                        return (
                          (p.name || "").toLowerCase().includes(s) ||
                          (p.brand || "").toLowerCase().includes(s)
                        );
                      })
                      .map((p) => (
                        <tr key={p.id} className="hover:bg-[#F8FAFC] transition">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={p.img}
                                alt={p.name}
                                className="w-10 h-10 object-contain rounded-lg border border-[#E5E8EC] bg-white p-1"
                                onError={(e) => { e.target.onerror = null; e.target.src = "src/assets/img/phone-iphone-16-pro.png"; }}
                              />
                              <div>
                                <div className="font-bold text-[#141923]">{p.name}</div>
                                {p.badge && (
                                  <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded font-extrabold uppercase">
                                    {p.badge}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-4 uppercase text-[#707783] font-bold">{p.brand}</td>
                          <td className="p-4 text-[#707783] capitalize">{p.category}</td>
                          <td className="p-4">
                            <div className="font-black text-[#0275A9]">{formatVND(p.price)}</div>
                            {Boolean(p.hasDiscount || (p.originalPrice && p.originalPrice > p.price)) && (
                              <div className="text-[11px] text-[#707783] line-through">{formatVND(p.originalPrice)}</div>
                            )}
                          </td>
                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              (p.stock || 0) > 10
                                ? "bg-emerald-100 text-emerald-800"
                                : (p.stock || 0) > 0
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}>
                              {(p.stock || 0) > 0 ? `Còn ${p.stock} máy` : "Hết hàng"}
                            </span>
                          </td>
                          <td className="p-4">
                            <button
                              type="button"
                              onClick={() => handleToggleProductStatus(p)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition flex items-center gap-1 cursor-pointer hover:shadow-2xs ${
                                p.status === "active"
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                                  : "bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-300"
                              }`}
                              title={p.status === "active" ? "Bấm vào đây để Tạm ẩn sản phẩm khỏi web" : "Bấm vào đây để Mở bán lại sản phẩm lên web"}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${p.status === "active" ? "bg-emerald-500" : "bg-gray-400"}`}></span>
                              <span>{p.status === "active" ? "Đang bán" : "Tạm ẩn"}</span>
                            </button>
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => setEditingProduct(p)}
                                className="p-1.5 text-[#0275A9] hover:bg-[#EAF4FA] rounded-lg transition cursor-pointer"
                                title="Chỉnh sửa sản phẩm"
                              >
                                <Icon name="edit" className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(p.id)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                title="Xóa sản phẩm"
                              >
                                <Icon name="trash" className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "vouchers" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-[#141923]">Danh sách mã khuyến mãi</h3>
                  <p className="text-xs text-[#707783]">Mã giảm giá áp dụng tự động cho khách hàng khi mua sắm</p>
                </div>
                <button
                  onClick={() => setIsVoucherModalOpen(true)}
                  className="px-4 py-2 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Icon name="plus" className="w-4 h-4" />
                  <span>Tạo mã ưu đãi mới</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {vouchers.map((v) => (
                  <div key={v.code} className="p-4 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs relative">
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2.5 py-1 bg-[#EAF4FA] text-[#0275A9] font-black text-xs rounded-lg uppercase tracking-wider">
                        {v.code}
                      </span>
                      <button
                        onClick={() => handleDeleteVoucher(v.code)}
                        className="text-[#707783] hover:text-rose-600 p-1 rounded transition cursor-pointer"
                        title="Xóa voucher"
                      >
                        <Icon name="trash" className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="font-bold text-sm text-[#141923] mb-1">
                      {v.type === "percent" ? `Giảm ${v.discount}%` : `Giảm ${formatVND(v.discount)}`}
                    </div>
                    <p className="text-xs text-[#707783] mb-2">{v.desc}</p>
                    <div className="text-[11px] text-[#707783] pt-2 border-t border-[#F1F3F5] flex justify-between">
                      <span>Đơn tối thiểu:</span>
                      <span className="font-bold text-[#141923]">{formatVND(v.minSpend || 0)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "reviews" && (() => {
            const reviewList = Array.isArray(reviews) ? reviews : Object.values(reviews).flat();
            return (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-sm text-[#141923]">Kiểm duyệt Nhận xét Khách hàng</h3>
                  <p className="text-xs text-[#707783]">Xem và kiểm duyệt đánh giá gửi từ trang web bán hàng</p>
                </div>
                <span className="text-xs font-bold text-[#0275A9] bg-[#EAF4FA] px-3 py-1 rounded-full self-start sm:self-auto">
                  {reviewList.length} đánh giá ({reviewList.filter(r => !r.reply).length} chưa phản hồi)
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-hidden shadow-2xs divide-y divide-[#E5E8EC]">
                {reviewList.length === 0 ? (
                  <div className="p-8 text-center text-[#707783] text-xs">Chưa có đánh giá nào từ khách hàng.</div>
                ) : (
                  reviewList.map((rev) => (
                    <div key={rev.id} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F3F5] pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-xs text-[#141923]">{rev.author}</span>
                          {rev.phone && (
                            <span className="text-[11px] text-[#707783] bg-[#F5F6F8] px-2 py-0.5 rounded font-mono">
                              SĐT: {rev.phone}
                            </span>
                          )}
                          {rev.verified && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              Đã mua hàng
                            </span>
                          )}
                          <span className="text-[11px] text-amber-500 font-bold">⭐ {rev.rating}/5</span>
                          <span className="text-[10px] text-[#707783]">• {rev.date}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {rev.productImg && (
                            <img
                              src={rev.productImg}
                              alt={rev.productName || rev.productId}
                              className="w-7 h-7 object-contain rounded border border-[#E5E8EC] bg-white p-0.5"
                              onError={(e) => { e.target.style.display = "none"; }}
                            />
                          )}
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full truncate max-w-xs ${
                              rev.productName
                                ? "text-[#0275A9] bg-[#EAF4FA]"
                                : "text-rose-700 bg-rose-50"
                            }`}
                            title={rev.productName || rev.productId}
                          >
                            SP: {rev.productName || `Đã xóa (${rev.productId})`}
                          </span>
                          <button
                            onClick={() => handleDeleteReview(rev.id)}
                            className="px-3 py-1 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg text-xs font-bold transition cursor-pointer"
                          >
                            Xóa vi phạm
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#141923] leading-relaxed pl-2 border-l-2 border-amber-400">
                        {rev.content}
                      </p>

                      {replyingReviewId === rev.id ? (
                        <div className="p-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl space-y-2">
                          <label className="block text-xs font-bold text-[#0275A9]">
                            Nhập phản hồi của nét. Store Manager cho đánh giá này:
                          </label>
                          <textarea
                            rows="3"
                            value={reviewReplyContent}
                            onChange={(e) => setReviewReplyContent(e.target.value)}
                            placeholder="Dạ nét. cảm ơn anh/chị đã tin tưởng mua sắm..."
                            className="w-full p-2.5 text-xs border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingReviewId(null);
                                setReviewReplyContent("");
                              }}
                              className="px-3 py-1.5 text-xs text-[#707783] hover:bg-[#E5E8EC] rounded-lg font-bold transition cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReplyReview(rev.id)}
                              className="px-4 py-1.5 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-lg transition cursor-pointer"
                            >
                              Gửi phản hồi
                            </button>
                          </div>
                        </div>
                      ) : rev.reply ? (
                        <div className="p-3 bg-[#EAF4FA]/60 border border-[#0275A9]/20 rounded-xl space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-[#0275A9] font-bold text-[11px]">
                            <span className="flex items-center gap-1.5">
                              <Icon name="check-circle" className="w-3.5 h-3.5 text-emerald-600" />
                              <span>nét. Quản trị viên phản hồi:</span>
                            </span>
                            <button
                              onClick={() => {
                                setReplyingReviewId(rev.id);
                                setReviewReplyContent(rev.reply);
                              }}
                              className="text-[10px] text-[#0275A9] hover:underline cursor-pointer"
                            >
                              Sửa phản hồi
                            </button>
                          </div>
                          <p className="text-[#141923] text-xs leading-relaxed">{rev.reply}</p>
                        </div>
                      ) : (
                        <div>
                          <button
                            onClick={() => {
                              setReplyingReviewId(rev.id);
                              setReviewReplyContent("");
                            }}
                            className="px-3 py-1.5 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Icon name="message-square" className="w-3.5 h-3.5" />
                            <span>Phản hồi khách</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            );
          })()}

          {/* TAB: HỎI ĐÁP & BÌNH LUẬN KHÁCH HÀNG */}
          {activeTab === "comments" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-sm text-[#141923]">Hỏi đáp & Bình luận Sản phẩm</h3>
                  <p className="text-xs text-[#707783]">Trả lời thắc mắc của khách hàng, phản hồi sẽ xuất hiện trực tiếp trên trang chi tiết sản phẩm</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#0275A9] bg-[#EAF4FA] px-3 py-1 rounded-full">
                    {comments.length} câu hỏi ({comments.filter(c => !c.reply).length} chưa trả lời)
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-hidden shadow-2xs divide-y divide-[#E5E8EC]">
                {comments.length === 0 ? (
                  <div className="p-8 text-center text-[#707783] text-xs">Chưa có câu hỏi hoặc bình luận nào từ khách hàng.</div>
                ) : (
                  comments.map((cm) => (
                    <div key={cm.id} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F3F5] pb-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-xs text-[#141923]">{cm.author}</span>
                          {cm.phone && (
                            <span className="text-[11px] text-[#707783] bg-[#F5F6F8] px-2 py-0.5 rounded font-mono">
                              SĐT: {cm.phone}
                            </span>
                          )}
                          <span className="text-[10px] text-[#707783]">• {cm.createdAt}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-[#0275A9] bg-[#EAF4FA] px-2.5 py-0.5 rounded-full truncate max-w-xs">
                            SP: {cm.productName || cm.productId}
                          </span>
                          <button
                            onClick={() => handleDeleteComment(cm.id)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-bold transition cursor-pointer"
                            title="Xóa câu hỏi này"
                          >
                            <Icon name="trash-2" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Question Content */}
                      <p className="text-xs text-[#141923] font-medium leading-relaxed pl-2 border-l-2 border-[#0275A9]">
                        "{cm.content}"
                      </p>

                      {/* Store Reply or Reply Form */}
                      {replyingCommentId === cm.id ? (
                        <div className="p-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl space-y-2">
                          <label className="block text-xs font-bold text-[#0275A9]">
                            Nhập câu trả lời của nét. Store Manager:
                          </label>
                          <textarea
                            rows="3"
                            value={replyContent}
                            onChange={(e) => setReplyContent(e.target.value)}
                            placeholder="Dạ nét. chào anh/chị, hiện tại sản phẩm này..."
                            className="w-full p-2.5 text-xs border border-[#CBD5E1] rounded-lg focus:border-[#0275A9] focus:outline-none bg-white"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingCommentId(null);
                                setReplyContent("");
                              }}
                              className="px-3 py-1.5 text-xs text-[#707783] hover:bg-[#E5E8EC] rounded-lg font-bold transition cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReplyComment(cm.id)}
                              className="px-4 py-1.5 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-lg transition cursor-pointer"
                            >
                              Gửi phản hồi
                            </button>
                          </div>
                        </div>
                      ) : cm.reply ? (
                        <div className="p-3 bg-[#EAF4FA]/60 border border-[#0275A9]/20 rounded-xl space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-[#0275A9] font-bold text-[11px]">
                            <span className="flex items-center gap-1.5">
                              <Icon name="check-circle" className="w-3.5 h-3.5 text-emerald-600" />
                              <span>nét. Quản trị viên phản hồi:</span>
                            </span>
                            <button
                              onClick={() => {
                                setReplyingCommentId(cm.id);
                                setReplyContent(cm.reply);
                              }}
                              className="text-[10px] text-[#0275A9] hover:underline cursor-pointer"
                            >
                              Sửa câu trả lời
                            </button>
                          </div>
                          <p className="text-[#141923] text-xs leading-relaxed">{cm.reply}</p>
                        </div>
                      ) : (
                        <div>
                          <button
                            onClick={() => {
                              setReplyingCommentId(cm.id);
                              setReplyContent("");
                            }}
                            className="px-3 py-1.5 bg-[#0275A9] hover:bg-[#02628e] text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Icon name="message-square" className="w-3.5 h-3.5" />
                            <span>Trả lời khách hàng</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: BANNERS & CHIẾN DỊCH QUẢNG CÁO */}
          {activeTab === "banners" && (
            <div className="space-y-8">
              <div>
                <h3 className="font-extrabold text-sm text-[#141923]">Chiến dịch & Banner Trang chủ</h3>
                <p className="text-xs text-[#707783]">Chỉnh sửa nội dung Hero Banner chính và các banner khuyến mãi chiến dịch</p>
              </div>

              {/* 1. HERO BANNER CHÍNH */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-6">
                <div className="flex items-center justify-between border-b border-[#F1F3F5] pb-4">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#141923]">1. Hero Banner Chính (Đầu trang chủ)</h4>
                    <p className="text-xs text-[#707783]">Banner nổi bật nhất khi khách hàng vừa bước vào website</p>
                  </div>
                  <button
                    onClick={handleSaveHeroBanner}
                    className="px-5 py-2.5 rounded-xl bg-[#0275A9] hover:bg-[#02628e] text-xs font-bold text-white transition shadow-sm cursor-pointer flex items-center gap-2"
                  >
                    <Icon name="check" className="w-4 h-4" />
                    <span>Lưu Hero Banner</span>
                  </button>
                </div>

                {/* Live Preview Box */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-[#707783] uppercase tracking-wider">Xem trước trực quan (Live Preview)</span>
                  <div className="w-full min-h-[260px] p-8 relative bg-[#F0F2F4] rounded-2xl overflow-hidden flex flex-col justify-between border border-[#CBD5E1]">
                    <div className="z-10 max-w-[360px] space-y-2 text-left">
                      <span className="text-[#0275A9] text-[10px] font-bold uppercase tracking-wider">
                        {heroForm.tag || "01 / CHIẾN DỊCH CHÍNH"}
                      </span>
                      <h2 className="text-[#141923] text-3xl font-extrabold leading-tight tracking-tight whitespace-pre-line">
                        {heroForm.title || "Đỉnh cao.\\nTrong tầm tay."}
                      </h2>
                      <p className="text-[#707783] text-xs leading-relaxed line-clamp-3">
                        {heroForm.description || "Mô tả chiến dịch"}
                      </p>
                      <div className="pt-2 flex items-center gap-4">
                        <span className="px-4 py-2 bg-[#0275A9] text-white text-xs font-bold rounded-full shadow-sm">
                          {heroForm.buttonText || "Khám phá ngay"} →
                        </span>
                        {heroForm.priceText && (
                          <div>
                            <span className="text-[10px] text-[#707783] block">Giá chỉ từ</span>
                            <span className="text-sm font-bold text-[#141923]">{heroForm.priceText}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {heroForm.img && (
                      <img
                        src={heroForm.img}
                        alt="Hero Preview"
                        className="absolute right-4 bottom-2 max-h-[220px] max-w-[50%] object-contain drop-shadow-lg pointer-events-none"
                      />
                    )}
                  </div>
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Tag chiến dịch nhỏ</label>
                    <input
                      type="text"
                      value={heroForm.tag || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, tag: e.target.value })}
                      placeholder="01 / CHIẾN DỊCH CHÍNH"
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Giá hiển thị ưu đãi</label>
                    <input
                      type="text"
                      value={heroForm.priceText || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, priceText: e.target.value })}
                      placeholder="28.490.000₫"
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="font-bold text-[#141923] block mb-1">Tiêu đề chính (Headline)</label>
                    <textarea
                      rows={2}
                      value={heroForm.title || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })}
                      placeholder="Đỉnh cao.&#10;Trong tầm tay."
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="font-bold text-[#141923] block mb-1">Mô tả chiến dịch</label>
                    <textarea
                      rows={2}
                      value={heroForm.description || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, description: e.target.value })}
                      placeholder="Mô tả tóm tắt điểm nổi bật..."
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Chữ trên nút bấm</label>
                    <input
                      type="text"
                      value={heroForm.buttonText || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, buttonText: e.target.value })}
                      placeholder="Khám phá ngay"
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Đường dẫn khi bấm nút</label>
                    <input
                      type="text"
                      value={heroForm.buttonLink || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, buttonLink: e.target.value })}
                      placeholder="#/product/p1"
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="font-bold text-[#141923] block mb-1">Đường dẫn ảnh Banner</label>
                    <input
                      type="text"
                      value={heroForm.img || ""}
                      onChange={(e) => setHeroForm({ ...heroForm, img: e.target.value })}
                      placeholder="src/assets/img/hero-iphone-16-pro.png"
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 2. CÁC BANNER KHUYẾN MÃI CHIẾN DỊCH PHỤ */}
              <div className="space-y-4">
                <h4 className="font-extrabold text-sm text-[#141923]">2. Banner Khuyến mãi phụ (Thu cũ đổi mới & Combo)</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {banners.filter((b) => b.id !== "hero").map((bn) => (
                    <div key={bn.id} className="p-5 bg-white rounded-2xl border border-[#E5E8EC] shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 bg-[#EAF4FA] text-[#0275A9] font-bold text-[10px] rounded uppercase">
                          {bn.id === "promo_tradein" ? "Thu cũ đổi mới" : "Combo phụ kiện"}
                        </span>
                        <button
                          onClick={() => handleSavePromoBanner(bn.id, bn)}
                          className="px-3 py-1 bg-[#0275A9] text-white rounded-lg text-xs font-bold hover:bg-[#02628e] transition cursor-pointer"
                        >
                          Lưu Banner
                        </button>
                      </div>
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="font-bold text-[#141923] block mb-1">Tag nhỏ</label>
                          <input
                            type="text"
                            value={bn.tag || ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBanners((prev) => prev.map((item) => (item.id === bn.id ? { ...item, tag: v } : item)));
                            }}
                            className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-[#141923] block mb-1">Tiêu đề</label>
                          <textarea
                            rows={2}
                            value={bn.title || ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBanners((prev) => prev.map((item) => (item.id === bn.id ? { ...item, title: v } : item)));
                            }}
                            className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-[#141923] block mb-1">Mô tả tóm tắt</label>
                          <textarea
                            rows={2}
                            value={bn.description || ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBanners((prev) => prev.map((item) => (item.id === bn.id ? { ...item, description: v } : item)));
                            }}
                            className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-[#141923] block mb-1">Đường dẫn ảnh</label>
                          <input
                            type="text"
                            value={bn.img || ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBanners((prev) => prev.map((item) => (item.id === bn.id ? { ...item, img: v } : item)));
                            }}
                            className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: BÀI VIẾT & TIN TỨC CÔNG NGHỆ */}
          {activeTab === "articles" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-[#141923]">Quản lý Bài viết & Tin tức Công nghệ</h3>
                  <p className="text-xs text-[#707783]">Soạn thảo và xuất bản các bài viết tư vấn, thủ thuật, đánh giá công nghệ</p>
                </div>
                <button
                  onClick={() => {
                    setEditingArticle({
                      title: "",
                      category: "TƯ VẤN MUA",
                      time: "5 phút đọc",
                      author: "BTV nét.",
                      date: new Date().toLocaleDateString("vi-VN"),
                      img: "src/assets/img/article-1.png",
                      excerpt: "",
                      content: "",
                    });
                    setIsArticleModalOpen(true);
                  }}
                  className="px-4 py-2 bg-[#0275A9] text-white rounded-xl text-xs font-bold hover:bg-[#02628e] transition flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Icon name="plus" className="w-4 h-4" />
                  <span>Viết bài mới</span>
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E8EC] overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E5E8EC] text-[#707783] font-bold">
                    <tr>
                      <th className="p-4">Ảnh</th>
                      <th className="p-4">Tiêu đề & Tóm tắt</th>
                      <th className="p-4">Chuyên mục</th>
                      <th className="p-4">Tác giả & Ngày</th>
                      <th className="p-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8EC]">
                    {articles.map((art) => (
                      <tr key={art.id} className="hover:bg-[#F8FAFC]">
                        <td className="p-4 w-24">
                          <img src={art.img} alt={art.title} className="w-16 h-12 object-cover rounded-lg border border-[#E5E8EC]" />
                        </td>
                        <td className="p-4 max-w-md">
                          <div className="font-bold text-[#141923] text-xs line-clamp-1">{art.title}</div>
                          <div className="text-[11px] text-[#707783] line-clamp-2 mt-0.5">{art.excerpt}</div>
                        </td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 bg-[#EAF4FA] text-[#0275A9] font-bold text-[10px] rounded uppercase">
                            {art.category}
                          </span>
                        </td>
                        <td className="p-4 text-[11px] text-[#707783]">
                          <div>{art.author}</div>
                          <div>{art.date} ({art.time})</div>
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => {
                              setEditingArticle({ ...art });
                              setIsArticleModalOpen(true);
                            }}
                            className="p-1.5 text-[#0275A9] hover:bg-[#EAF4FA] rounded-lg transition cursor-pointer"
                            title="Chỉnh sửa bài viết"
                          >
                            <Icon name="edit" className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteArticle(art.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Xóa bài viết"
                          >
                            <Icon name="trash" className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: CẤU HÌNH CỬA HÀNG & SHOWROOMS */}
          {activeTab === "payments" && (
            <PaymentsPanel orders={orders} onOrdersChanged={fetchOrdersFromDb} />
          )}

          {activeTab === "settings" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-[#141923]">Cấu hình Hệ thống Website & Cửa hàng</h3>
                  <p className="text-xs text-[#707783]">Quản lý hotline hỗ trợ, thông báo topbar, 4 cam kết dịch vụ và hệ thống showrooms</p>
                </div>
                <button
                  onClick={() => handleSaveSettings(storeSettings)}
                  className="px-5 py-2.5 rounded-xl bg-[#0275A9] hover:bg-[#02628e] text-xs font-bold text-white transition shadow-sm cursor-pointer flex items-center gap-2"
                >
                  <Icon name="check" className="w-4 h-4" />
                  <span>Lưu Toàn Bộ Cấu Hình</span>
                </button>
              </div>

              {/* Thông tin chung */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-4">
                <h4 className="font-extrabold text-sm text-[#141923]">1. Hotline & Thông điệp Topbar</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Tên website / Thương hiệu</label>
                    <input
                      type="text"
                      value={storeSettings.site_name || "nét. — CÔNG NGHỆ ĐÚNG GU"}
                      onChange={(e) => setStoreSettings({ ...storeSettings, site_name: e.target.value })}
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Hotline tư vấn</label>
                    <input
                      type="text"
                      value={storeSettings.hotline || "1900 6868"}
                      onChange={(e) => setStoreSettings({ ...storeSettings, hotline: e.target.value })}
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#141923] block mb-1">Thông điệp Topbar</label>
                    <input
                      type="text"
                      value={storeSettings.announcement || "Công nghệ bạn thích. Trải nghiệm bạn tin."}
                      onChange={(e) => setStoreSettings({ ...storeSettings, announcement: e.target.value })}
                      className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Hệ thống Showrooms */}
              <div className="bg-white rounded-2xl border border-[#E5E8EC] p-6 shadow-2xs space-y-4">
                <h4 className="font-extrabold text-sm text-[#141923]">2. Hệ thống Cửa hàng / Showrooms (4 Chi nhánh)</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(storeSettings.showrooms || []).map((sh, sIdx) => (
                    <div key={sIdx} className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E5E8EC] space-y-2 text-xs">
                      <div className="font-bold text-[#0275A9]">Chi nhánh #{sIdx + 1}</div>
                      <div>
                        <label className="text-[11px] text-[#707783] block">Tên Showroom</label>
                        <input
                          type="text"
                          value={sh.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            const updated = [...(storeSettings.showrooms || [])];
                            updated[sIdx] = { ...updated[sIdx], name: val };
                            setStoreSettings({ ...storeSettings, showrooms: updated });
                          }}
                          className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#707783] block">Địa chỉ</label>
                        <input
                          type="text"
                          value={sh.address}
                          onChange={(e) => {
                            const val = e.target.value;
                            const updated = [...(storeSettings.showrooms || [])];
                            updated[sIdx] = { ...updated[sIdx], address: val };
                            setStoreSettings({ ...storeSettings, showrooms: updated });
                          }}
                          className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#707783] block">Số điện thoại</label>
                        <input
                          type="text"
                          value={sh.phone}
                          onChange={(e) => {
                            const val = e.target.value;
                            const updated = [...(storeSettings.showrooms || [])];
                            updated[sIdx] = { ...updated[sIdx], phone: val };
                            setStoreSettings({ ...storeSettings, showrooms: updated });
                          }}
                          className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* MODAL: ORDER DETAIL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-[#E5E8EC] flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base text-[#141923]">Chi tiết đơn hàng #{selectedOrder.id}</h3>
                <p className="text-xs text-[#707783] mt-0.5">Ngày đặt: {formatDate(selectedOrder.createdAt)}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-[#707783] hover:text-[#141923] rounded-lg transition"
              >
                <Icon name="x" className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Customer info */}
              <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E5E8EC] space-y-2">
                <div className="font-bold text-[#141923]">Thông tin giao hàng:</div>
                <div className="grid grid-cols-2 gap-2 text-[#707783]">
                  <div>Người nhận: <span className="font-bold text-[#141923]">{selectedOrder.customerName}</span></div>
                  <div>
                    SĐT: <span className="font-bold text-[#141923]">{selectedOrder.recipientPhone}</span>
                    {selectedOrder.recipientPhone !== selectedOrder.phone && <span> (tài khoản đặt: {selectedOrder.phone})</span>}
                  </div>
                  <div className="col-span-2">Địa chỉ: <span className="font-bold text-[#141923]">{selectedOrder.address}</span></div>
                  {selectedOrder.note && (
                    <div className="col-span-2">Ghi chú: <span className="italic text-[#141923]">{selectedOrder.note}</span></div>
                  )}
                </div>
              </div>

              {/* Status Update */}
              <div className="p-4 bg-[#EAF4FA] rounded-xl border border-[#0275A9]/30 flex items-center justify-between">
                <div>
                  <div className="font-bold text-[#0275A9]">Trạng thái đơn hàng:</div>
                  <div className="mt-1"><OrderStatusBadge status={selectedOrder.status} /></div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#707783]">Đổi thành:</span>
                  <select
                    value={selectedOrder.statusCode || selectedOrder.status}
                    onChange={(e) => handleStatusChange(selectedOrder.id, e.target.value)}
                    className="px-3 py-1.5 text-xs font-bold border border-[#0275A9] rounded-xl bg-white text-[#0275A9] focus:outline-none cursor-pointer"
                  >
                    <option value="pending">Chờ xác nhận</option>
                    <option value="pending_qr">Chờ thanh toán QR</option>
                    <option value="processing">Đang xử lý</option>
                    <option value="shipping">Đang giao hàng</option>
                    <option value="delivered">Đã giao hàng (Tính vào doanh thu)</option>
                    <option value="cancelled">Đã hủy đơn</option>
                  </select>
                </div>
              </div>

              {/* Items */}
              <div>
                <div className="font-bold text-[#141923] mb-2">Sản phẩm đặt mua ({selectedOrder.items?.length || 0}):</div>
                <div className="divide-y divide-[#E5E8EC] border border-[#E5E8EC] rounded-xl overflow-hidden">
                  {(selectedOrder.items || []).map((it, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-3">
                        <img src={it.img} alt="" className="w-10 h-10 object-contain rounded p-1 border" onError={(e) => { e.target.onerror = null; e.target.src = "src/assets/img/phone-iphone-16-pro.png"; }} />
                        <div>
                          <div className="font-bold text-[#141923]">{it.name}</div>
                          <div className="text-[11px] font-bold text-[#0275A9]">{it.variantName || [it.selectedColor, it.selectedStorage].filter(Boolean).join(" · ")}</div>
                          <div className="text-[11px] text-[#707783]">Số lượng: {it.quantity}</div>
                        </div>
                      </div>
                      <div className="font-bold text-[#0275A9]">{formatVND(it.price * (it.quantity || 1))}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Price summary */}
              <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E5E8EC] space-y-1.5">
                <div className="flex justify-between text-[#707783]">
                  <span>Tạm tính:</span>
                  <span>{formatVND(selectedOrder.subtotal || selectedOrder.total || 0)}</span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-rose-600 font-semibold">
                    <span>Giảm giá voucher:</span>
                    <span>-{formatVND(selectedOrder.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#707783]">
                  <span>Phí vận chuyển:</span>
                  <span>{selectedOrder.shippingFee ? formatVND(selectedOrder.shippingFee) : "Miễn phí"}</span>
                </div>
                <div className="flex justify-between text-sm font-black text-[#141923] pt-2 border-t border-[#E5E8EC]">
                  <span>Tổng tiền thanh toán:</span>
                  <span className="text-[#0275A9] text-base">{formatVND(selectedOrder.total || 0)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#E5E8EC] flex items-center justify-between bg-white rounded-b-2xl">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 border border-[#CBD5E1] rounded-xl font-bold text-xs text-[#141923] hover:bg-[#F5F6F8] transition flex items-center gap-2 cursor-pointer no-print"
              >
                <Icon name="printer" className="w-4 h-4" />
                <span>In phiếu giao hàng</span>
              </button>
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-5 py-2 bg-[#0275A9] text-white font-bold text-xs rounded-xl hover:bg-[#02628e] transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PRODUCT FORM */}
      {editingProduct && (
        <ProductFormModal
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onSave={handleSaveProduct}
          categories={DEFAULT_CATEGORIES}
          presetImages={PRESET_IMAGES}
        />
      )}

      {/* MODAL: ADD VOUCHER */}
      {isVoucherModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-extrabold text-base text-[#141923] mb-4">Tạo mã ưu đãi mới</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.target;
                handleCreateVoucher({
                  code: form.code.value.trim().toUpperCase(),
                  type: form.type.value,
                  discount: Number(form.discount.value) || 0,
                  minSpend: Number(form.minSpend.value) || 0,
                  maxDiscount: Number(form.maxDiscount.value) || 0,
                  newCustomerOnly: form.newCustomerOnly.checked,
                  desc: form.desc.value.trim(),
                  expiry: form.expiry.value.trim() || "31/12/2026",
                });
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block text-[#141923] font-bold mb-1">Mã Code (In hoa) *</label>
                <input
                  name="code"
                  required
                  placeholder="Ví dụ: SALE50K"
                  className="w-full px-3 py-2 border rounded-xl font-bold uppercase focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#141923] font-bold mb-1">Loại giảm *</label>
                  <select name="type" className="w-full px-3 py-2 border rounded-xl bg-white focus:outline-none">
                    <option value="fixed">Số tiền cố định (VNĐ)</option>
                    <option value="percent">Phần trăm (%)</option>
                    <option value="freeship">Miễn phí ship</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#141923] font-bold mb-1">Mức giảm *</label>
                  <input
                    name="discount"
                    type="number"
                    required
                    placeholder="50000"
                    className="w-full px-3 py-2 border rounded-xl focus:border-[#0275A9] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#141923] font-bold mb-1">Đơn tối thiểu (VNĐ)</label>
                  <input
                    name="minSpend"
                    type="number"
                    placeholder="500000"
                    className="w-full px-3 py-2 border rounded-xl focus:border-[#0275A9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#141923] font-bold mb-1">Giảm tối đa (VNĐ)</label>
                  <input
                    name="maxDiscount"
                    type="number"
                    min="0"
                    placeholder="Để trống: không giới hạn"
                    className="w-full px-3 py-2 border rounded-xl focus:border-[#0275A9] focus:outline-none"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-[#141923] font-bold cursor-pointer">
                <input name="newCustomerOnly" type="checkbox" />
                <span>Chỉ dùng cho đơn hàng đầu tiên của khách</span>
              </label>
              <div>
                <label className="block text-[#141923] font-bold mb-1">Mô tả hiển thị</label>
                <input
                  name="desc"
                  placeholder="Giảm 50.000₫ cho đơn hàng công nghệ từ 500k"
                  className="w-full px-3 py-2 border rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[#141923] font-bold mb-1">Hạn sử dụng</label>
                <input
                  name="expiry"
                  defaultValue="31/12/2026"
                  className="w-full px-3 py-2 border rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsVoucherModalOpen(false)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-[#F5F6F8]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0275A9] text-white font-bold rounded-xl hover:bg-[#02628e]"
                >
                  Lưu voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SOẠN THẢO BÀI VIẾT */}
      {isArticleModalOpen && editingArticle && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-[#E5E8EC] flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#141923]">
                {editingArticle.id ? "Chỉnh sửa bài viết" : "Soạn bài viết công nghệ mới"}
              </h3>
              <button
                onClick={() => { setIsArticleModalOpen(false); setEditingArticle(null); }}
                className="p-1.5 text-[#707783] hover:text-[#141923] rounded-lg transition"
              >
                <Icon name="x" className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="font-bold text-[#141923] block mb-1">Tiêu đề bài viết *</label>
                <input
                  type="text"
                  value={editingArticle.title || ""}
                  onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                  placeholder="Nhập tiêu đề hấp dẫn..."
                  className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#141923] block mb-1">Chuyên mục</label>
                  <select
                    value={editingArticle.category || "TƯ VẤN MUA"}
                    onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none bg-white"
                  >
                    <option value="TƯ VẤN MUA">TƯ VẤN MUA</option>
                    <option value="PHONG CÁCH SỐ">PHONG CÁCH SỐ</option>
                    <option value="MẸO CÔNG NGHỆ">MẸO CÔNG NGHỆ</option>
                    <option value="ĐÁNH GIÁ">ĐÁNH GIÁ</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#141923] block mb-1">Tác giả</label>
                  <input
                    type="text"
                    value={editingArticle.author || ""}
                    onChange={(e) => setEditingArticle({ ...editingArticle, author: e.target.value })}
                    placeholder="BTV Hoàng Sơn"
                    className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-[#141923] block mb-1">Đường dẫn ảnh bìa</label>
                <input
                  type="text"
                  value={editingArticle.img || ""}
                  onChange={(e) => setEditingArticle({ ...editingArticle, img: e.target.value })}
                  placeholder="src/assets/img/article-1.png"
                  className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#141923] block mb-1">Đoạn tóm tắt (Excerpt)</label>
                <textarea
                  rows={2}
                  value={editingArticle.excerpt || ""}
                  onChange={(e) => setEditingArticle({ ...editingArticle, excerpt: e.target.value })}
                  placeholder="Tóm tắt ngắn gọn nội dung bài viết..."
                  className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#141923] block mb-1">Nội dung chi tiết</label>
                <textarea
                  rows={5}
                  value={editingArticle.content || ""}
                  onChange={(e) => setEditingArticle({ ...editingArticle, content: e.target.value })}
                  placeholder="Nội dung bài viết đầy đủ..."
                  className="w-full px-3.5 py-2 border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
                />
              </div>
            </div>
            <div className="p-4 border-t border-[#E5E8EC] bg-[#F8FAFC] flex justify-end gap-3">
              <button
                onClick={() => { setIsArticleModalOpen(false); setEditingArticle(null); }}
                className="px-4 py-2 border border-[#CBD5E1] rounded-xl text-xs font-bold text-[#707783] hover:bg-white transition"
              >
                Hủy
              </button>
              <button
                onClick={() => handleSaveArticle(editingArticle)}
                className="px-5 py-2 bg-[#0275A9] text-white rounded-xl text-xs font-bold hover:bg-[#02628e] transition shadow-sm cursor-pointer"
              >
                Lưu bài viết
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<AdminGate />);
  </script>
</body>
</html>
"""

# Replace placeholders
final_html = template.replace('__DEFAULT_PRODUCTS__', prod_code)
final_html = final_html.replace('__DEFAULT_VOUCHERS__', vouch_code)
final_html = final_html.replace('__DEFAULT_CATEGORIES__', cat_code)

with open(os.path.join(ROOT, 'admin.html'), 'w', encoding='utf-8') as f:
    f.write(final_html)

print("Generated upgraded admin.html successfully!")
