import React from 'react';
import { POLICIES, STORES_SLUG } from '../data/policies.js';

function StoreList({ showrooms }) {
  if (showrooms.length === 0) return <p className="text-sm text-[#707783]">Danh sách cửa hàng đang được cập nhật.</p>;
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {showrooms.map((store) => (
        <li key={store.name} className="p-5 border border-[#E5E8EC] rounded-2xl text-sm space-y-1">
          <div className="font-bold text-[#141923]">{store.name}</div>
          <div className="text-[#707783]">{store.address}</div>
          <a href={`tel:${String(store.phone || "").replace(/\s/g, "")}`} className="text-[#0275A9] font-semibold">{store.phone}</a>
        </li>
      ))}
    </ul>
  );
}

export function PolicyPage({ slug, storeSettings = {}, onNavigate }) {
  const policy = Object.hasOwn(POLICIES, slug) ? POLICIES[slug] : null;
  const isStores = slug === STORES_SLUG;
  const title = isStores ? "Hệ thống cửa hàng" : policy?.title || "Không tìm thấy trang";

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8 space-y-6">
      <nav className="text-xs text-[#707783] flex items-center gap-2">
        <button type="button" onClick={() => onNavigate("#/")} className="hover:text-[#0275A9] cursor-pointer">Trang chủ</button>
        <span>/</span>
        <span className="text-[#141923] font-semibold">{title}</span>
      </nav>
      <h1 className="text-2xl font-extrabold text-[#141923]">{title}</h1>
      {isStores && <StoreList showrooms={Array.isArray(storeSettings.showrooms) ? storeSettings.showrooms : []} />}
      {policy?.sections.map((section) => (
        <section key={section.heading} className="space-y-1.5">
          <h2 className="font-bold text-sm text-[#141923]">{section.heading}</h2>
          <p className="text-sm text-[#707783] leading-relaxed">{section.text}</p>
        </section>
      ))}
      {!isStores && !policy && <p className="text-sm text-[#707783]">Đường dẫn không đúng hoặc trang đã bị gỡ.</p>}
    </div>
  );
}

export default PolicyPage;
