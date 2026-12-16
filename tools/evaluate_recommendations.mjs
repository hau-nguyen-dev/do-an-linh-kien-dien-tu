// Đo chất lượng gợi ý "Mua kèm": đưa vào một sản phẩm của đơn hàng, xem hệ thống có đoán đúng sản phẩm
// còn lại trong TOP_K gợi ý hay không, so với các cách đơn giản hơn.
//   node tools/evaluate_recommendations.mjs              đơn trong CSDL, giấu từng đơn khi học (leave-one-out)
//   node tools/evaluate_recommendations.mjs --simulate   đơn mô phỏng, xem độ chính xác tăng theo số đơn
// Dùng CSDL trong biến DB_PATH (hoặc backend/.env); không ghi đơn nào vào CSDL.
import '../backend/config/env.js';
import { createRandom, pickBasketProducts } from './demo_baskets.mjs';

const { db } = await import('../backend/config/db.js');
const { loadBaskets, loadSellableProducts } = await import('../backend/services/recommendations.js');
const { MAX_SUGGESTIONS: TOP_K, rankCompanions } = await import('../backend/services/recommender.js');

const SIMULATED_SHOPS = [
  { orders: 114, customers: 8 },
  { orders: 500, customers: 100 },
  { orders: 2_000, customers: 400 },
  { orders: 10_000, customers: 2_000 },
];
const SIMULATION_RUNS = 10;
const TEST_ORDERS_PER_RUN = 100;
// Hạt giống của đơn học và đơn kiểm tra khác nhau để không chấm trên chính dữ liệu đã học
const TRAINING_SEED_STEP = 101;
const TEST_SEED_STEP = 7_919;

function bestSellers(target, products, baskets) {
  const soldCount = (id) => baskets.filter((basket) => basket.items.includes(id)).length;
  return products.filter((item) => item.id !== target.id)
    .map((item) => ({ id: item.id, sold: soldCount(item.id) }))
    .sort((a, b) => b.sold - a.sold)
    .slice(0, TOP_K);
}

const METHODS = {
  'Hệ thống': rankCompanions,
  'Chỉ luật danh mục': (target, products) => rankCompanions(target, products, []),
  'Bán chạy nhất': bestSellers,
};

const percent = (value) => `${(value * 100).toFixed(1)}%`;

/** Mỗi cặp (sản phẩm đang xem, sản phẩm mua cùng) trong một đơn là một câu hỏi kiểm tra. */
function questionsOf(basket) {
  return basket.items.flatMap((id) => basket.items.filter((answer) => answer !== id).map((answer) => ({ id, answer })));
}

/** Số câu đoán trúng của từng phương pháp, học từ `training`. */
function countHits(questions, products, training) {
  const byId = new Map(products.map((item) => [item.id, item]));
  return Object.values(METHODS).map((rank) => questions.filter(({ id, answer }) =>
    rank(byId.get(id), products, training).some((item) => item.id === answer)).length);
}

const addUp = (rows) => Object.keys(METHODS).map((_, column) => rows.reduce((sum, row) => sum + row[column], 0));

function scoreRow(hits, questionCount, productCount) {
  return {
    ...Object.fromEntries(Object.keys(METHODS).map((name, index) => [name, percent(hits[index] / questionCount)])),
    'Ngẫu nhiên': percent(TOP_K / (productCount - 1)),
  };
}

function evaluateStoredOrders(products) {
  const sellable = new Set(products.map((item) => item.id));
  const baskets = loadBaskets().map((basket) => ({ ...basket, items: basket.items.filter((id) => sellable.has(id)) }));
  const questionCount = baskets.flatMap(questionsOf).length;
  if (questionCount === 0) throw new Error('Chưa có đơn nào gồm từ 2 sản phẩm đang bán nên không đo được.');
  const hits = addUp(baskets.map((basket, index) =>
    countHits(questionsOf(basket), products, baskets.filter((_, other) => other !== index))));
  const demo = db.prepare("SELECT COUNT(*) AS count FROM don_hang WHERE substr(ma_nguoi_dung, 1, 5) = 'DEMO_'").get().count;
  console.log(`Đơn không bị hủy: ${baskets.length}. Câu hỏi kiểm tra: ${questionCount}. CSDL có ${demo} đơn mẫu.`);
  console.table([scoreRow(hits, questionCount, products.length)]);
  if (demo > 0) console.log('Có đơn mẫu do script sinh ra: kết quả KHÔNG phải độ chính xác trên khách hàng thật.');
}

function evaluateSimulatedShops(products) {
  const ids = new Set(products.map((item) => item.id));
  const rows = db.prepare('SELECT id, ma_danh_muc, thuong_hieu FROM san_pham').all().filter((row) => ids.has(row.id));
  const simulate = (count, customers, seed) => {
    const random = createRandom(seed);
    return Array.from({ length: count }, () => ({
      customer: Math.floor(random.next() * customers),
      items: pickBasketProducts(rows, random).map((product) => product.id),
    }));
  };
  const runs = Array.from({ length: SIMULATION_RUNS }, (_, index) => index + 1);
  console.table(SIMULATED_SHOPS.map(({ orders, customers }) => {
    const results = runs.map((run) => {
      const questions = simulate(TEST_ORDERS_PER_RUN, customers, run * TEST_SEED_STEP).flatMap(questionsOf);
      return { count: questions.length, hits: countHits(questions, products, simulate(orders, customers, run * TRAINING_SEED_STEP)) };
    });
    const questionCount = results.reduce((sum, result) => sum + result.count, 0);
    return { 'Số đơn': orders, 'Số khách': customers, 'Câu hỏi': questionCount, ...scoreRow(addUp(results.map((r) => r.hits)), questionCount, products.length) };
  }));
  console.log('Đơn mô phỏng theo quy luật định sẵn (tools/demo_baskets.mjs): bảng cho thấy hệ thống học tốt hơn khi');
  console.log('có thêm đơn, KHÔNG phải độ chính xác trên khách hàng thật.');
}

// Bỏ sản phẩm thử do admin tự thêm (mã "p_...")
const products = loadSellableProducts().filter((item) => !item.id.startsWith('p_'));
console.log(`${products.length} sản phẩm đang bán. Tỷ lệ đoán trúng trong ${TOP_K} gợi ý:`);
try {
  if (process.argv.includes('--simulate')) evaluateSimulatedShops(products);
  else evaluateStoredOrders(products);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  db.close();
}
