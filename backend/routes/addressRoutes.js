import { Router } from 'express';
import { db, withTransaction } from '../config/db.js';
import { PROVINCES } from '../config/provinces.js';
import { requireCustomer } from '../middleware/adminAuth.js';

const router = Router();

const MAX_ADDRESSES = 10;
const PHONE_PATTERN = /^\+?\d{9,15}$/;
const MAX_NAME_LENGTH = 100;
const MAX_WARD_LENGTH = 60;
const MAX_STREET_LENGTH = 200;

class AddressError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const clean = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

function formatAddress(row) {
  return {
    id: row.id,
    recipientName: row.ten_nguoi_nhan,
    phone: row.so_dien_thoai,
    city: row.tinh_thanh,
    ward: row.phuong_xa,
    address: row.dia_chi,
    isDefault: Boolean(row.mac_dinh),
  };
}

function readAddress(body = {}) {
  const fields = {
    name: clean(body.recipientName, MAX_NAME_LENGTH),
    phone: String(body.phone ?? '').replace(/[\s.-]/g, ''),
    city: clean(body.city, MAX_WARD_LENGTH),
    ward: clean(body.ward, MAX_WARD_LENGTH),
    street: clean(body.address, MAX_STREET_LENGTH),
  };
  if (!fields.name) throw new AddressError('Vui lòng nhập họ tên người nhận.');
  if (!PHONE_PATTERN.test(fields.phone)) throw new AddressError('Số điện thoại người nhận không hợp lệ.');
  if (!PROVINCES.includes(fields.city)) throw new AddressError('Vui lòng chọn tỉnh/thành phố trong danh sách.');
  if (!fields.ward || !fields.street) throw new AddressError('Vui lòng nhập đủ phường/xã và số nhà, tên đường.');
  return fields;
}

const listOf = (userId) => db
  .prepare('SELECT * FROM dia_chi_giao_hang WHERE ma_nguoi_dung = ? ORDER BY mac_dinh DESC, id DESC')
  .all(userId);

const findOwn = (req) => {
  const row = db
    .prepare('SELECT * FROM dia_chi_giao_hang WHERE id = ? AND ma_nguoi_dung = ?')
    .get(req.params.id, req.userId);
  if (!row) throw new AddressError('Không tìm thấy địa chỉ.', 404);
  return row;
};

function setDefault(userId, addressId) {
  db.prepare('UPDATE dia_chi_giao_hang SET mac_dinh = (id = ?) WHERE ma_nguoi_dung = ?').run(addressId, userId);
}

const findById = (id) => db.prepare('SELECT * FROM dia_chi_giao_hang WHERE id = ?').get(id);

// GET /api/addresses/provinces - công khai, danh sách tỉnh/thành cho ô chọn
router.get('/provinces', (req, res) => res.json(PROVINCES));

// Mọi route bên dưới chỉ thao tác trên địa chỉ của tài khoản đang đăng nhập
router.use(requireCustomer, (req, res, next) => {
  const user = db.prepare('SELECT id FROM nguoi_dung WHERE so_dien_thoai = ?').get(req.customer.sub);
  if (!user) throw new AddressError('Không tìm thấy tài khoản.', 404);
  req.userId = user.id;
  next();
});

// GET /api/addresses - địa chỉ mặc định đứng đầu
router.get('/', (req, res) => res.json(listOf(req.userId).map(formatAddress)));

// POST /api/addresses - địa chỉ đầu tiên luôn là mặc định
router.post('/', (req, res) => {
  const fields = readAddress(req.body);
  const count = listOf(req.userId).length;
  if (count >= MAX_ADDRESSES) throw new AddressError(`Mỗi tài khoản lưu tối đa ${MAX_ADDRESSES} địa chỉ. Vui lòng xóa bớt.`, 409);
  const id = withTransaction(() => {
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO dia_chi_giao_hang (ma_nguoi_dung, ten_nguoi_nhan, so_dien_thoai, tinh_thanh, phuong_xa, dia_chi)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.userId, fields.name, fields.phone, fields.city, fields.ward, fields.street);
    if (count === 0 || req.body.isDefault === true) setDefault(req.userId, lastInsertRowid);
    return lastInsertRowid;
  });
  res.status(201).json(formatAddress(findById(id)));
});

// PUT /api/addresses/:id - chỉ đặt được mặc định, muốn bỏ thì chọn địa chỉ khác làm mặc định
router.put('/:id', (req, res) => {
  const row = findOwn(req);
  const fields = readAddress(req.body);
  withTransaction(() => {
    db.prepare(`
      UPDATE dia_chi_giao_hang SET ten_nguoi_nhan = ?, so_dien_thoai = ?, tinh_thanh = ?, phuong_xa = ?, dia_chi = ? WHERE id = ?
    `).run(fields.name, fields.phone, fields.city, fields.ward, fields.street, row.id);
    if (req.body.isDefault === true) setDefault(req.userId, row.id);
  });
  res.json(formatAddress(findById(row.id)));
});

// DELETE /api/addresses/:id - xóa địa chỉ mặc định thì địa chỉ mới nhất còn lại lên thay
router.delete('/:id', (req, res) => {
  const row = findOwn(req);
  withTransaction(() => {
    db.prepare('DELETE FROM dia_chi_giao_hang WHERE id = ?').run(row.id);
    const [next] = listOf(req.userId);
    if (row.mac_dinh && next) setDefault(req.userId, next.id);
  });
  res.json({ success: true });
});

router.use((err, req, res, next) => {
  if (!(err instanceof AddressError)) return next(err);
  res.status(err.status).json({ success: false, message: err.message });
});

export default router;
