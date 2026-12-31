// Kiểm thử hàm thuần của trang bán hàng và lệnh reset CSDL.
// Chạy: node --test tools/test_storefront_utils.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { FAQS } from '../frontend/src/data/faqs.js';
import { parseRoute } from '../frontend/src/utils/router.js';
import { matchesSearch, searchProducts } from '../frontend/src/utils/search.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('đường dẫn: tách từ khóa và bộ lọc khỏi danh mục', () => {
  assert.deepEqual(parseRoute('#/category/phones'), { page: 'category', categorySlug: 'phones', searchQuery: '', filter: '' });
  assert.equal(parseRoute(`#/category/all?q=${encodeURIComponent('tai nghe & loa')}`).searchQuery, 'tai nghe & loa');
  assert.equal(parseRoute('#/category/all?q=iphone').categorySlug, 'all');
  assert.equal(parseRoute('#/category/all?filter=discount').filter, 'discount');
  assert.deepEqual(parseRoute('#/wishlist'), { page: 'wishlist' });
  assert.deepEqual(parseRoute('#/policy/bao-hanh'), { page: 'policy', policySlug: 'bao-hanh' });
  assert.deepEqual(parseRoute(''), { page: 'home' });
});

test('tìm kiếm: không phân biệt hoa thường, dấu tiếng Việt và thứ tự từ', () => {
  const product = { name: 'iPhone 17 Pro', brand: 'apple', brandLabel: 'Apple', categoryLabel: 'Điện thoại', specsShort: 'Chip A19' };
  for (const query of ['iphone', 'IPHONE 17', 'pro iphone', 'điện thoại', 'dien thoai apple', 'a19', '  ']) {
    assert.equal(matchesSearch(product, query), true, query);
  }
  assert.equal(matchesSearch(product, 'samsung'), false);
  assert.equal(matchesSearch({ name: 'Cáp sạc' }, 'cap sac'), true);
});

test('tìm kiếm: khớp cả tên đầy đủ, sản phẩm chỉ khớp ở thông số thì xếp sau', () => {
  const phone = { id: 'xperia', name: 'Sony Xperia 10 VI', categoryLabel: 'Điện thoại', specsShort: 'Jack tai nghe 3.5mm' };
  const headphone = { id: 'xm6', name: 'Sony WH-1000XM6', fullName: 'Tai nghe chống ồn Sony WH-1000XM6', categoryLabel: 'Âm thanh' };
  const laptop = { id: 'mac', name: 'MacBook Air', categoryLabel: 'Laptop' };
  const products = [phone, laptop, headphone];
  const idsOf = (query) => searchProducts(products, query).map((p) => p.id);
  assert.deepEqual(idsOf('tai nghe'), ['xm6', 'xperia']);
  assert.deepEqual(idsOf('tai nghe chống ồn'), ['xm6']);
  assert.deepEqual(idsOf('samsung'), []);
  assert.deepEqual(products.map((p) => p.id), ['xperia', 'mac', 'xm6'], 'không đổi thứ tự mảng gốc');
});

test('CSDL mẫu: câu hỏi thường gặp khớp bản dự phòng của giao diện, không còn đánh giá mồ côi', () => {
  const db = new DatabaseSync(path.join(root, 'backend', 'seed.sqlite'), { readOnly: true });
  try {
    const seedFaqs = db.prepare('SELECT cau_hoi AS q, cau_tra_loi AS a FROM cau_hoi_thuong_gap ORDER BY thu_tu').all();
    assert.deepEqual(seedFaqs.map((faq) => ({ ...faq })), FAQS);
    assert.match(FAQS[2].a, /30\.000₫/); // khớp SHIPPING_FEES trong orderPricing.js
    const orphans = db.prepare('SELECT COUNT(*) AS n FROM danh_gia WHERE ma_san_pham NOT IN (SELECT id FROM san_pham)').get().n;
    assert.equal(orphans, 0);
  } finally {
    db.close();
  }
});

test('CSDL không đúng cấu trúc: server dừng và chỉ cách sửa', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'net-old-db-'));
  const dbFile = path.join(dir, 'old.sqlite');
  const db = new DatabaseSync(dbFile);
  db.exec('CREATE TABLE products (id INTEGER)');
  db.close();
  try {
    const run = spawnSync(process.execPath, [path.join(root, 'backend', 'server.js')], {
      env: { ...process.env, DB_PATH: dbFile, PORT: '5064' }, encoding: 'utf8', timeout: 10_000,
    });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /npm run db:init/);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test('reset CSDL: dựng lại từ bản mẫu và sao lưu dữ liệu cũ', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'net-reset-'));
  const dbFile = path.join(dir, 'shop.sqlite');
  const reset = () => spawnSync(process.execPath, [path.join(root, 'backend', 'init_db.js')], {
    env: { ...process.env, DB_PATH: dbFile }, encoding: 'utf8',
  });
  const count = (file, sql) => {
    const db = new DatabaseSync(file, { readOnly: true });
    try { return db.prepare(sql).get().n; } finally { db.close(); }
  };
  try {
    assert.equal(reset().status, 0);
    assert.ok(count(dbFile, 'SELECT COUNT(*) AS n FROM san_pham') > 0);

    const db = new DatabaseSync(dbFile);
    db.exec("DELETE FROM san_pham; CREATE TABLE danh_dau (id INTEGER)");
    db.close();
    const second = reset();
    assert.equal(second.status, 0, second.stderr);
    assert.ok(count(dbFile, 'SELECT COUNT(*) AS n FROM san_pham') > 0);

    const backups = readdirSync(dir).filter((name) => name !== 'shop.sqlite');
    assert.equal(backups.length, 1);
    assert.equal(count(path.join(dir, backups[0]), "SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'danh_dau'"), 1);
    assert.ok(existsSync(dbFile));
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
