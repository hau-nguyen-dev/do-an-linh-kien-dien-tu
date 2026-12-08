import React, { useState, useEffect } from 'react';
import Icon from './Icon.jsx';
import { addressService } from '../services/addressService.js';
import { INPUT_CLASS } from '../utils/formStyles.js';

const MOBILE_PATTERN = /^0(3|5|7|8|9)[0-9]{8}$/;
const MIN_STREET_LENGTH = 5;

function validateAddress({ recipientName, phone, city, ward, address }) {
  if (!recipientName.trim()) return "Vui lòng nhập họ tên người nhận.";
  if (!MOBILE_PATTERN.test(phone.replace(/[\s.-]/g, ""))) return "Số điện thoại cần đủ 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.";
  if (!city) return "Vui lòng chọn tỉnh/thành phố.";
  if (!ward.trim()) return "Vui lòng nhập phường/xã.";
  if (address.trim().length < MIN_STREET_LENGTH) return "Vui lòng nhập đủ số nhà, tên đường.";
  return "";
}

/**
 * Thêm (address không có id) hoặc sửa địa chỉ nhận hàng.
 * Đặt bên ngoài khối có hiệu ứng transform, nếu không cửa sổ sẽ bị header che.
 */
export function AddressFormModal({ address, onClose, onSaved }) {
  const [form, setForm] = useState({ recipientName: "", phone: "", city: "", ward: "", address: "", isDefault: false, ...address });
  const [provinces, setProvinces] = useState([]);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    addressService.getProvinces()
      .then(setProvinces)
      .catch(() => setError("Không tải được danh sách tỉnh/thành phố. Vui lòng thử lại."));
  }, []);

  const setField = (name) => (e) => setForm((prev) => ({ ...prev, [name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    const problem = validateAddress(form);
    setError(problem);
    if (problem) return;
    setIsSaving(true);
    try {
      onSaved(await addressService.save(form));
    } catch (err) {
      setError(err.message || "Không lưu được địa chỉ. Vui lòng thử lại.");
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div role="dialog" aria-modal="true" aria-label="Địa chỉ nhận hàng" className="bg-white rounded-2xl max-w-md w-full max-h-full overflow-y-auto p-6 relative shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-7 h-7 rounded-full bg-[#F5F6F8] hover:bg-[#E5E8EC] flex items-center justify-center text-[#707783]"
          aria-label="Đóng"
        >
          <Icon name="x" className="w-4 h-4" />
        </button>
        <h3 className="font-bold text-base text-[#141923] mb-4">{form.id ? "Sửa địa chỉ" : "Thêm địa chỉ nhận hàng"}</h3>

        <form onSubmit={handleSubmit} noValidate className="space-y-3 text-xs">
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Họ tên người nhận *</span>
            <input type="text" autoComplete="name" value={form.recipientName} onChange={setField("recipientName")} placeholder="Nguyễn Văn A" className={INPUT_CLASS} />
          </label>
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Số điện thoại *</span>
            <input type="tel" autoComplete="tel" value={form.phone} onChange={setField("phone")} placeholder="0912 345 678" className={INPUT_CLASS} />
          </label>
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Tỉnh / Thành phố *</span>
            <select value={form.city} onChange={setField("city")} className={`${INPUT_CLASS} bg-white`}>
              <option value="">Chọn tỉnh / thành phố</option>
              {provinces.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Phường / Xã *</span>
            <input type="text" value={form.ward} onChange={setField("ward")} placeholder="Phường Thuận Hóa" className={INPUT_CLASS} />
          </label>
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Số nhà, tên đường *</span>
            <input type="text" autoComplete="street-address" value={form.address} onChange={setField("address")} placeholder="12 Lê Lợi" className={INPUT_CLASS} />
          </label>
          {!address?.isDefault && (
            <label className="flex items-center gap-2 text-[#141923] cursor-pointer">
              <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))} />
              <span>Đặt làm địa chỉ mặc định</span>
            </label>
          )}
          {error && <div role="alert" className="text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</div>}
          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-white font-bold rounded-xl transition cursor-pointer"
          >
            {isSaving ? "Đang lưu..." : "Lưu địa chỉ"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default AddressFormModal;
