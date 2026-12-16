import React from 'react';
import ProductCard from './ProductCard.jsx';

/** Khối gợi ý trên trang chi tiết: một hàng thẻ sản phẩm, tự ẩn khi không có gì để gợi ý. */
export function ProductStrip({ title, subtitle, products = [], wishlist = [], onAddToCart, onToggleWishlist, onQuickView, onNavigate }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-14 pt-8 border-t border-[#E5E8EC] space-y-5" aria-label={title}>
      <div>
        <h2 className="text-lg sm:text-xl font-extrabold text-[#141923]">{title}</h2>
        <p className="text-xs text-[#707783] mt-1">{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {products.map((item) => (
          <ProductCard
            key={item.id}
            product={item}
            isWishlisted={wishlist.includes(item.id)}
            onAddToCart={() => onAddToCart(item)}
            onToggleWishlist={() => onToggleWishlist(item.id, item.name)}
            onQuickView={() => onQuickView(item)}
            onSelect={() => onNavigate(`#/product/${item.id}`)}
          />
        ))}
      </div>
    </section>
  );
}

export default ProductStrip;
