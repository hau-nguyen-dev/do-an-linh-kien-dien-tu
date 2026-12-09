// Tạo khách hàng và đơn hàng MẪU cho buổi demo, trải trong 11 tháng gần nhất tính từ lúc chạy.
//   node tools/seed_demo_orders.mjs            gỡ dữ liệu mẫu cũ (nếu có) rồi tạo lại theo ngày hôm nay
//   node tools/seed_demo_orders.mjs --remove   chỉ gỡ dữ liệu mẫu
// Dùng CSDL trong biến DB_PATH (hoặc backend/.env), luôn sao lưu trước khi sửa.
// Nhận biết dữ liệu mẫu: mã khách bắt đầu bằng "DEMO_", ghi chú đơn là "Đơn mẫu". Đơn mẫu không trừ tồn kho.
import '../backend/config/env.js';
import crypto from 'node:crypto';
import path from 'node:path';

const { db, statusLabelOf, withTransaction } = await import('../backend/config/db.js');
const { encodePassword } = await import('../backend/middleware/adminAuth.js');
const { variantsOf } = await import('../backend/services/inventory.js');
const { quoteOrder } = await import('../backend/services/orderPricing.js');
const { deleteOrder } = await import('../backend/services/orders.js');
const { evaluateVoucher } = await import('../backend/services/vouchers.js');

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const VN_OFFSET_MS = 7 * HOUR_MS;
const HISTORY_DAYS = 330;
const RANDOM_SEED = 20261216; // cố định để mỗi lần chạy ra cùng một bộ đơn
const DEMO_USER_PREFIX = 'DEMO_';
const DEMO_NOTE = 'Đơn mẫu';
const VOUCHER_CODES = ['NETVIP', 'NET100'];

const CUSTOMERS = [
  ['Trần Minh Anh', '12 Lê Lợi, Phường Thuận Hóa, Thành phố Huế'],
  ['Lê Quốc Bảo', '45 Nguyễn Huệ, Phường Thuận Hóa, Thành phố Huế'],
  ['Phạm Thu Hà', '8 Trần Phú, Phường Hải Châu, Thành phố Đà Nẵng'],
  ['Võ Đức Huy', '102 Hùng Vương, Phường Phú Xuân, Thành phố Huế'],
  ['Đặng Ngọc Lan', '27 Kim Mã, Phường Ba Đình, Thành phố Hà Nội'],
  ['Hoàng Gia Khánh', '63 Lê Lai, Phường Bến Thành, Thành phố Hồ Chí Minh'],
  ['Bùi Thanh Trúc', '19 An Dương Vương, Phường An Cựu, Thành phố Huế'],
  ['Ngô Nhật Nam', '5 Bạch Đằng, Phường Hải Châu, Thành phố Đà Nẵng'],
].map(([name, address], index) => ({
  id: `${DEMO_USER_PREFIX}${index + 1}`, name, address, phone: `09000001${String(index + 1).padStart(2, '0')}`,
}));

// Bộ sinh số giả ngẫu nhiên mulberry32
function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const pick = (list) => list[Math.floor(next() * list.length)];
  const pickPopular = (list) => list[Math.floor(next() ** 2 * list.length)]; // nghiêng về đầu danh sách để có hàng bán chạy
  return { next, pick, pickPopular, chance: (probability) => next() < probability };
}

const toSqlTime = (millis) => new Date(millis).toISOString().slice(0, 19).replace('T', ' ');

function backupDatabase() {
  const dbPath = db.prepare('PRAGMA database_list').get().file;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = dbPath.replace(/(\.sqlite)?$/, `.truoc-don-mau-${stamp}.sqlite`);
  db.exec(`VACUUM INTO '${backupPath.replace(/'/g, "''")}'`);
  console.log(`CSDL: ${dbPath}\nĐã sao lưu: ${path.basename(backupPath)}`);
}

function removeDemoData() {
  const isDemo = 'substr(ma_nguoi_dung, 1, length(?)) = ?';
  const orders = db.prepare(`SELECT * FROM don_hang WHERE ${isDemo}`).all(DEMO_USER_PREFIX, DEMO_USER_PREFIX);
  orders.forEach(deleteOrder); // trả lại kho nếu lúc demo có đơn mẫu bị hủy rồi mở lại
  db.prepare(`DELETE FROM dia_chi_giao_hang WHERE ${isDemo}`).run(DEMO_USER_PREFIX, DEMO_USER_PREFIX);
  const users = db.prepare('DELETE FROM nguoi_dung WHERE substr(id, 1, length(?)) = ?').run(DEMO_USER_PREFIX, DEMO_USER_PREFIX);
  console.log(`Đã gỡ ${orders.length} đơn mẫu và ${users.changes} khách mẫu cũ.`);
}

function insertCustomers(now) {
  const insert = db.prepare('INSERT INTO nguoi_dung (id, ho_ten, so_dien_thoai, mat_khau, email, ngay_tao) VALUES (?, ?, ?, ?, ?, ?)');
  CUSTOMERS.forEach((customer, index) => {
    const password = encodePassword(crypto.randomBytes(24).toString('hex')); // không ai đăng nhập được bằng khách mẫu
    insert.run(customer.id, customer.name, customer.phone, password, '', toSqlTime(now - (HISTORY_DAYS + 1 + index) * DAY_MS));
  });
}

/** Mỗi phần tử là số ngày tính lùi từ hôm nay; càng gần đây càng nhiều đơn, 7 ngày cuối ngày nào cũng có. */
function orderDays(random) {
  const probabilityOf = (daysAgo) => {
    if (daysAgo < 7) return 1;
    if (daysAgo < 30) return 0.9;
    return daysAgo < 60 ? 0.7 : 0.2;
  };
  return Array.from({ length: HISTORY_DAYS + 1 }, (_, index) => HISTORY_DAYS - index)
    .flatMap((daysAgo) => [
      ...(random.chance(probabilityOf(daysAgo)) ? [daysAgo] : []),
      ...(daysAgo < 7 && random.chance(0.4) ? [daysAgo] : []),
    ]);
}

function statusFor(daysAgo, random) {
  if (daysAgo === 0) return 'pending';
  if (daysAgo <= 2 && random.chance(0.4)) return daysAgo === 1 ? 'processing' : 'shipping';
  return random.chance(0.12) ? 'cancelled' : 'delivered';
}

function orderTime(daysAgo, now, random) {
  if (daysAgo === 0) return now - Math.floor((5 + random.next() * 25) * MINUTE_MS);
  const todayStart = Math.floor((now + VN_OFFSET_MS) / DAY_MS) * DAY_MS - VN_OFFSET_MS;
  return todayStart - daysAgo * DAY_MS + Math.floor((8 + random.next() * 13) * HOUR_MS); // 8 đến 21 giờ
}

// Giá lấy từ CSDL bằng đúng hàm tính tiền của cửa hàng
function quoteFor(customer, products, random) {
  const items = Array.from({ length: random.chance(0.3) ? 2 : 1 }, () => {
    const product = random.pickPopular(products);
    const variant = random.pick(variantsOf(product));
    return { id: product.id, variantId: variant?.id, quantity: Number(product.gia_ban) < 1_000_000 && random.chance(0.4) ? 2 : 1 };
  });
  const plain = quoteOrder({ items, customerPhone: customer.phone });
  const code = random.chance(0.25) ? random.pick(VOUCHER_CODES) : '';
  const isUsable = code && evaluateVoucher({ code, subtotal: plain.subtotal, shippingFee: 0, customerPhone: customer.phone }).valid;
  return isUsable ? quoteOrder({ items, voucherCode: code, customerPhone: customer.phone }) : plain;
}

function insertOrders(now) {
  const random = createRandom(RANDOM_SEED);
  // Mã "p_..." là sản phẩm admin tự thêm lúc thử, không đưa vào đơn mẫu
  const products = db.prepare("SELECT * FROM san_pham WHERE trang_thai = 'active' AND gia_ban > 0 AND id NOT LIKE 'p\\_%' ESCAPE '\\'").all();
  if (products.length === 0) throw new Error('CSDL chưa có sản phẩm đang bán để tạo đơn mẫu.');
  const insert = db.prepare(`
    INSERT INTO don_hang (
      ma_don_hang, ten_khach_hang, so_dien_thoai, sdt_nguoi_nhan, dia_chi, ghi_chu, phuong_thuc_thanh_toan,
      danh_sach_san_pham, tam_tinh, phi_van_chuyen, tien_giam, tong_tien, trang_thai, ly_do_huy, ma_voucher, ma_nguoi_dung,
      da_thanh_toan, thoi_gian_thanh_toan, ngay_tao, da_tru_kho
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);
  const days = orderDays(random);
  days.forEach((daysAgo, index) => {
    const customer = random.pick(CUSTOMERS);
    const quote = quoteFor(customer, products, random);
    const status = statusFor(daysAgo, random);
    const createdAt = orderTime(daysAgo, now, random);
    const isPaidByQr = !['pending', 'cancelled'].includes(status) && random.chance(0.5);
    insert.run(
      `NET${String(index + 1).padStart(8, '0')}`, // đơn thật không bao giờ bắt đầu bằng số 0 nên không trùng
      customer.name, customer.phone, customer.phone, customer.address, DEMO_NOTE,
      isPaidByQr ? 'Chuyển khoản VietQR' : 'Thanh toán khi nhận hàng (COD)',
      JSON.stringify(quote.lines), quote.subtotal, quote.shippingFee, quote.discount, quote.total,
      statusLabelOf(status), status === 'cancelled' ? 'Khách hàng yêu cầu hủy' : null, quote.voucherCode, customer.id,
      isPaidByQr ? 1 : 0, isPaidByQr ? new Date(createdAt + 5 * MINUTE_MS).toISOString() : null, toSqlTime(createdAt),
    );
  });
  console.log(`Đã tạo ${CUSTOMERS.length} khách mẫu và ${days.length} đơn mẫu.`);
}

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--remove')) {
  console.error('Cách dùng: node tools/seed_demo_orders.mjs [--remove]');
  process.exit(1);
}

backupDatabase();
removeDemoData();
if (!args.includes('--remove')) {
  const now = Date.now();
  withTransaction(() => {
    insertCustomers(now);
    insertOrders(now);
  });
}
db.close();
