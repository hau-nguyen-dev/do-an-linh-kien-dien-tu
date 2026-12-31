// Kiểm thử giỏ hàng phía giao diện: chọn phiên bản, cộng dồn, cập nhật giá. Chạy: node --test tools/test_cart.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCartItem, cartItemLabel, mergeCartItems, repriceCart } from '../frontend/src/utils/cart.js';

const variant = (id, options, price, stock = 5) => ({ id, options, name: options.join(' · '), price, stock, img: `${id}.svg` });
const product = {
  id: 'dt', name: 'Điện thoại', price: 100, img: 'dt.svg',
  variants: [variant('a', ['Đen', '128'], 100, 0), variant('b', ['Đen', '256'], 150), variant('c', ['Trắng', '128'], 100)],
};

test('chọn phiên bản cụ thể thì lấy đúng giá, ảnh, tên của phiên bản đó', () => {
  const item = buildCartItem(product, { variantId: 'b', quantity: 2 });
  assert.deepEqual(
    [item.variantId, item.price, item.img, item.quantity, cartItemLabel(item)],
    ['b', 150, 'b.svg', 2, 'Đen · 256'],
  );
});

test('thêm nhanh: chọn phiên bản còn hàng có giá đúng như trên thẻ sản phẩm', () => {
  assert.equal(buildCartItem(product).variantId, 'c');
});

test('sản phẩm không có phiên bản vẫn thêm được theo giá sản phẩm', () => {
  const item = buildCartItem({ id: 'pk', name: 'Cáp', price: 20, img: 'x', variants: [] });
  assert.deepEqual([item.variantId, item.price, cartItemLabel(item)], ['', 20, '']);
});

test('cộng dồn khi thêm lại cùng phiên bản, tách dòng khi khác phiên bản, không sửa giỏ cũ', () => {
  const cart = [buildCartItem(product, { variantId: 'b' })];
  const merged = mergeCartItems(cart, [buildCartItem(product, { variantId: 'b', quantity: 2 }), buildCartItem(product, { variantId: 'c' })]);
  assert.deepEqual(merged.map((it) => [it.variantId, it.quantity]), [['b', 3], ['c', 1]]);
  assert.equal(cart[0].quantity, 1);
});

test('cập nhật giá mới cho giỏ đã lưu, kể cả giỏ cũ chỉ có tên lựa chọn; giữ nguyên món không còn khớp', () => {
  const updated = { ...product, variants: product.variants.map((v) => (v.id === 'b' ? { ...v, price: 130 } : v)) };
  const legacy = { cartItemId: 'cu', id: 'dt', price: 150, quantity: 1, selectedColor: 'Đen', selectedStorage: '256' };
  const unknown = { cartItemId: 'la', id: 'dt', price: 99, quantity: 1, selectedColor: 'Hồng', selectedStorage: '1TB' };
  const [a, b, c] = repriceCart([legacy, unknown, { cartItemId: 'x', id: 'da-xoa', price: 7, quantity: 1 }], [updated]);
  assert.deepEqual([a.cartItemId, a.variantId, a.price], ['cu', 'b', 130]);
  assert.equal(b.price, 99);
  assert.equal(c.price, 7);
});

test('giỏ hàng mang mã phiên bản đã đổi: khớp lại theo tên lựa chọn', () => {
  const [item] = repriceCart([{ ...buildCartItem(product, { variantId: 'b' }), variantId: 'ma-cu' }], [product]);
  assert.equal(item.variantId, 'b');
});
