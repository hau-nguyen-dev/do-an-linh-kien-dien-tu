// Kiểm thử gợi ý sản phẩm: thuật toán (thuần, không cần CSDL) và API /products/:id/recommendations.
// Chạy: node --test tools/test_recommendations.mjs  (dùng bản sao seed.sqlite trong thư mục tạm)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { rankCompanions, rankSimilar } from '../backend/services/recommender.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5072; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const PHONE = 'apple-iphone-17-pro';
const CHARGER = 'xiaomi-pin-du-phong-20000mah-22-5w';

let server;
let tmpDir;
let dbFile;

function withDb(fn) {
  const db = new DatabaseSync(dbFile);
  try { return fn(db); } finally { db.close(); }
}

async function recommend(productId) {
  const res = await fetch(`${BASE}/products/${productId}/recommendations`);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function insertOrder(db, { id, phone, items, status = 'Đã giao hàng' }) {
  db.prepare(`
    INSERT INTO don_hang (ma_don_hang, ten_khach_hang, so_dien_thoai, dia_chi, phuong_thuc_thanh_toan, danh_sach_san_pham, tam_tinh, tong_tien, trang_thai)
    VALUES (?, 'Khach', ?, 'Hue', 'COD', ?, 0, 0, ?)
  `).run(id, phone, JSON.stringify(items.map((item) => ({ id: item, quantity: 1, price: 1 }))), status);
}

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-recommend-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
      SMTP_USER: '', SMTP_PASS: '', RESEND_API_KEY: '',
      PORT: String(PORT), DB_PATH: dbFile,
      ADMIN_USERNAME: 'testadmin', ADMIN_PASSWORD: 'Matkhau-Test-123', ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* server chưa sẵn sàng */ }
    await new Promise((r) => setTimeout(r, 200));
  }
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited; // Windows giữ khóa file SQLite đến khi tiến trình thoát hẳn
  }
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

// ---------------------------------------------------------------- thuật toán

const product = (id, category, brand, price, specs = '') => ({ id, category, brand, price, specs });
const basket = (customer, ...items) => ({ customer, items });
const idsOf = (list) => list.map((item) => item.id);

test('tương tự: chỉ cùng danh mục, không gồm chính nó, giá và thông số gần nhất đứng đầu', () => {
  const target = product('a', 'phones', 'apple', 30_000_000, 'OLED 120Hz camera 48MP');
  const near = product('b', 'phones', 'samsung', 28_000_000, 'OLED 120Hz camera 200MP');
  const far = product('c', 'phones', 'sony', 5_000_000, 'LCD 60Hz');
  const laptop = product('d', 'laptops', 'apple', 30_000_000, 'OLED 120Hz camera 48MP');
  assert.deepEqual(idsOf(rankSimilar(target, [far, laptop, target, near])), ['b', 'c']);
});

test('tương tự: giá và thông số như nhau thì ưu tiên cùng thương hiệu', () => {
  const target = product('a', 'audio', 'sony', 1_000_000, 'chống ồn');
  const other = product('b', 'audio', 'oppo', 1_000_000, 'chống ồn');
  const sameBrand = product('c', 'audio', 'sony', 1_000_000, 'chống ồn');
  assert.deepEqual(idsOf(rankSimilar(target, [other, sameBrand])), ['c', 'b']);
});

test('tương tự: sản phẩm giá 0 hoặc thiếu thông số không gây lỗi hay NaN', () => {
  const ranked = rankSimilar(product('a', 'audio', 'sony', 0), [product('b', 'audio', 'oppo', 0), product('c', 'audio', 'sony', 5)]);
  assert.equal(ranked.length, 2);
  assert.ok(ranked.every((item) => Number.isFinite(item.score)));
});

const SHOP = [
  product('phone', 'phones', 'apple', 100),
  product('case', 'accessories', 'apple', 5),
  product('buds', 'audio', 'sony', 10),
  product('laptop', 'laptops', 'apple', 200),
];

test('mua kèm: cặp được ít nhất 2 khách mua chung đứng đầu và ghi lý do từ đơn hàng', () => {
  const baskets = [basket('k1', 'phone', 'laptop'), basket('k2', 'phone', 'laptop'), basket('k3', 'phone', 'buds')];
  const [first, ...rest] = rankCompanions(SHOP[0], SHOP, baskets);
  assert.deepEqual([first.id, first.reason], ['laptop', 'orders']);
  assert.ok(rest.every((item) => item.reason === 'rules'));
});

test('mua kèm: một khách đặt lặp lại nhiều lần không đẩy được sản phẩm lên', () => {
  const baskets = Array.from({ length: 10 }, () => basket('k1', 'phone', 'laptop'));
  assert.ok(!idsOf(rankCompanions(SHOP[0], SHOP, baskets)).includes('laptop'));
});

test('mua kèm: hàng ai cũng mua không lấn át món thật sự đi cùng', () => {
  const baskets = [
    basket('k1', 'phone', 'case'), basket('k2', 'phone', 'case'),
    basket('k3', 'phone', 'buds'), basket('k4', 'phone', 'buds'),
    ...Array.from({ length: 20 }, (_, i) => basket(`x${i}`, 'buds')),
  ];
  assert.equal(rankCompanions(SHOP[0], SHOP, baskets)[0].id, 'case');
});

test('mua kèm: chưa có đơn thì dùng luật danh mục, cùng hãng trước, mỗi danh mục một món trước', () => {
  const shop = [
    ...SHOP,
    product('case-oppo', 'accessories', 'oppo', 5),
    product('phone-2', 'phones', 'apple', 90),
  ];
  const ranked = rankCompanions(shop[0], shop, []);
  assert.deepEqual(idsOf(ranked), ['case', 'buds', 'case-oppo']);
  assert.ok(ranked.every((item) => item.reason === 'rules'));
});

test('mua kèm: luật danh mục không ghép đồ Apple với máy hãng khác, hay đồng hồ hãng khác với iPhone', () => {
  const iphone = product('iphone', 'phones', 'apple', 100);
  const xperia = product('xperia', 'phones', 'sony', 100);
  const appleWatch = product('apple-watch', 'watches', 'apple', 20);
  const galaxyWatch = product('galaxy-watch', 'watches', 'samsung', 20);
  const sonyBuds = product('sony-buds', 'audio', 'sony', 10);
  const airTag = product('airtag', 'accessories', 'apple', 5);
  const shop = [iphone, xperia, appleWatch, galaxyWatch, sonyBuds, airTag];
  assert.deepEqual(idsOf(rankCompanions(xperia, shop, [])), ['sony-buds', 'galaxy-watch']);
  assert.deepEqual(idsOf(rankCompanions(iphone, shop, [])), ['airtag', 'sony-buds', 'apple-watch']);
});

// ---------------------------------------------------------------- API

test('API: trả tối đa 4 mã mỗi nhóm, không trùng nhau và không gồm chính sản phẩm', async () => {
  const { status, data } = await recommend(PHONE);
  assert.equal(status, 200);
  for (const list of [data.similar, data.companions]) {
    assert.ok(list.length > 0 && list.length <= 4);
    assert.equal(new Set(idsOf(list)).size, list.length);
    assert.ok(!idsOf(list).includes(PHONE));
  }
  assert.ok(idsOf(data.similar).includes('samsung-galaxy-s25-ultra'));
});

test('API: sản phẩm không tồn tại trả 404', async () => {
  assert.equal((await recommend('khong-ton-tai')).status, 404);
});

test('API: học từ đơn thật, bỏ qua đơn đã hủy, ẩn hàng ngừng bán và hết hàng', async () => {
  const find = async () => (await recommend(PHONE)).data.companions.find((item) => item.id === CHARGER);
  withDb((db) => {
    insertOrder(db, { id: 'T1', phone: '0900000001', items: [PHONE, CHARGER], status: 'Đã hủy' });
    insertOrder(db, { id: 'T2', phone: '0900000002', items: [PHONE, CHARGER], status: 'Đã hủy' });
  });
  assert.notEqual((await find())?.reason, 'orders', 'đơn hủy không được tính');

  withDb((db) => db.exec("UPDATE don_hang SET trang_thai = 'Đã giao hàng' WHERE ma_don_hang IN ('T1', 'T2')"));
  assert.equal((await recommend(PHONE)).data.companions[0].id, CHARGER);
  assert.equal((await find()).reason, 'orders');

  withDb((db) => db.prepare('UPDATE san_pham SET ton_kho = 0 WHERE id = ?').run(CHARGER));
  assert.equal(await find(), undefined, 'hết hàng thì không gợi ý');
  withDb((db) => db.prepare("UPDATE san_pham SET ton_kho = 5, trang_thai = 'hidden' WHERE id = ?").run(CHARGER));
  assert.equal(await find(), undefined, 'ngừng bán thì không gợi ý');
});

test('API: đơn hoặc thông số hỏng không làm mất gợi ý', async () => {
  withDb((db) => {
    ['null', '{}', '[null, {}]', 'khong phai json'].forEach((lines, index) => {
      insertOrder(db, { id: `HONG${index}`, phone: '0900000009', items: [] });
      db.prepare('UPDATE don_hang SET danh_sach_san_pham = ? WHERE ma_don_hang = ?').run(lines, `HONG${index}`);
    });
    db.prepare("UPDATE san_pham SET thong_so_ky_thuat = 'null' WHERE id = 'oppo-reno14-5g'").run();
  });
  const { status, data } = await recommend(PHONE);
  assert.equal(status, 200);
  assert.ok(data.similar.length > 0 && data.companions.length > 0);
});

test('API: không để lộ thông tin khách hàng', async () => {
  assert.equal(/09000000|customer|khach/i.test(JSON.stringify((await recommend(PHONE)).data)), false);
});
