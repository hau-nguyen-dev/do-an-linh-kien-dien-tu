import React, { useState, useEffect } from 'react';
import Icon from './Icon.jsx';
import { addressService, addressText } from '../services/addressService.js';

/** Chọn địa chỉ nhận hàng từ sổ địa chỉ; tự chọn sẵn địa chỉ mặc định */
export function CheckoutAddress({ selected, onSelect, onAdd }) {
  const [addresses, setAddresses] = useState(null);
  const [loadError, setLoadError] = useState("");

  // Chạy lại khi vừa thêm địa chỉ mới (địa chỉ được chọn chưa có trong danh sách)
  useEffect(() => {
    if (addresses?.some((a) => a.id === selected?.id)) return;
    addressService.getAll()
      .then((list) => {
        setAddresses(list);
        if (!selected && list.length > 0) onSelect(list[0]);
      })
      .catch((err) => setLoadError(err.message || "Không tải được sổ địa chỉ."));
  }, [selected?.id]);

  if (loadError) return <p role="alert" className="text-xs text-rose-600">{loadError} Vui lòng tải lại trang.</p>;
  if (!addresses) return <p className="text-xs text-[#707783]">Đang tải sổ địa chỉ...</p>;

  return (
    <div className="space-y-2.5 text-xs">
      {addresses.length === 0 && <p className="text-[#707783]">Bạn chưa có địa chỉ nhận hàng. Thêm một lần, các đơn sau sẽ tự điền.</p>}
      {addresses.map((item) => (
        <label
          key={item.id}
          className={`p-3.5 border rounded-xl flex items-start gap-3 cursor-pointer transition ${
            selected?.id === item.id ? "border-[#0275A9] bg-[#EAF4FA]" : "border-[#E5E8EC] hover:border-[#CBD5E1]"
          }`}
        >
          <input type="radio" name="address" checked={selected?.id === item.id} onChange={() => onSelect(item)} className="mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-[#141923]">
              {item.recipientName} · {item.phone}
              {item.isDefault && <span className="ml-2 text-[10px] bg-[#0275A9] text-white px-1.5 py-0.5 rounded">Mặc định</span>}
            </div>
            <p className="text-[#707783] mt-0.5 break-words">{addressText(item)}</p>
          </div>
        </label>
      ))}
      <button type="button" onClick={onAdd} className="flex items-center gap-1.5 text-[#0275A9] font-semibold hover:underline cursor-pointer">
        <Icon name="map-pin" className="w-4 h-4" />
        <span>Thêm địa chỉ mới</span>
      </button>
    </div>
  );
}

export default CheckoutAddress;
