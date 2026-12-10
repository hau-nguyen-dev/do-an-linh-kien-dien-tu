// Kiểm thử banner slide đầu trang chủ: migration CSDL, API thêm/sửa/xóa và phân quyền admin.
// Chạy: node --test tools/test_banners.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5066; // khác cổng của các file test khác vì npm test chạy song song
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN = { username: 'testadmin', password: 'Matkhau-Test-123' };

let server;
let tmpDir;
let dbFile;
let adminToken;

async function call(method, url, { body, token } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

before(async () => {
  tmpDir = mkdtempSync(path.join(tmpdir(), 'net-banners-'));
  dbFile = path.join(tmpDir, 'test.sqlite');
  copyFileSync(path.join(root, 'backend', 'seed.sqlite'), dbFile);
  server = spawn(process.execPath, [path.join(root, 'backend', 'server.js')], {
    env: {
      ...process.env,
      PAYOS_CLIENT_ID: '',
      PAYOS_API_KEY: '',
      PAYOS_CHECKSUM_KEY: '',
      PORT: String(PORT),
      DB_PATH: dbFile,
      ADMIN_USERNAME: ADMIN.username,
      ADMIN_PASSWORD: ADMIN.password,
      ADMIN_TOKEN_SECRET: 'test-secret',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) break;
    } catch {
      /* server chưa sẵn sàng */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  adminToken = (await call('POST', '/admin/login', { body: ADMIN })).data.token;
  assert.ok(adminToken);
});

after(async () => {
  if (server) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('banner migration: có đủ 5 slide hero theo thứ tự, hết link #/product/p1 và giữ 2 banner phụ', async () => {
  const res = await call('GET', '/banners');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.data));

  const heroSlides = res.data.filter((b) => b.position === 'hero_slide');
  assert.equal(heroSlides.length, 5);
  assert.deepEqual(
    heroSlides.map((s) => s.sortOrder),
    [1, 2, 3, 4, 5]
  );
  assert.equal(res.data.some((b) => b.id === 'hero' || b.buttonLink === '#/product/p1'), false);

  for (const slide of heroSlides) {
    assert.equal(slide.isActive, true);
    const imgPath = path.join(root, 'frontend', slide.img);
    assert.equal(existsSync(imgPath), true, `Thiếu file ảnh banner: ${imgPath}`);
  }

  const promos = res.data.filter((b) => b.position === 'promo');
  assert.equal(promos.length, 2);
});

test('banner CRUD: chỉ admin được thêm, sửa, xóa slide; không cho xóa banner phụ cố định', async () => {
  // Khách chưa đăng nhập bị chặn
  assert.equal((await call('POST', '/banners', { body: { title: 'Test', img: 'x.png' } })).status, 401);
  assert.equal((await call('DELETE', '/banners/hero_1')).status, 401);

  // Thiếu tiêu đề hoặc ảnh -> 400
  const bad = await call('POST', '/banners', { token: adminToken, body: { title: 'Thiếu ảnh' } });
  assert.equal(bad.status, 400);

  // Tạo slide mới
  const created = await call('POST', '/banners', {
    token: adminToken,
    body: {
      title: 'iPad Air M3 — Học tập & sáng tạo',
      buttonLink: '#/product/apple-ipad-air-11-m3',
      img: 'src/assets/img/banners/slide-macbook-air-m4.png',
      sortOrder: 6,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.position, 'hero_slide');
  assert.equal(created.data.isActive, true);
  assert.equal(created.data.sortOrder, 6);

  // Cập nhật ẩn/hiện & đường dẫn
  const updated = await call('PUT', `/banners/${created.data.id}`, {
    token: adminToken,
    body: { isActive: false, sortOrder: 10 },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.isActive, false);
  assert.equal(updated.data.sortOrder, 10);

  // Không cho xóa promo cố định
  const delPromo = await call('DELETE', '/banners/promo_tradein', { token: adminToken });
  assert.equal(delPromo.status, 400);

  // Xóa slide vừa tạo
  const deleted = await call('DELETE', `/banners/${created.data.id}`, { token: adminToken });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.success, true);

  // Sửa hoặc xóa ID không tồn tại -> 404
  assert.equal((await call('PUT', '/banners/khong_ton_tai', { token: adminToken, body: { title: 'x' } })).status, 404);
  assert.equal((await call('DELETE', '/banners/khong_ton_tai', { token: adminToken })).status, 404);
});
