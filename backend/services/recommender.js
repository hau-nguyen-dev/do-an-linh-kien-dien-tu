// Thuật toán gợi ý sản phẩm: hàm thuần, không đọc CSDL, để kiểm thử và đo đạc độc lập.
//   Sản phẩm: { id, category, brand, price, specs }     Giỏ hàng: { customer, items: [mã sản phẩm] }

export const MAX_SUGGESTIONS = 4;

// Trọng số của điểm tương tự (tổng bằng 1)
const PRICE_WEIGHT = 0.4;
const SPECS_WEIGHT = 0.4;
const BRAND_WEIGHT = 0.2;

// Một cặp phải được ít nhất chừng này khách khác nhau mua chung thì mới tin là thói quen,
// nhờ vậy một người đặt lặp lại nhiều đơn không đẩy được sản phẩm lên.
const MIN_CUSTOMERS_PER_PAIR = 2;

// Danh mục đi kèm, dùng khi chưa đủ dữ liệu đơn hàng
const COMPANION_CATEGORIES = {
  phones: ['accessories', 'audio', 'watches'],
  laptops: ['accessories', 'audio'],
  tablets: ['accessories', 'audio'],
  watches: ['accessories', 'audio'],
  audio: ['accessories'],
  accessories: ['audio', 'watches'],
};

// ---------------------------------------------------------------- sản phẩm tương tự

function tokenize(text) {
  const plain = String(text || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  return plain.match(/[a-z0-9]+/g) || [];
}

function countBy(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return counts;
}

/** Vector TF-IDF của từng văn bản: từ xuất hiện ở mọi sản phẩm gần như không có trọng lượng. */
function tfIdfVectors(texts) {
  const termCounts = texts.map((text) => countBy(tokenize(text)));
  const documentCounts = countBy(termCounts.flatMap((counts) => [...counts.keys()]));
  const idf = (term) => Math.log((1 + texts.length) / (1 + documentCounts.get(term)));
  return termCounts.map((counts) => new Map([...counts].map(([term, count]) => [term, count * idf(term)])));
}

function cosine(a, b) {
  const norm = (vector) => Math.sqrt([...vector.values()].reduce((sum, weight) => sum + weight ** 2, 0));
  const dot = [...a].reduce((sum, [term, weight]) => sum + weight * (b.get(term) || 0), 0);
  const scale = norm(a) * norm(b);
  return scale > 0 ? dot / scale : 0;
}

/** 1 khi bằng giá, giảm dần khi chênh lệch; thiếu giá thì coi như không giống. */
function priceCloseness(a, b) {
  return a > 0 && b > 0 ? Math.min(a, b) / Math.max(a, b) : 0;
}

/** Sản phẩm cùng danh mục, xếp theo độ gần về giá, thông số (TF-IDF + cosine) và thương hiệu. */
export function rankSimilar(target, products, limit = MAX_SUGGESTIONS) {
  const candidates = products.filter((item) => item.id !== target.id && item.category === target.category);
  const [targetVector, ...vectors] = tfIdfVectors([target, ...candidates].map((item) => item.specs));
  return candidates
    .map((item, index) => ({
      id: item.id,
      score: PRICE_WEIGHT * priceCloseness(target.price, item.price)
        + SPECS_WEIGHT * cosine(targetVector, vectors[index])
        + BRAND_WEIGHT * Number(item.brand === target.brand),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// ---------------------------------------------------------------- mua kèm

/**
 * Lọc cộng tác theo sản phẩm: điểm = số đơn có cả hai / căn(số đơn có A × số đơn có B).
 * Phép chia giúp hàng bán chạy không tự động đứng đầu ở mọi sản phẩm.
 */
function companionsFromOrders(target, candidateIds, baskets, orderCounts) {
  const withTarget = baskets.filter((basket) => basket.items.includes(target.id));
  return candidateIds
    .map((id) => {
      const shared = withTarget.filter((basket) => basket.items.includes(id));
      const customers = new Set(shared.map((basket) => basket.customer)).size;
      const score = shared.length / Math.sqrt(withTarget.length * orderCounts.get(id) || 1);
      return { id, score, customers };
    })
    .filter((item) => item.customers >= MIN_CUSTOMERS_PER_PAIR)
    .sort((a, b) => b.score - a.score || b.customers - a.customers)
    .map(({ id }) => ({ id, reason: 'orders' }));
}

/** Đồ Apple chỉ hợp với máy Apple; đồng hồ thì phải cùng phía Apple hoặc cùng phía Android. */
function isCompatible(target, item) {
  if (item.brand === target.brand) return true;
  const involvesWatch = item.category === 'watches' || target.category === 'watches';
  return item.brand !== 'apple' && !(target.brand === 'apple' && involvesWatch);
}

/** Lần lượt mỗi danh mục đi kèm một món; trong danh mục: cùng hãng, rồi bán chạy, rồi giá thấp hơn. */
function companionsFromRules(target, candidates, orderCounts) {
  const soldCount = (item) => orderCounts.get(item.id) || 0;
  const sameBrand = (item) => Number(item.brand === target.brand);
  const shelves = (COMPANION_CATEGORIES[target.category] || []).map((category) => candidates
    .filter((item) => item.category === category && isCompatible(target, item))
    .sort((a, b) => sameBrand(b) - sameBrand(a) || soldCount(b) - soldCount(a) || a.price - b.price));
  const rounds = Math.max(0, ...shelves.map((shelf) => shelf.length));
  return Array.from({ length: rounds }, (_, round) => shelves.flatMap((shelf) => shelf.slice(round, round + 1)))
    .flat()
    .map(({ id }) => ({ id, reason: 'rules' }));
}

/** Gợi ý mua kèm: ưu tiên thói quen thật trong đơn hàng, còn thiếu thì bù bằng luật danh mục. */
export function rankCompanions(target, products, baskets, limit = MAX_SUGGESTIONS) {
  const candidates = products.filter((item) => item.id !== target.id);
  const orderCounts = countBy(baskets.flatMap((basket) => [...new Set(basket.items)]));
  const learned = companionsFromOrders(target, candidates.map((item) => item.id), baskets, orderCounts);
  const learnedIds = new Set(learned.map((item) => item.id));
  const fallback = companionsFromRules(target, candidates, orderCounts).filter((item) => !learnedIds.has(item.id));
  return [...learned, ...fallback].slice(0, limit);
}
