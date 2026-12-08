import { Router } from 'express';
import { db, safeJsonParse } from '../config/db.js';
import { getCustomerSession } from '../middleware/adminAuth.js';
import { evaluateVoucher, formatVoucher, normalizeVoucherCode, normalizeVoucherType } from '../services/vouchers.js';

const router = Router();

const PROTECTED_SETTING_KEYS = new Set(['bank_id', 'bank_account_no', 'bank_account_name', 'payment_qr_image']);

// GET /api/categories
router.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT * FROM danh_muc').all();
  res.json(rows.map((r) => ({
    slug: r.ma_danh_muc,
    maDanhMuc: r.ma_danh_muc,
    name: r.ten_danh_muc,
    tenDanhMuc: r.ten_danh_muc,
    count: r.so_luong_san_pham,
    soLuongSanPham: r.so_luong_san_pham,
    icon: r.bieu_tuong,
    bieuTuong: r.bieu_tuong,
    link: r.lien_ket,
    lienKet: r.lien_ket,
  })));
});

// GET /api/vouchers
router.get('/vouchers', (req, res) => {
  const rows = db.prepare('SELECT * FROM ma_giam_gia').all();
  res.json(rows.map(formatVoucher));
});

// POST /api/vouchers (Tạo/Cập nhật voucher mới vào SQLite)
router.post('/vouchers', (req, res) => {
  const {
    code, maVoucher, discountType, loaiGiamGia, value, giaTriGiam, discount, minOrder, donToiThieu, minSpend, desc, moTa,
    maxDiscount, newCustomerOnly,
  } = req.body || {};
  const cleanCode = normalizeVoucherCode(code || maVoucher);
  if (!cleanCode) {
    return res.status(400).json({ error: 'Mã voucher không được để trống' });
  }
  const type = normalizeVoucherType(discountType || loaiGiamGia || (discount ? 'fixed' : 'percent'));
  const val = Number(value ?? giaTriGiam ?? discount ?? 0);
  const minOrd = Number(minOrder ?? donToiThieu ?? minSpend ?? 0);
  const description = desc || moTa || '';

  const insertSql = `
    INSERT OR REPLACE INTO ma_giam_gia (ma_voucher, loai_giam_gia, gia_tri_giam, don_toi_thieu, mo_ta, giam_toi_da, chi_khach_moi)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  db.prepare(insertSql).run(cleanCode, type, val, minOrd, description, Number(maxDiscount) || null, newCustomerOnly ? 1 : 0);
  res.status(201).json(formatVoucher(db.prepare('SELECT * FROM ma_giam_gia WHERE ma_voucher = ?').get(cleanCode)));
});

// DELETE /api/vouchers/:code (Xóa voucher khỏi SQLite)
router.delete('/vouchers/:code', (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  db.prepare('DELETE FROM ma_giam_gia WHERE UPPER(ma_voucher) = ?').run(code);
  res.json({ success: true, code });
});

// POST /api/vouchers/validate
router.post('/vouchers/validate', (req, res) => {
  const { code, subtotal, shippingFee } = req.body || {};
  res.json(evaluateVoucher({
    code,
    subtotal: Number(subtotal) || 0,
    shippingFee: Number(shippingFee) || 0,
    customerPhone: getCustomerSession(req)?.sub,
  }));
});

// GET /api/faqs
router.get('/faqs', (req, res) => {
  const rows = db.prepare('SELECT * FROM cau_hoi_thuong_gap ORDER BY thu_tu ASC, id ASC').all();
  res.json(rows.map((f) => ({
    id: f.id,
    q: f.cau_hoi,
    cauHoi: f.cau_hoi,
    a: f.cau_tra_loi,
    cauTraLoi: f.cau_tra_loi,
  })));
});

// GET /api/settings
router.get('/settings', (req, res) => {
  const rows = db.prepare('SELECT * FROM cai_dat_cua_hang').all();
  const settings = {};
  for (const row of rows) {
    if (row.khoa === 'payment_qr_image') continue; // ảnh lớn, lấy qua /api/payment/qr-image
    if (row.khoa === 'showrooms' || row.khoa === 'usps') {
      settings[row.khoa] = safeJsonParse(row.gia_tri, []);
    } else {
      settings[row.khoa] = row.gia_tri;
    }
  }
  res.json(settings);
});

// PUT /api/settings
router.put('/settings', (req, res) => {
  const payload = req.body;
  const stmt = db.prepare('INSERT OR REPLACE INTO cai_dat_cua_hang (khoa, gia_tri) VALUES (?, ?)');
  for (const [k, v] of Object.entries(payload)) {
    // Cấu hình thanh toán chỉ được đổi qua PUT /api/payment/config (có kiểm tra dữ liệu)
    if (PROTECTED_SETTING_KEYS.has(k)) continue;
    const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v);
    stmt.run(k, valStr);
  }
  res.json({ success: true, message: 'Đã lưu cấu hình cửa hàng thành công!' });
});

export default router;
