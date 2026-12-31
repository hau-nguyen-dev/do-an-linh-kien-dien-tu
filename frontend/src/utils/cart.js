/**
 * Giỏ hàng theo phiên bản sản phẩm. Giá ở đây chỉ để hiển thị: server luôn tự tính lại khi đặt hàng
 * (backend/services/orderPricing.js), nên hai bên phải dùng cùng công thức.
 */
const hasCartValue = (value) => value !== undefined && value !== null && value !== '';

function cartVariantPrice(product, variant) {
  if (variant && hasCartValue(variant.price)) return Number(variant.price);
  return (Number(product.price) || 0) + (Number(variant?.priceDiff) || 0);
}

/** Phiên bản của một món trong giỏ: theo mã, hoặc theo tên lựa chọn nếu giỏ hàng cũ không có mã hay mã đã đổi. */
export function findCartVariant(product, item) {
  const variants = product.variants || [];
  const byId = item.variantId && variants.find((v) => String(v.id) === String(item.variantId));
  if (byId) return byId;
  const chosen = [item.selectedColor, item.selectedStorage];
  return variants.find((v) => Array.isArray(v.options) && v.options.length > 0
    && v.options.every((option, i) => option === chosen[i]));
}

/** Phiên bản khi khách bấm thêm nhanh từ thẻ sản phẩm: còn hàng và đúng giá đang hiển thị trên thẻ. */
function defaultCartVariant(product) {
  const variants = product.variants || [];
  const inStock = variants.filter((v) => !hasCartValue(v.stock) || Number(v.stock) > 0);
  return inStock.find((v) => cartVariantPrice(product, v) === Number(product.price)) || inStock[0] || variants[0];
}

export function buildCartItem(product, options = {}) {
  const variant = options.variantId ? findCartVariant(product, options) : defaultCartVariant(product);
  const selectedColor = variant?.options?.[0] || options.color || '';
  const selectedStorage = variant ? (variant.options?.[1] || '') : (options.storage || '');
  return {
    cartItemId: `${product.id}-${variant?.id || `${selectedColor}-${selectedStorage}`}`,
    id: product.id,
    variantId: variant?.id || '',
    variantName: variant?.name || '',
    name: product.name,
    fullName: product.fullName || product.name,
    price: cartVariantPrice(product, variant),
    img: variant?.img || product.img,
    selectedColor,
    selectedStorage,
    quantity: options.quantity || 1,
  };
}

/** Thêm các món vào giỏ, cộng dồn số lượng nếu món đó đã có. */
export function mergeCartItems(cart, items) {
  return items.reduce((result, item) => {
    const exists = result.some((it) => it.cartItemId === item.cartItemId);
    if (!exists) return [...result, item];
    return result.map((it) => (it.cartItemId === item.cartItemId ? { ...it, quantity: it.quantity + item.quantity } : it));
  }, cart);
}

/** Cập nhật giá các món theo dữ liệu sản phẩm mới nhất, vì giỏ hàng có thể được lưu từ nhiều ngày trước. */
export function repriceCart(cart, products) {
  return cart.map((item) => {
    const product = products.find((p) => p.id === item.id);
    if (!product) return item;
    const variant = findCartVariant(product, item);
    if (!variant && (product.variants || []).length > 0) return item; // server sẽ yêu cầu chọn lại phiên bản
    return {
      ...item,
      variantId: variant?.id || '',
      variantName: variant?.name || '',
      price: cartVariantPrice(product, variant),
    };
  });
}

/** Tên phiên bản để hiển thị, ví dụ "Cam Vũ Trụ · 1 TB"; rỗng nếu sản phẩm không có phiên bản. */
export function cartItemLabel(item) {
  return item.variantName || [item.selectedColor, item.selectedStorage].filter(Boolean).join(' · ');
}
