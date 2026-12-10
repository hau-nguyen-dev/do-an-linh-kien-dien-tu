import { Router } from 'express';
import { db } from '../config/db.js';

const router = Router();

function formatBanner(b) {
  if (!b) return null;
  return {
    id: b.id,
    tag: b.the_phu || '',
    thePhu: b.the_phu || '',
    title: b.tieu_de || '',
    tieuDe: b.tieu_de || '',
    description: b.mo_ta || '',
    moTa: b.mo_ta || '',
    buttonText: b.chu_tren_nut || '',
    chuTrenNut: b.chu_tren_nut || '',
    buttonLink: b.lien_ket_nut || '',
    lienKetNut: b.lien_ket_nut || '',
    priceText: b.chu_gia || '',
    chuGia: b.chu_gia || '',
    img: b.hinh_anh || '',
    hinhAnh: b.hinh_anh || '',
    isActive: Boolean(b.dang_hien_thi),
    dangHienThi: Boolean(b.dang_hien_thi),
    position: b.vi_tri || 'promo',
    viTri: b.vi_tri || 'promo',
    sortOrder: Number(b.thu_tu ?? 0),
    thuTu: Number(b.thu_tu ?? 0),
  };
}

function parseBoolFlag(b) {
  if (b.dangHienThi !== undefined) return b.dangHienThi ? 1 : 0;
  if (b.isActive !== undefined) return b.isActive ? 1 : 0;
  return null;
}

// GET /api/banners
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM banner ORDER BY COALESCE(thu_tu, 0) ASC, id ASC').all();
  res.json(rows.map(formatBanner));
});

// POST /api/banners (Admin tạo slide mới)
router.post('/', (req, res) => {
  const b = req.body || {};
  const title = String(b.tieuDe ?? b.title ?? '').trim();
  const img = String(b.hinhAnh ?? b.img ?? '').trim();
  if (!title || !img) {
    return res.status(400).json({ error: 'Cần nhập tiêu đề và hình ảnh cho banner.' });
  }

  const position = String(b.viTri ?? b.position ?? 'hero_slide').trim() || 'hero_slide';
  const id = String(b.id || `hero_${Date.now()}`).trim();
  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(thu_tu), 0) AS maxOrder FROM banner WHERE vi_tri = ?')
    .get(position);
  const sortOrder = b.thuTu ?? b.sortOrder ?? (Number(maxOrderRow?.maxOrder || 0) + 1);
  const isActive = parseBoolFlag(b) ?? 1;

  db.prepare(`
    INSERT INTO banner (
      id, the_phu, tieu_de, mo_ta, chu_tren_nut, lien_ket_nut, chu_gia, hinh_anh, dang_hien_thi, vi_tri, thu_tu, ngay_cap_nhat
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(
    id,
    String(b.thePhu ?? b.tag ?? '').trim(),
    title,
    String(b.moTa ?? b.description ?? '').trim(),
    String(b.chuTrenNut ?? b.buttonText ?? 'Xem ngay').trim(),
    String(b.lienKetNut ?? b.buttonLink ?? '#/category/all').trim(),
    String(b.chuGia ?? b.priceText ?? '').trim(),
    img,
    isActive,
    position,
    Number(sortOrder) || 0
  );

  const created = db.prepare('SELECT * FROM banner WHERE id = ?').get(id);
  res.status(201).json(formatBanner(created));
});

// PUT /api/banners/:id
router.put('/:id', (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM banner WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Không tìm thấy banner.' });
  }

  const b = req.body || {};
  const sortOrder = b.thuTu ?? b.sortOrder ?? null;
  const position = b.viTri ?? b.position ?? null;

  db.prepare(`
    UPDATE banner SET
      the_phu = COALESCE(?, the_phu),
      tieu_de = COALESCE(?, tieu_de),
      mo_ta = COALESCE(?, mo_ta),
      chu_tren_nut = COALESCE(?, chu_tren_nut),
      lien_ket_nut = COALESCE(?, lien_ket_nut),
      chu_gia = COALESCE(?, chu_gia),
      hinh_anh = COALESCE(?, hinh_anh),
      dang_hien_thi = COALESCE(?, dang_hien_thi),
      vi_tri = COALESCE(?, vi_tri),
      thu_tu = COALESCE(?, thu_tu),
      ngay_cap_nhat = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    b.thePhu ?? b.tag ?? null,
    b.tieuDe ?? b.title ?? null,
    b.moTa ?? b.description ?? null,
    b.chuTrenNut ?? b.buttonText ?? null,
    b.lienKetNut ?? b.buttonLink ?? null,
    b.chuGia ?? b.priceText ?? null,
    b.hinhAnh ?? b.img ?? null,
    parseBoolFlag(b),
    position,
    sortOrder !== null ? Number(sortOrder) : null,
    id
  );

  const updated = db.prepare('SELECT * FROM banner WHERE id = ?').get(id);
  res.json(formatBanner(updated));
});

// DELETE /api/banners/:id (Chỉ xóa slide hero, giữ các banner khuyến mãi cố định)
router.delete('/:id', (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM banner WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Không tìm thấy banner.' });
  }
  if (existing.vi_tri === 'promo') {
    return res.status(400).json({ error: 'Không thể xóa banner khuyến mãi cố định.' });
  }
  db.prepare('DELETE FROM banner WHERE id = ?').run(id);
  res.json({ success: true, id });
});

export default router;
