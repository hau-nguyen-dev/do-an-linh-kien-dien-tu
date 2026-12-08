import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'database.sqlite');

// Lần chạy đầu tiên (ví dụ vừa deploy, ổ đĩa còn trống): dựng CSDL từ bản mẫu sạch seed.sqlite
const seedPath = path.join(__dirname, '..', 'seed.sqlite');
if (!existsSync(dbPath) && existsSync(seedPath)) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  copyFileSync(seedPath, dbPath);
  console.log(`[DB] Đã khởi tạo ${dbPath} từ seed.sqlite`);
}

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');

if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'san_pham'").get()) {
  db.close();
  throw new Error(`CSDL ${dbPath} không đúng cấu trúc của cửa hàng. Chạy "npm run db:init" để tạo lại từ dữ liệu mẫu (bản cũ được sao lưu).`);
}

// Đảm bảo bảng danh_gia có cột tra_loi_admin để Admin phản hồi đánh giá
try {
  const cols = db.prepare('PRAGMA table_info(danh_gia)').all();
  if (cols.length > 0 && !cols.some((c) => c.name === 'tra_loi_admin')) {
    db.exec('ALTER TABLE danh_gia ADD COLUMN tra_loi_admin TEXT');
  }
} catch {
  // Bỏ qua nếu bảng danh_gia chưa khởi tạo
}

export function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

/** Đánh giá trả cho khách: không kèm số điện thoại người viết. */
export function formatReview(row) {
  if (!row) return null;
  return {
    id: row.id,
    productId: row.ma_san_pham,
    author: row.tac_gia,
    rating: row.so_sao ?? 5,
    content: row.noi_dung,
    reply: row.tra_loi_admin || '',
    traLoiAdmin: row.tra_loi_admin || '',
    verified: Boolean(row.da_mua_hang ?? 1),
    date: row.ngay_tao,
  };
}

export function formatProduct(row, reviewsList = null) {
  if (!row) return null;
  const albumAnh = safeJsonParse(row.album_anh, []);
  const thongSoKyThuat = safeJsonParse(row.thong_so_ky_thuat, {});
  const nhomPhanLoai = safeJsonParse(row.nhom_phan_loai, []);
  const bienThe = safeJsonParse(row.bien_the, []);
  const danhGia = reviewsList !== null ? reviewsList : safeJsonParse(row.danh_gia, []);

  return {
    id: row.id,
    duongDan: row.duong_dan,
    slug: row.duong_dan,
    ten: row.ten,
    name: row.ten,
    tenDayDu: row.ten_day_du || row.ten,
    fullName: row.ten_day_du || row.ten,
    thuongHieu: row.thuong_hieu,
    brand: row.thuong_hieu,
    tenThuongHieu: row.ten_thuong_hieu || row.thuong_hieu,
    brandLabel: row.ten_thuong_hieu || row.thuong_hieu,
    maDanhMuc: row.ma_danh_muc,
    category: row.ma_danh_muc,
    tenDanhMuc: row.ten_danh_muc || row.ma_danh_muc,
    categoryLabel: row.ten_danh_muc || row.ma_danh_muc,
    giaBan: row.gia_ban,
    price: row.gia_ban,
    giaGoc: row.gia_goc,
    originalPrice: row.gia_goc,
    hasDiscount: Boolean(row.gia_goc && row.gia_goc > row.gia_ban),
    giamTruTrucTiep: row.giam_tru_truc_tiep ?? 0,
    discountAmount: row.giam_tru_truc_tiep ?? 0,
    hinhAnh: row.hinh_anh,
    img: row.hinh_anh,
    albumAnh,
    gallery: albumAnh,
    diemDanhGia: row.diem_danh_gia ?? 5.0,
    rating: row.diem_danh_gia ?? 5.0,
    soLuotDanhGia: row.so_luot_danh_gia ?? 0,
    reviewCount: row.so_luot_danh_gia ?? 0,
    thongSoNgan: row.thong_so_ngan || '',
    specsShort: row.thong_so_ngan || '',
    thongSoKyThuat,
    specsDetailed: thongSoKyThuat,
    quaTang: row.qua_tang || '',
    gift: row.qua_tang || '',
    huyHieu: row.huy_hieu || '',
    badge: row.huy_hieu || '',
    baiVietMoTa: row.bai_viet_mo_ta || '',
    desc: row.bai_viet_mo_ta || '',
    nhomPhanLoai,
    variantGroups: nhomPhanLoai,
    bienThe,
    variants: bienThe,
    danhGia,
    reviews: danhGia,
    tonKho: row.ton_kho ?? 50,
    stock: row.ton_kho ?? 50,
    trangThai: row.trang_thai || 'active',
    status: row.trang_thai || 'active',
    ngayTao: row.ngay_tao,
    createdAt: row.ngay_tao,
  };
}

const STATUS_LABELS = {
  pending: 'Chờ xác nhận',
  'Chờ xác nhận': 'Chờ xác nhận',
  pending_qr: 'Chờ thanh toán QR',
  'Chờ thanh toán QR': 'Chờ thanh toán QR',
  'Chờ thanh toán VietQR': 'Chờ thanh toán QR',
  processing: 'Đang xử lý',
  'Đang xử lý': 'Đang xử lý',
  shipping: 'Đang giao hàng',
  'Đang giao hàng': 'Đang giao hàng',
  'Đang giao': 'Đang giao hàng',
  delivered: 'Đã giao hàng',
  'Đã giao': 'Đã giao hàng',
  'Đã giao hàng': 'Đã giao hàng',
  'Đã giao hàng thành công': 'Đã giao hàng',
  'Đã hoàn thành': 'Đã giao hàng',
  cancelled: 'Đã hủy',
  'Đã hủy': 'Đã hủy',
};

const STATUS_CODES = {
  'Chờ xác nhận': 'pending',
  pending: 'pending',
  'Chờ thanh toán QR': 'pending_qr',
  'Chờ thanh toán VietQR': 'pending_qr',
  pending_qr: 'pending_qr',
  'Đang xử lý': 'processing',
  processing: 'processing',
  'Đang giao hàng': 'shipping',
  'Đang giao': 'shipping',
  shipping: 'shipping',
  'Đã giao hàng': 'delivered',
  'Đã giao': 'delivered',
  'Đã giao hàng thành công': 'delivered',
  'Đã hoàn thành': 'delivered',
  delivered: 'delivered',
  'Đã hủy': 'cancelled',
  cancelled: 'cancelled',
};

/** Nhãn chuẩn để lưu vào CSDL từ mã hoặc nhãn bất kỳ; undefined nếu không phải trạng thái hợp lệ. */
export const statusLabelOf = (status) => (Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : undefined);

/** Mã trạng thái (pending, cancelled...) bất kể CSDL đang lưu mã hay nhãn. */
export const statusCodeOf = (status) => STATUS_CODES[status] || 'pending';

// Khách chỉ tự hủy được khi cửa hàng chưa xử lý và chưa nhận tiền.
// Tra thẳng STATUS_CODES: trạng thái lạ của đơn cũ không được coi là đang chờ
const CUSTOMER_CANCELLABLE = new Set(['pending', 'pending_qr']);
export const canCustomerCancel = (row) => CUSTOMER_CANCELLABLE.has(STATUS_CODES[row.trang_thai]) && !row.da_thanh_toan;

export function formatOrder(row) {
  if (!row) return null;
  const items = safeJsonParse(row.danh_sach_san_pham, []);
  const cleanId = (row.ma_don_hang || '').replace(/^#+/, '');
  const rawStatus = row.trang_thai || 'Chờ xác nhận';
  const statusLabel = STATUS_LABELS[rawStatus] || rawStatus;
  const statusCode = statusCodeOf(rawStatus);
  const recipientPhone = row.sdt_nguoi_nhan || row.so_dien_thoai;

  const rawMethod = row.phuong_thuc_thanh_toan || '';
  const isVietQR = rawMethod.toLowerCase().includes('vietqr') || rawMethod.toLowerCase().includes('chuyển khoản') || rawMethod.toLowerCase().includes('qr') || rawMethod.toLowerCase().includes('banking');
  const isMoMo = rawMethod.toLowerCase().includes('momo') || rawMethod.toLowerCase().includes('ví');
  const methodCode = isVietQR ? 'vietqr' : (isMoMo ? 'momo' : 'cod');
  const methodLabel = isVietQR ? 'Chuyển khoản VietQR' : (isMoMo ? 'Ví MoMo' : (rawMethod || 'Thanh toán khi nhận hàng (COD)'));

  return {
    id: cleanId,
    orderId: cleanId,
    maDonHang: cleanId,
    tenKhachHang: row.ten_khach_hang,
    customerName: row.ten_khach_hang,
    soDienThoai: row.so_dien_thoai,
    phone: row.so_dien_thoai, // tài khoản đặt hàng; số để gọi giao hàng là recipientPhone
    recipientPhone,
    diaChi: row.dia_chi,
    address: row.dia_chi,
    ghiChu: row.ghi_chu || '',
    note: row.ghi_chu || '',
    customer: {
      fullName: row.ten_khach_hang,
      name: row.ten_khach_hang,
      phone: recipientPhone,
      address: row.dia_chi,
      note: row.ghi_chu || '',
    },
    phuongThucThanhToan: methodLabel,
    paymentMethod: methodCode,
    paymentMethodLabel: methodLabel,
    danhSachSanPham: items,
    items,
    tamTinh: row.tam_tinh,
    subtotal: row.tam_tinh,
    tienGiam: row.tien_giam || 0,
    discount: row.tien_giam || 0,
    shippingFee: row.phi_van_chuyen || 0,
    tongTien: row.tong_tien,
    total: row.tong_tien,
    trangThai: statusLabel,
    status: statusLabel,
    statusCode,
    canCancel: canCustomerCancel(row),
    lyDoHuy: row.ly_do_huy,
    cancelReason: row.ly_do_huy,
    ngayTao: row.ngay_tao,
    createdAt: row.ngay_tao,
    maVoucher: row.ma_voucher || '',
    voucherCode: row.ma_voucher || '',
    userId: row.ma_nguoi_dung || '',
    maNguoiDung: row.ma_nguoi_dung || '',
    isVerifiedUser: true,
    isPaid: Boolean(row.da_thanh_toan),
    paidAt: row.thoi_gian_thanh_toan || null,
    paymentDeadline: row.han_thanh_toan || null,
    bankTransactionId: row.ma_giao_dich_ngan_hang || '',
    // Tài khoản nhận tiền + nội dung chuyển khoản do payOS cấp riêng cho đơn (null nếu đơn dùng QR thủ công)
    payos: safeJsonParse(row.payos_thong_tin, null),
    // Giao dịch payOS bất thường cần admin đối soát (sai số tiền, trả lại...); rỗng nếu không có
    payosWarning: row.payos_canh_bao || '',
  };
}

/** Chạy fn trong một transaction: lỗi giữa chừng thì không thay đổi nào được ghi. */
export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Trả về true nếu vừa thêm cột (để chỉ điền dữ liệu ban đầu đúng một lần). */
function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (cols.some((c) => c.name === column)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  return true;
}

try {
  addColumnIfMissing('don_hang', 'ma_nguoi_dung', 'TEXT');
  addColumnIfMissing('don_hang', 'da_thanh_toan', 'INTEGER DEFAULT 0');
  addColumnIfMissing('don_hang', 'thoi_gian_thanh_toan', 'TEXT');
  addColumnIfMissing('don_hang', 'ma_giao_dich_ngan_hang', 'TEXT');
  addColumnIfMissing('don_hang', 'payos_thong_tin', 'TEXT');
  addColumnIfMissing('don_hang', 'payos_canh_bao', 'TEXT');
  // 1 = đơn đang giữ hàng trong kho. Đơn cũ là 0 nên khi hủy không cộng khống tồn kho
  addColumnIfMissing('don_hang', 'da_tru_kho', 'INTEGER DEFAULT 0');
  addColumnIfMissing('don_hang', 'sdt_nguoi_nhan', 'TEXT');
  addColumnIfMissing('don_hang', 'phi_van_chuyen', 'INTEGER DEFAULT 0');
  // Chuỗi ISO (UTC); NULL = không tự hủy (COD, đơn cũ, đơn admin mở lại)
  addColumnIfMissing('don_hang', 'han_thanh_toan', 'TEXT');
  // Hai mã mẫu ghi điều kiện trong mô tả nhưng trước đây không được kiểm tra
  if (addColumnIfMissing('ma_giam_gia', 'giam_toi_da', 'INTEGER')) {
    db.exec("UPDATE ma_giam_gia SET giam_toi_da = 1000000 WHERE ma_voucher = 'NETVIP' AND loai_giam_gia = 'percent'");
  }
  addColumnIfMissing('ma_giam_gia', 'so_luot_toi_da', 'INTEGER'); // NULL = không giới hạn lượt
  addColumnIfMissing('ma_giam_gia', 'han_dung', 'TEXT'); // YYYY-MM-DD theo giờ Việt Nam, dùng được hết ngày đó; NULL = không hạn
  if (addColumnIfMissing('ma_giam_gia', 'chi_khach_moi', 'INTEGER DEFAULT 0')) {
    db.exec("UPDATE ma_giam_gia SET chi_khach_moi = 1 WHERE ma_voucher = 'NETNEW'");
  }
} catch (e) {
  console.warn('[DB Migration Notice]', e.message);
}

db.exec(`
CREATE TABLE IF NOT EXISTS quan_tri_vien (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ten_dang_nhap TEXT UNIQUE NOT NULL,
    mat_khau_bam TEXT NOT NULL,
    muoi TEXT NOT NULL,
    ngay_tao DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS nguoi_dung (
    id TEXT PRIMARY KEY,
    ho_ten TEXT NOT NULL,
    so_dien_thoai TEXT UNIQUE NOT NULL,
    mat_khau TEXT NOT NULL,
    email TEXT,
    tinh_thanh TEXT DEFAULT 'Hà Nội',
    quan_huyen TEXT DEFAULT '',
    dia_chi TEXT DEFAULT '',
    hang_thanh_vien TEXT DEFAULT 'Hội viên Nét.',
    ngay_tao DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS dia_chi_giao_hang (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ma_nguoi_dung TEXT NOT NULL REFERENCES nguoi_dung(id) ON DELETE CASCADE,
    ten_nguoi_nhan TEXT NOT NULL,
    so_dien_thoai TEXT NOT NULL,
    tinh_thanh TEXT NOT NULL,
    phuong_xa TEXT NOT NULL,
    dia_chi TEXT NOT NULL,
    mac_dinh INTEGER NOT NULL DEFAULT 0,
    ngay_tao DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_dia_chi_nguoi_dung ON dia_chi_giao_hang(ma_nguoi_dung);
`);

// Sửa dữ liệu cũ đúng một lần cho mỗi CSDL (PRAGMA user_version ghi lại bước đã chạy)
const DATA_MIGRATIONS = [
  () => {
    // Trước đây bỏ trống email thì server tự đặt <sđt>@net.vn; đây không phải email thật của khách
    db.exec("UPDATE nguoi_dung SET email = '' WHERE email = so_dien_thoai || '@net.vn'");
    // Cửa hàng không còn trả góp
    db.exec("UPDATE san_pham SET huy_hieu = '' WHERE huy_hieu = 'TRẢ GÓP 0%'");
    db.exec("UPDATE cai_dat_cua_hang SET gia_tri = REPLACE(gia_tri, 'Trả góp 0% linh hoạt', 'Thanh toán COD hoặc quét mã QR') WHERE khoa = 'usps'");
  },
];

const appliedMigrations = db.prepare('PRAGMA user_version').get().user_version;
DATA_MIGRATIONS.slice(appliedMigrations).forEach((migrate, index) => {
  withTransaction(() => {
    migrate();
    db.exec(`PRAGMA user_version = ${appliedMigrations + index + 1}`);
  });
});

export function formatUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.ho_ten,
    fullName: row.ho_ten,
    phone: row.so_dien_thoai,
    email: row.email || '',
    tier: row.hang_thanh_vien || 'Hội viên Nét.',
    createdAt: row.ngay_tao,
  };
}
