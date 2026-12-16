// Sinh giỏ hàng mô phỏng, dùng chung cho seed_demo_orders.mjs và evaluate_recommendations.mjs.

const SECOND_ITEM_CHANCE = 0.45;
// Món thứ hai thường là đồ đi kèm, hay cùng hãng; phần còn lại chọn bất kỳ như khách thật
const COMPANION_CHANCE = 0.75;
const SAME_BRAND_CHANCE = 0.6;
const COMPANION_CATEGORIES = {
  phones: ['accessories', 'audio', 'watches'],
  laptops: ['audio', 'accessories'],
  tablets: ['accessories', 'audio'],
  watches: ['phones', 'audio'],
  audio: ['phones', 'accessories'],
  accessories: ['phones', 'tablets'],
};

/** Bộ sinh số giả ngẫu nhiên mulberry32: cùng hạt giống thì ra cùng kết quả. */
export function createRandom(seed) {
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

function pickCompanion(first, products, random) {
  const others = products.filter((product) => product.id !== first.id);
  if (!random.chance(COMPANION_CHANCE)) return random.pickPopular(others);
  const category = random.pickPopular(COMPANION_CATEGORIES[first.ma_danh_muc] || [first.ma_danh_muc]);
  const inCategory = others.filter((product) => product.ma_danh_muc === category);
  const sameBrand = inCategory.filter((product) => product.thuong_hieu === first.thuong_hieu);
  const pool = sameBrand.length > 0 && random.chance(SAME_BRAND_CHANCE) ? sameBrand : inCategory;
  return random.pickPopular(pool.length > 0 ? pool : others);
}

/** Một hoặc hai sản phẩm (dòng bảng san_pham) cho một đơn. */
export function pickBasketProducts(products, random) {
  const first = random.pickPopular(products);
  return random.chance(SECOND_ITEM_CHANCE) ? [first, pickCompanion(first, products, random)] : [first];
}
