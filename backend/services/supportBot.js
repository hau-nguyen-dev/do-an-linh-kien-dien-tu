import { db, formatOrder, formatProduct, safeJsonParse } from '../config/db.js';
import { findOrder } from './orders.js';
import { formatVoucher, isExpired, isUsedUp, publicVoucher } from './vouchers.js';

const MAX_RECOMMENDED_PRODUCTS = 3;
const MAX_ORDERS_PREVIEW = 3;
const MIN_FAQ_MATCHES = 2; // số từ trùng tối thiểu để trả lời bằng câu hỏi thường gặp

export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();
}

const formatMoney = (amount) => `${(Number(amount) || 0).toLocaleString('vi-VN')}₫`;

const totalStockOf = (product) => {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  }
  return Number(product.stock) || 0;
};

const toChatProductCard = (p) => ({
  id: p.id,
  name: p.name,
  brand: p.brandLabel || p.brand,
  category: p.categoryLabel || p.category,
  price: p.price,
  originalPrice: p.originalPrice,
  img: p.img,
  specsShort: p.specsShort,
  stock: totalStockOf(p),
  link: `#/product/${p.id}`,
});

const toChatOrderCard = (order) => ({
  id: order.id,
  status: order.status,
  statusCode: order.statusCode,
  total: order.total,
  isPaid: order.isPaid,
  paymentMethodLabel: order.paymentMethodLabel,
  itemCount: Array.isArray(order.items) ? order.items.reduce((s, it) => s + (Number(it.quantity) || 1), 0) : 0,
  createdAt: order.createdAt,
  link: '#/orders',
});

const CATEGORY_PATTERNS = [
  { slug: 'phones', label: 'Điện thoại', words: ['dien thoai', 'smartphone', 'di dong', 'phone', 'iphone', 'galaxy s', 'redmi note', 'reno', 'xperia'] },
  { slug: 'laptops', label: 'Laptop', words: ['laptop', 'may tinh xach tay', 'macbook', 'galaxy book', 'redmi book', 'ultrabook', 'notebook'] },
  { slug: 'tablets', label: 'Máy tính bảng', words: ['may tinh bang', 'tablet', 'ipad', 'galaxy tab', 'xiaomi pad', 'oppo pad'] },
  { slug: 'audio', label: 'Âm thanh', words: ['tai nghe', 'loa', 'am thanh', 'audio', 'airpods', 'buds', 'wh-1000', 'enco', 'srs-xb', 'chong on'] },
  { slug: 'watches', label: 'Đồng hồ thông minh', words: ['dong ho', 'smartwatch', 'watch', 'apple watch', 'galaxy watch', 'redmi watch', 'watch x'] },
  { slug: 'accessories', label: 'Phụ kiện', words: ['phu kien', 'cu sac', 'cap sac', 'sac nhanh', 'pin du phong', 'airtag', 'supervooc', 'sac'] },
];

const BRAND_PATTERNS = [
  { slug: 'apple', label: 'Apple', words: ['apple', 'iphone', 'ipad', 'macbook', 'airpods', 'apple watch', 'airtag'] },
  { slug: 'samsung', label: 'Samsung', words: ['samsung', 'galaxy'] },
  { slug: 'xiaomi', label: 'Xiaomi', words: ['xiaomi', 'redmi'] },
  { slug: 'oppo', label: 'OPPO', words: ['oppo', 'reno', 'enco', 'supervooc'] },
  { slug: 'sony', label: 'Sony', words: ['sony', 'xperia', 'wh-1000', 'srs-xb'] },
];

// Cụm dài đứng trước để "galaxy watch" được bỏ trọn trước khi xét "galaxy"
const PRODUCT_WORDS = [...CATEGORY_PATTERNS, ...BRAND_PATTERNS]
  .flatMap((item) => item.words)
  .sort((a, b) => b.length - a.length);

const STOP_WORDS = new Set([
  'toi', 'minh', 'em', 'anh', 'chi', 'shop', 'cua', 'hang', 'net', 'tu', 'van', 'cho', 'voi', 'can', 'muon',
  'tim', 'mua', 'xem', 'co', 'khong', 'bao', 'nhieu', 'gia', 'nao', 'tot', 'nhat', 're', 'duoi', 'tren',
  'khoang', 'tam', 'den', 'toi', 'tr', 'trieu', 'cu', 'ngan', 'k', 'dong', 'vnd', 'san', 'pham', 'nao',
  'so', 'sanh', 'va', 'hay', 'hoac', 'giup', 'duoc', 'la', 'gi', 'nhung', 'cac', 'loai', 'mau',
]);

function loadActiveProducts() {
  const rows = db.prepare("SELECT * FROM san_pham WHERE trang_thai = 'active' ORDER BY diem_danh_gia DESC, so_luot_danh_gia DESC").all();
  return rows.map((row) => formatProduct(row, []));
}

function loadStoreSettings() {
  const rows = db.prepare('SELECT khoa, gia_tri FROM cai_dat_cua_hang').all();
  const map = {};
  for (const r of rows) {
    if (r.khoa === 'payment_qr_image') continue;
    map[r.khoa] = (r.khoa === 'showrooms' || r.khoa === 'usps') ? safeJsonParse(r.gia_tri, []) : r.gia_tri;
  }
  return map;
}

function loadActiveVouchers() {
  return db.prepare('SELECT * FROM ma_giam_gia').all()
    .map(formatVoucher)
    .filter((v) => !isExpired(v) && !isUsedUp(v))
    .map(publicVoucher);
}

function parseMoneyUnit(numText, unitText) {
  const value = Number(String(numText).replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  const u = normalizeText(unitText);
  if (u === 'k' || u === 'ngan' || u === 'nghin') return Math.round(value * 1000);
  return Math.round(value * 1_000_000);
}

function extractPriceRange(normText) {
  const rangeMatch = normText.match(/(?:tu\s*)?(\d+(?:[.,]\d+)?)\s*(tr|trieu|cu|m)?\s*(?:den|-|toi)\s*(\d+(?:[.,]\d+)?)\s*(tr|trieu|cu|m|k|ngan|nghin)/);
  if (rangeMatch) {
    const low = parseMoneyUnit(rangeMatch[1], rangeMatch[2] || rangeMatch[4]);
    const high = parseMoneyUnit(rangeMatch[3], rangeMatch[4]);
    if (low && high) return { min: Math.min(low, high), max: Math.max(low, high), label: `${formatMoney(Math.min(low, high))} – ${formatMoney(Math.max(low, high))}` };
  }

  const underMatch = normText.match(/(?:duoi|toi da|<=|nho hon|it hon|khong qua)\s*(\d+(?:[.,]\d+)?)\s*(tr|trieu|cu|m|k|ngan|nghin)/);
  if (underMatch) {
    const max = parseMoneyUnit(underMatch[1], underMatch[2]);
    if (max) return { min: 0, max, label: `dưới ${formatMoney(max)}` };
  }

  const overMatch = normText.match(/(?:tren|tu|>=|lon hon|it nhat)\s*(\d+(?:[.,]\d+)?)\s*(tr|trieu|cu|m|k|ngan|nghin)/);
  if (overMatch) {
    const min = parseMoneyUnit(overMatch[1], overMatch[2]);
    if (min) return { min, max: Infinity, label: `từ ${formatMoney(min)}` };
  }

  const approxMatch = normText.match(/(?:tam|khoang|ngan sach|quanh|muc)\s*(\d+(?:[.,]\d+)?)\s*(tr|trieu|cu|m|k|ngan|nghin)/);
  if (approxMatch) {
    const center = parseMoneyUnit(approxMatch[1], approxMatch[2]);
    if (center) {
      return { min: Math.round(center * 0.7), max: Math.round(center * 1.25), label: `khoảng ${formatMoney(center)}` };
    }
  }
  return null;
}

function extractMatchedTerms(normText, patterns) {
  return patterns.filter((item) => item.words.some((w) => normText.includes(w)));
}

function tokenizeQuery(normText) {
  return normText
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

/** Bỏ tên danh mục và hãng để "tư vấn điện thoại" không khớp nhầm câu hỏi thường gặp có nhắc "điện thoại". */
const removeProductWords = (normText) => PRODUCT_WORDS.reduce((text, word) => text.replaceAll(word, ' '), normText);

function scoreProduct(product, { categories, brands, tokens, normText }) {
  const haystack = normalizeText([
    product.name,
    product.fullName,
    product.brand,
    product.brandLabel,
    product.category,
    product.categoryLabel,
    product.specsShort,
  ].join(' '));
  const nameNorm = normalizeText(product.name);
  let score = 0;

  if (categories.length > 0) {
    if (!categories.some((c) => c.slug === product.category)) return -1;
    score += 10;
  }
  if (brands.length > 0) {
    if (!brands.some((b) => b.slug === product.brand)) return -1;
    score += 10;
  }

  // Khớp trực tiếp cụm tên sản phẩm (ví dụ "iphone 17 pro", "galaxy s25", "wh-1000xm6")
  if (nameNorm && normText.includes(nameNorm)) {
    score += 40;
  }
  for (const token of tokens) {
    if (nameNorm.includes(token)) score += 6;
    else if (haystack.includes(token)) score += 3;
  }

  if (totalStockOf(product) > 0) score += 2;
  score += Number(product.rating || 0) * 0.5;
  return score;
}

function buildOrderReply(normText, rawText, customerPhone) {
  const codeMatch = rawText.match(/\b(NET\d{4,12})\b/i);
  if (!customerPhone) {
    return {
      intent: 'order_lookup',
      reply: 'Để bảo mật thông tin đơn hàng và địa chỉ nhận hàng, Anh/Chị vui lòng đăng nhập tài khoản đã đặt đơn. Sau khi đăng nhập, em sẽ kiểm tra trạng thái đơn ngay ạ.',
      requireLogin: true,
      quickReplies: ['Chính sách giao hàng', 'Chính sách đổi trả', 'Gặp nhân viên'],
    };
  }

  if (codeMatch) {
    const orderCode = codeMatch[1].toUpperCase();
    const row = findOrder(orderCode);
    if (!row || row.so_dien_thoai !== customerPhone) {
      return {
        intent: 'order_lookup',
        reply: `Em chưa tìm thấy đơn hàng ${orderCode} thuộc tài khoản của Anh/Chị. Anh/Chị kiểm tra lại mã đơn trong mục "Đơn hàng của tôi" hoặc kết nối nhân viên để được hỗ trợ đối soát nhé.`,
        suggestHandoff: true,
        quickReplies: ['Kiểm tra đơn gần nhất', 'Gặp nhân viên'],
      };
    }
    const order = formatOrder(row);
    const payStatus = order.isPaid ? 'Đã thanh toán' : 'Chưa thanh toán';
    return {
      intent: 'order_lookup',
      reply: `Thông tin đơn ${order.id}: Trạng thái hiện tại là "${order.status}" (${order.paymentMethodLabel} — ${payStatus}), tổng thanh toán ${formatMoney(order.total)}.`,
      orders: [toChatOrderCard(order)],
      quickReplies: ['Chính sách bảo hành', 'Gặp nhân viên'],
    };
  }

  const rows = db
    .prepare('SELECT * FROM don_hang WHERE so_dien_thoai = ? ORDER BY ngay_tao DESC, id DESC LIMIT ?')
    .all(customerPhone, MAX_ORDERS_PREVIEW);

  if (rows.length === 0) {
    return {
      intent: 'order_lookup',
      reply: 'Tài khoản của Anh/Chị hiện chưa có đơn hàng nào tại nét. Tech Store. Anh/Chị cần em gợi ý sản phẩm nổi bật hoặc mã giảm giá hôm nay không ạ?',
      quickReplies: ['Tư vấn điện thoại', 'Laptop dưới 25 triệu', 'Mã giảm giá hôm nay'],
    };
  }

  const orders = rows.map(formatOrder).map(toChatOrderCard);
  const latest = orders[0];
  return {
    intent: 'order_lookup',
    reply: `Anh/Chị đang có ${rows.length} đơn hàng gần đây. Đơn mới nhất ${latest.id} (${formatMoney(latest.total)}) đang ở trạng thái "${latest.status}". Anh/Chị có thể bấm vào thẻ bên dưới để xem chi tiết ạ.`,
    orders,
    quickReplies: ['Chính sách đổi trả', 'Mã giảm giá hôm nay', 'Gặp nhân viên'],
  };
}

function buildCompareReply(normText, products) {
  const tokens = tokenizeQuery(normText);
  const parts = normText.split(/\b(?:va|voi|hay|vs|&)\b/).map((s) => s.trim()).filter(Boolean);

  const picked = [];
  const usedIds = new Set();

  // Thử tìm 1 sản phẩm tốt nhất cho từng vế trước/sau chữ "và / với / vs"
  for (const part of parts.slice(0, 2)) {
    const partTokens = tokenizeQuery(part);
    const partBrands = extractMatchedTerms(part, BRAND_PATTERNS);
    const partCats = extractMatchedTerms(part, CATEGORY_PATTERNS);
    const ranked = products
      .filter((p) => !usedIds.has(p.id))
      .map((p) => ({ p, score: scoreProduct(p, { categories: partCats, brands: partBrands, tokens: partTokens, normText: part }) }))
      .filter((x) => x.score > 10 || partTokens.some((t) => normalizeText(x.p.name).includes(t)))
      .sort((a, b) => b.score - a.score);
    if (ranked[0]) {
      picked.push(ranked[0].p);
      usedIds.add(ranked[0].p.id);
    }
  }

  // Bù nếu câu viết liền không tách rõ 2 vế
  if (picked.length < 2) {
    const rankedAll = products
      .filter((p) => !usedIds.has(p.id))
      .map((p) => ({ p, score: scoreProduct(p, { categories: [], brands: [], tokens, normText }) }))
      .filter((x) => x.score > 8)
      .sort((a, b) => b.score - a.score);
    for (const item of rankedAll) {
      if (picked.length >= 2) break;
      picked.push(item.p);
      usedIds.add(item.p.id);
    }
  }

  if (picked.length < 2) {
    return {
      intent: 'compare_products',
      reply: 'Anh/Chị vui lòng nêu tên 2 sản phẩm cụ thể muốn so sánh (ví dụ: "So sánh iPhone 17 Pro và Galaxy S25 Ultra" hoặc "So sánh MacBook Air M4 và Galaxy Book5 Pro") để em đối chiếu chi tiết giá và thông số ạ.',
      quickReplies: ['So sánh iPhone 17 Pro và Galaxy S25 Ultra', 'So sánh AirPods Pro 3 và Sony WH-1000XM6'],
    };
  }

  const [a, b] = picked;
  const diff = Math.abs(a.price - b.price);
  const cheaper = a.price <= b.price ? a : b;
  const lines = [
    `Em gửi Anh/Chị bảng so sánh nhanh giữa ${a.name} và ${b.name}:`,
    `• Giá bán: ${a.name} (${formatMoney(a.price)}) vs ${b.name} (${formatMoney(b.price)})${diff > 0 ? ` — ${cheaper.name} tiết kiệm hơn ${formatMoney(diff)}` : ' — cùng tầm giá'}.`,
    `• Điểm nổi bật: ${a.name} (${a.specsShort || a.categoryLabel}) | ${b.name} (${b.specsShort || b.categoryLabel}).`,
    `• Tồn kho: ${a.name} (${totalStockOf(a) > 0 ? `còn ${totalStockOf(a)} máy` : 'tạm hết'}) | ${b.name} (${totalStockOf(b) > 0 ? `còn ${totalStockOf(b)} máy` : 'tạm hết'}).`,
  ];

  return {
    intent: 'compare_products',
    reply: lines.join('\n'),
    products: [toChatProductCard(a), toChatProductCard(b)],
    quickReplies: ['Mã giảm giá hôm nay', 'Chính sách bảo hành', 'Gặp nhân viên'],
  };
}

function buildVoucherReply() {
  const active = loadActiveVouchers();
  if (active.length === 0) {
    return {
      intent: 'vouchers',
      reply: 'Hiện tại cửa hàng đang cập nhật đợt mã ưu đãi mới. Anh/Chị có thể theo dõi tại bước Giỏ hàng hoặc liên hệ nhân viên để nhận ưu đãi riêng ạ.',
      quickReplies: ['Tư vấn điện thoại', 'Gặp nhân viên'],
    };
  }
  const lines = active.slice(0, 4).map((v) => {
    const minTxt = v.minOrder > 0 ? ` (đơn từ ${formatMoney(v.minOrder)})` : '';
    const expTxt = v.expiresAt ? ` — HSD: ${v.expiresAt}` : '';
    return `• ${v.code}: ${v.desc || 'Ưu đãi đơn hàng'}${minTxt}${expTxt}`;
  });
  return {
    intent: 'vouchers',
    reply: `Hiện nét. Tech Store đang áp dụng ${active.length} mã ưu đãi còn hiệu lực:\n${lines.join('\n')}\nAnh/Chị bấm sao chép mã bên dưới và nhập tại Giỏ hàng / Thanh toán nhé.`,
    vouchers: active.slice(0, 4),
    quickReplies: ['Tư vấn điện thoại', 'Laptop dưới 25 triệu', 'Kiểm tra đơn hàng'],
  };
}

function buildPolicyReply(normText, settings) {
  const hotline = settings.hotline || '1900 6688';
  const email = settings.email || 'cskh@netstore.vn';
  const hours = settings.hours || '08:30 - 21:30 (Thứ 2 - Chủ nhật)';
  const showrooms = Array.isArray(settings.showrooms) ? settings.showrooms : [];

  if (/\b(dia chi|showroom|cua hang|chi nhanh|o dau|gio mo cua|may gio|hotline|lien he|email)\b/.test(normText)) {
    const srText = showrooms.length > 0
      ? showrooms.map((s) => `• ${s.name}: ${s.address}${s.hours ? ` (${s.hours})` : ''}`).join('\n')
      : '• Hệ thống Showroom nét. Tech Store tại Hà Nội, Huế và TP.HCM';
    return {
      intent: 'policy',
      reply: `Thông tin liên hệ & hệ thống cửa hàng nét. Tech Store:\n${srText}\n• Hotline CSKH: ${hotline} (${hours})\n• Email: ${email}`,
      quickReplies: ['Chính sách bảo hành', 'Giao hàng & Thanh toán', 'Gặp nhân viên'],
    };
  }

  if (/\b(bao hanh|chinh hang|sua chua)\b/.test(normText)) {
    return {
      intent: 'policy',
      reply: 'Tất cả sản phẩm tại nét. đều là hàng chính hãng 100%, có hóa đơn VAT và bảo hành 12 tháng từ ngày nhận hàng tại Trung tâm ủy quyền hãng (Apple AASP, Samsung, Xiaomi, Sony) trên toàn quốc hoặc tại cửa hàng nét. (Không áp dụng cho máy rơi vỡ, vào nước hoặc đã tháo sửa ngoài).',
      quickReplies: ['Chính sách đổi trả 30 ngày', 'Tìm showroom gần nhất', 'Gặp nhân viên'],
    };
  }

  if (/\b(doi tra|1 doi 1|loi|hoan tien)\b/.test(normText)) {
    return {
      intent: 'policy',
      reply: 'nét. áp dụng chính sách 1 đổi 1 trong 30 ngày đầu nếu thiết bị phát sinh lỗi phần cứng từ nhà sản xuất: đổi ngay thân máy mới cùng mẫu và màu, không thu thêm phí. Anh/Chị vui lòng giữ mã đơn hàng, hộp và đầy đủ phụ kiện đi kèm ạ.',
      quickReplies: ['Chính sách bảo hành', 'Kiểm tra đơn hàng', 'Gặp nhân viên'],
    };
  }

  if (/\b(thu cu|doi moi|trade in|len doi)\b/.test(normText)) {
    return {
      intent: 'policy',
      reply: 'Chương trình Thu cũ đổi mới (Trade-in) tại nét. kiểm tra máy trong khoảng 15 phút tại cửa hàng, báo giá minh bạch và trợ giá lên đến 4.000.000₫ trừ thẳng vào sản phẩm mới ạ.',
      quickReplies: ['Tìm showroom gần nhất', 'Tư vấn điện thoại', 'Gặp nhân viên'],
    };
  }

  if (/\b(tra gop|the tin dung|quet the|visa|mastercard)\b/.test(normText)) {
    return {
      intent: 'policy',
      reply: 'Hiện tại cửa hàng hỗ trợ 2 hình thức thanh toán trực tiếp là Tiền mặt khi nhận hàng (COD) và Chuyển khoản mã QR (VietQR / payOS), chưa áp dụng trả góp hay thanh toán qua thẻ ngân hàng trên web ạ.',
      quickReplies: ['Mã giảm giá hôm nay', 'Chính sách giao hàng', 'Gặp nhân viên'],
    };
  }

  if (/\b(thanh toan|cod|vietqr|qr|chuyen khoan|giao hang|ship|van chuyen|hoa toc|2h|huy don)\b/.test(normText)) {
    return {
      intent: 'policy',
      reply: 'Về giao hàng & thanh toán tại nét.:\n• Giao hàng: Giao tiêu chuẩn miễn phí, giao nhanh 2 giờ nội thành phí 30.000₫ (chọn ở bước thanh toán).\n• Thanh toán: Hỗ trợ Tiền mặt khi nhận hàng (COD) và Chuyển khoản qua mã QR (VietQR / payOS).\n• Hủy đơn: Anh/Chị có thể tự hủy trong mục "Đơn hàng của tôi" khi cửa hàng chưa xử lý và đơn chưa thanh toán.',
      quickReplies: ['Kiểm tra đơn hàng', 'Mã giảm giá hôm nay', 'Gặp nhân viên'],
    };
  }

  // Fallback khớp bảng cau_hoi_thuong_gap trong SQLite
  const faqs = db.prepare('SELECT cau_hoi, cau_tra_loi FROM cau_hoi_thuong_gap ORDER BY thu_tu ASC').all();
  const tokens = [...new Set(tokenizeQuery(removeProductWords(normText)))];
  const matchedFaq = faqs.find((f) => {
    const faqWords = new Set(normalizeText(`${f.cau_hoi} ${f.cau_tra_loi}`).split(/[^a-z0-9-]+/));
    return tokens.filter((t) => faqWords.has(t)).length >= MIN_FAQ_MATCHES;
  });
  if (matchedFaq) {
    return {
      intent: 'policy',
      reply: `${matchedFaq.cau_hoi}\n${matchedFaq.cau_tra_loi}`,
      quickReplies: ['Chính sách bảo hành', 'Tìm showroom gần nhất', 'Gặp nhân viên'],
    };
  }

  return null;
}

function buildProductAdviceReply(normText, products) {
  const categories = extractMatchedTerms(normText, CATEGORY_PATTERNS);
  const brands = extractMatchedTerms(normText, BRAND_PATTERNS);
  const priceRange = extractPriceRange(normText);
  const tokens = tokenizeQuery(normText);

  const wantsCheap = /\b(gia re|sinh vien|tiet kiem|re nhat|binh dan|pho thong)\b/.test(normText);
  const wantsFlagship = /\b(cao cap|flagship|tot nhat|manh nhat|xin nhat|pro max|ultra)\b/.test(normText);
  const hasProductSignal = categories.length > 0 || brands.length > 0 || Boolean(priceRange) || wantsCheap || wantsFlagship;

  const scored = products
    .map((p) => ({
      product: p,
      score: scoreProduct(p, { categories, brands, tokens, normText }),
      inStock: totalStockOf(p) > 0,
    }))
    .filter((x) => {
      if (x.score < 0) return false;
      if (priceRange) {
        return x.product.price >= priceRange.min && x.product.price <= priceRange.max;
      }
      return hasProductSignal ? x.score >= 2 : x.score >= 8;
    });

  scored.sort((a, b) => {
    if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
    if (wantsCheap && a.product.price !== b.product.price) return a.product.price - b.product.price;
    if (wantsFlagship && a.product.price !== b.product.price) return b.product.price - a.product.price;
    if (b.score !== a.score) return b.score - a.score;
    return a.product.price - b.product.price;
  });

  if (scored.length > 0) {
    const picks = scored.slice(0, MAX_RECOMMENDED_PRODUCTS).map((x) => x.product);
    const scopeParts = [];
    if (categories.length) scopeParts.push(categories.map((c) => c.label.toLowerCase()).join(', '));
    if (brands.length) scopeParts.push(`hãng ${brands.map((b) => b.label).join(', ')}`);
    if (priceRange) scopeParts.push(`tầm giá ${priceRange.label}`);
    const scopeDesc = scopeParts.length > 0 ? `theo tiêu chí ${scopeParts.join(' • ')}` : 'phù hợp với nhu cầu của Anh/Chị';

    return {
      intent: 'product_advice',
      reply: `Em gợi ý ${picks.length} sản phẩm ${scopeDesc} hiện đang có tại nét. Tech Store. Anh/Chị có thể bấm "Xem chi tiết" hoặc "Thêm giỏ" trực tiếp trên thẻ bên dưới ạ:`,
      products: picks.map(toChatProductCard),
      quickReplies: picks.length >= 2
        ? [`So sánh ${picks[0].name} và ${picks[1].name}`, 'Mã giảm giá hôm nay', 'Chính sách bảo hành']
        : ['Mã giảm giá hôm nay', 'Chính sách giao hàng', 'Gặp nhân viên'],
    };
  }

  // Khi lọc theo danh mục/giá không có mẫu khớp sát (VD: laptop dưới 5 triệu), gợi ý mẫu gần tầm giá nhất
  if (categories.length > 0 || brands.length > 0) {
    const fallbackPool = products
      .filter((p) => (categories.length === 0 || categories.some((c) => c.slug === p.category))
        && (brands.length === 0 || brands.some((b) => b.slug === p.brand))
        && totalStockOf(p) > 0)
      .sort((a, b) => a.price - b.price);

    if (fallbackPool.length > 0) {
      const closest = fallbackPool.slice(0, 2);
      return {
        intent: 'product_advice',
        reply: `Hiện nét. chưa có sản phẩm khớp đúng tầm giá ${priceRange ? priceRange.label : 'Anh/Chị tìm'}, tuy nhiên dòng có mức giá tốt nhất trong nhóm này là ${closest[0].name} (${formatMoney(closest[0].price)}). Anh/Chị tham khảo thêm bên dưới hoặc nhắn nhân viên tư vấn thêm nhé.`,
        products: closest.map(toChatProductCard),
        suggestHandoff: true,
        quickReplies: ['Mã giảm giá hôm nay', 'Gặp nhân viên'],
      };
    }
  }

  return null;
}

export function answerCustomerMessage(rawMessage, { customerPhone = null } = {}) {
  const rawText = String(rawMessage || '').trim();
  const normText = normalizeText(rawText);
  const settings = loadStoreSettings();

  if (!normText) {
    return {
      intent: 'greeting',
      reply: 'Em chào Anh/Chị! Em là trợ lý CSKH nét. Care. Em có thể giúp Anh/Chị tư vấn sản phẩm, so sánh cấu hình, kiểm tra đơn hàng hoặc cập nhật mã giảm giá hôm nay ạ.',
      quickReplies: ['Tư vấn điện thoại', 'Laptop dưới 25 triệu', 'Mã giảm giá hôm nay', 'Kiểm tra đơn hàng'],
    };
  }

  if (/^(xin chao|chao|chao shop|chao ad|chao em|hello|hi|alo|hey)\b/.test(normText) && normText.length <= 32) {
    return {
      intent: 'greeting',
      reply: 'Em chào Anh/Chị! Em là trợ lý nét. Care, rất vui được hỗ trợ Anh/Chị hôm nay. Anh/Chị đang quan tâm dòng máy nào, cần tra đơn hàng hay hỏi về chính sách bảo hành ạ?',
      quickReplies: ['Tư vấn điện thoại', 'Laptop dưới 25 triệu', 'Mã giảm giá hôm nay', 'Kiểm tra đơn hàng'],
    };
  }

  if (/^(cam on|thanks|thank you|ok|oke|tot qua|tuyet voi|da hieu)/.test(normText) && normText.length <= 35) {
    return {
      intent: 'thanks',
      reply: 'Dạ không có gì ạ! Nếu Anh/Chị cần thêm thông tin về sản phẩm, mã ưu đãi hoặc kết nối nhân viên hỗ trợ, cứ nhắn cho em bất cứ lúc nào nhé.',
      quickReplies: ['Tư vấn điện thoại', 'Mã giảm giá hôm nay', 'Gặp nhân viên'],
    };
  }

  // 1. Yêu cầu gặp nhân viên / khiếu nại
  if (/\b(gap nhan vien|tu van vien|nhan vien|nguoi that|khieu nai|phan anh|goi lai|ho tro truc tiep)\b/.test(normText)) {
    const hotline = settings.hotline || '1900 6688';
    return {
      intent: 'human_handoff',
      reply: `Em đã sẵn sàng chuyển yêu cầu của Anh/Chị tới bộ phận CSKH. Anh/Chị điền nhanh số điện thoại và nội dung bên dưới để nhân viên gọi lại ngay, hoặc liên hệ Hotline ${hotline} ạ.`,
      suggestHandoff: true,
      quickReplies: ['Chính sách bảo hành', 'Tìm showroom gần nhất'],
    };
  }

  // 2. Tra cứu đơn hàng (có mã NET... hoặc từ khóa đơn hàng)
  if (/\bNET\d{4,12}\b/i.test(rawText) || /\b(don hang|kiem tra don|tra don|tra cuu don|don cua toi|giao toi dau|trang thai don|tinh trang don)\b/.test(normText)) {
    return buildOrderReply(normText, rawText, customerPhone);
  }

  const products = loadActiveProducts();

  // 3. So sánh sản phẩm
  if (/\b(so sanh|khac gi|khac nhau|nen chon .* hay|chon .* hay)\b/.test(normText)) {
    return buildCompareReply(normText, products);
  }

  // 4. Mã giảm giá / Voucher (trừ khi khách đang hỏi sản phẩm giảm giá cụ thể)
  const hasCategoryOrBrand = extractMatchedTerms(normText, CATEGORY_PATTERNS).length > 0
    || extractMatchedTerms(normText, BRAND_PATTERNS).length > 0;
  if (/\b(voucher|ma giam|freeship|netnew|netvip)\b/.test(normText)
    || (!hasCategoryOrBrand && /\b(giam gia|khuyen mai|uu dai)\b/.test(normText))) {
    return buildVoucherReply();
  }

  // 5. Chính sách, cửa hàng, thanh toán, bảo hành
  const policyHit = buildPolicyReply(normText, settings);
  if (policyHit) return policyHit;

  // 6. Tư vấn sản phẩm theo danh mục / hãng / ngân sách / từ khóa
  const adviceHit = buildProductAdviceReply(normText, products);
  if (adviceHit) return adviceHit;

  // 7. Fallback lịch sự
  return {
    intent: 'fallback',
    reply: 'Xin lỗi Anh/Chị, em chưa hiểu rõ câu hỏi này để trả lời chính xác nhất. Anh/Chị có thể chọn nhanh chủ đề gợi ý bên dưới, nhập tên sản phẩm/mức giá (VD: "Laptop dưới 25 triệu"), hoặc gửi tin nhắn trực tiếp cho nhân viên CSKH hỗ trợ ạ.',
    suggestHandoff: true,
    quickReplies: ['Tư vấn điện thoại', 'Mã giảm giá hôm nay', 'Chính sách bảo hành', 'Kiểm tra đơn hàng'],
  };
}
