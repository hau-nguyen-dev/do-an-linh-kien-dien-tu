// Đưa CSDL về dữ liệu mẫu ban đầu: giữ bản cũ làm bản sao lưu rồi chép lại từ seed.sqlite.
// Dừng server trước khi chạy: npm run db:init
import './config/env.js';
import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(backendDir, 'database.sqlite');
const seedPath = path.join(backendDir, 'seed.sqlite');
const LOCKED_ERROR_CODES = new Set(['EBUSY', 'EPERM', 'EACCES']);

try {
  if (existsSync(dbPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${dbPath.replace(/\.sqlite$/, '')}.truoc-reset-${stamp}.sqlite`;
    renameSync(dbPath, backupPath);
    console.log(`Đã sao lưu dữ liệu cũ: ${backupPath}`);
  }
  mkdirSync(path.dirname(dbPath), { recursive: true });
  copyFileSync(seedPath, dbPath);
  console.log(`Đã đưa ${dbPath} về dữ liệu mẫu. Khởi động lại server để dùng.`);
} catch (err) {
  const hint = LOCKED_ERROR_CODES.has(err.code) ? ' Hãy dừng server rồi chạy lại.' : '';
  console.error(`Không reset được CSDL: ${err.message}.${hint}`);
  process.exitCode = 1;
}
