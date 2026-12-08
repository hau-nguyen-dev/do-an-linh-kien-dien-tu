import React from 'react';
import ProductCard from '../components/ProductCard.jsx';

/** Sản phẩm đã ngừng bán tự ẩn khỏi danh sách vì products chỉ gồm hàng đang bán */
export function WishlistPage({ products, wishlist, onAddToCart, onToggleWishlist, onQuickView, onNavigate }) {
  const saved = products.filter((p) => wishlist.includes(p.id));

  return (
    <div className="w-full px-4 sm:px-8 lg:px-16 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#141923]">Sản phẩm yêu thích</h1>
        <p className="text-xs text-[#707783] mt-0.5">{saved.length} sản phẩm, lưu trên trình duyệt này</p>
      </div>
      {saved.length === 0 ? (
        <div className="p-12 text-center text-[#707783] bg-[#F8FAFC] rounded-2xl border border-[#E5E8EC]">
          <p className="text-sm mb-5">Bạn chưa lưu sản phẩm nào. Bấm hình trái tim trên sản phẩm để lưu lại.</p>
          <button
            type="button"
            onClick={() => onNavigate("#/category/all")}
            className="px-6 py-2.5 bg-[#0275A9] text-white text-xs font-semibold rounded-full hover:bg-[#02628e] transition cursor-pointer"
          >
            Xem sản phẩm
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {saved.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              isWishlisted
              onAddToCart={() => onAddToCart(p)}
              onToggleWishlist={() => onToggleWishlist(p.id, p.name)}
              onQuickView={() => onQuickView(p)}
              onSelect={() => onNavigate(`#/product/${p.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default WishlistPage;
