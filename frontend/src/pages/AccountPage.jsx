import React, { useState, useEffect } from 'react';
import AddressFormModal from '../components/AddressFormModal.jsx';
import { addressService, addressText } from '../services/addressService.js';
import { authService } from '../services/authService.js';
import { INPUT_CLASS } from '../utils/formStyles.js';

const CARD_CLASS = "p-6 bg-white border border-[#E5E8EC] rounded-2xl shadow-2xs space-y-4";
const SAVE_BUTTON_CLASS = "px-5 py-2.5 bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-white text-xs font-bold rounded-xl transition cursor-pointer";

function ProfileSection({ user, onUserUpdated, onShowToast }) {
  const [fullName, setFullName] = useState(user.name);
  const [email, setEmail] = useState(user.email || "");
  const [emailOtp, setEmailOtp] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const trimmedEmail = email.trim();
  const isSameCurrentEmail = trimmedEmail.toLowerCase() === (user.email || "").trim().toLowerCase();
  const needsEmailOtp = Boolean(trimmedEmail) && (!isSameCurrentEmail || !user.emailVerified);

  const handleSendProfileOtp = async () => {
    if (!trimmedEmail || sendingOtp || otpCooldown > 0) return;
    setSendingOtp(true);
    try {
      const res = await authService.sendVerifyEmailOtp(trimmedEmail);
      setOtpCooldown(Number(res.cooldownSec) || 60);
      onShowToast(res.message || "Đã gửi mã xác thực 6 số tới email.", "success");
    } catch (err) {
      if (err.data?.retryAfterSec) setOtpCooldown(Number(err.data.retryAfterSec));
      onShowToast(err.message || "Không gửi được mã xác thực.", "info");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload = { fullName: fullName.trim() };
      if (needsEmailOtp) {
        payload.email = trimmedEmail;
        payload.emailOtp = emailOtp.trim();
      } else if (!trimmedEmail && user.email && !user.emailVerified) {
        payload.email = "";
      }
      const updatedUser = await authService.updateProfile(payload);
      setEmailOtp("");
      onUserUpdated(updatedUser);
      onShowToast("Đã lưu thông tin tài khoản.", "success");
    } catch (err) {
      onShowToast(err.message || "Không lưu được thông tin.", "info");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={CARD_CLASS}>
      <h2 className="font-bold text-sm text-[#141923]">Thông tin tài khoản</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
        <label className="block">
          <span className="block text-[#707783] mb-1 font-medium">Họ và tên</span>
          <input type="text" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={INPUT_CLASS} />
        </label>
        <div className="block">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[#707783] font-medium">Email tài khoản</span>
            {trimmedEmail && isSameCurrentEmail && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                user.emailVerified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}>
                {user.emailVerified ? "Đã xác thực" : "Chưa xác thực"}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@example.com"
              className={INPUT_CLASS}
            />
            {needsEmailOtp && (
              <button
                type="button"
                onClick={handleSendProfileOtp}
                disabled={sendingOtp || otpCooldown > 0}
                className="px-3 py-2 rounded-xl bg-[#EAF4FA] hover:bg-[#0275A9] text-[#0275A9] hover:text-white disabled:opacity-60 font-bold whitespace-nowrap transition cursor-pointer shrink-0"
              >
                {sendingOtp ? "Đang gửi..." : otpCooldown > 0 ? `${otpCooldown}s` : "Gửi mã"}
              </button>
            )}
          </div>
        </div>
      </div>

      {needsEmailOtp && (
        <div className="max-w-xs text-xs">
          <label className="block">
            <span className="block text-[#707783] mb-1 font-medium">Mã xác thực Email mới (6 số)</span>
            <input
              type="text"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={emailOtp}
              onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="Nhập 6 chữ số từ hộp thư"
              className={INPUT_CLASS}
            />
          </label>
        </div>
      )}

      <p className="text-xs text-[#707783]">Số điện thoại đăng nhập: <span className="font-semibold text-[#141923]">{user.phone}</span></p>
      <button type="submit" disabled={isSaving} className={SAVE_BUTTON_CLASS}>{isSaving ? "Đang lưu..." : "Lưu thông tin"}</button>
    </form>
  );
}

function AddressSection({ user, onEdit, refreshKey, onShowToast }) {
  const [addresses, setAddresses] = useState(null);

  const load = () => addressService.getAll()
    .then(setAddresses)
    .catch((err) => onShowToast(err.message || "Không tải được sổ địa chỉ.", "info"));

  useEffect(() => { load(); }, [refreshKey]);

  const run = async (action, message) => {
    try {
      await action();
      onShowToast(message, "success");
    } catch (err) {
      onShowToast(err.message || "Thao tác không thành công.", "info");
    }
    await load();
  };

  const handleRemove = (item) => {
    if (!window.confirm(`Xóa địa chỉ "${addressText(item)}"?`)) return;
    run(() => addressService.remove(item.id), "Đã xóa địa chỉ.");
  };

  return (
    <section className={CARD_CLASS}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-sm text-[#141923]">Sổ địa chỉ</h2>
        <button type="button" onClick={() => onEdit({ recipientName: user.name, phone: user.phone })} className={SAVE_BUTTON_CLASS}>Thêm địa chỉ</button>
      </div>
      {!addresses && <p className="text-xs text-[#707783]">Đang tải...</p>}
      {addresses?.length === 0 && <p className="text-xs text-[#707783]">Chưa có địa chỉ nào. Thêm địa chỉ để lần sau đặt hàng không phải nhập lại.</p>}
      {addresses?.length > 0 && (
        <ul className="divide-y divide-[#E5E8EC] text-xs">
          {addresses.map((item) => (
            <li key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[#141923]">
                  {item.recipientName} · {item.phone}
                  {item.isDefault && <span className="ml-2 text-[10px] bg-[#EAF4FA] text-[#0275A9] px-1.5 py-0.5 rounded">Mặc định</span>}
                </div>
                <p className="text-[#707783] mt-0.5 break-words">{addressText(item)}</p>
              </div>
              <div className="flex gap-3 shrink-0 font-semibold">
                {!item.isDefault && (
                  <button type="button" onClick={() => run(() => addressService.save({ ...item, isDefault: true }), "Đã đổi địa chỉ mặc định.")} className="text-[#707783] hover:text-[#0275A9] cursor-pointer">
                    Đặt mặc định
                  </button>
                )}
                <button type="button" onClick={() => onEdit(item)} className="text-[#0275A9] hover:underline cursor-pointer">Sửa</button>
                <button type="button" onClick={() => handleRemove(item)} className="text-rose-600 hover:underline cursor-pointer">Xóa</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PasswordSection({ onShowToast }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await authService.updateProfile({ currentPassword, password });
      setCurrentPassword("");
      setPassword("");
      onShowToast("Đã đổi mật khẩu.", "success");
    } catch (err) {
      onShowToast(err.message || "Không đổi được mật khẩu.", "info");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={CARD_CLASS}>
      <h2 className="font-bold text-sm text-[#141923]">Đổi mật khẩu</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
        <label className="block">
          <span className="block text-[#707783] mb-1 font-medium">Mật khẩu hiện tại</span>
          <input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={INPUT_CLASS} />
        </label>
        <label className="block">
          <span className="block text-[#707783] mb-1 font-medium">Mật khẩu mới (từ 8 ký tự)</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT_CLASS} />
        </label>
      </div>
      <button type="submit" disabled={isSaving} className={SAVE_BUTTON_CLASS}>{isSaving ? "Đang lưu..." : "Đổi mật khẩu"}</button>
    </form>
  );
}

export function AccountPage({ user, onUserUpdated, onNavigate, onShowToast }) {
  const [editingAddress, setEditingAddress] = useState(null);
  const [addressVersion, setAddressVersion] = useState(0);

  return (
    <>
      <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#141923]">Tài khoản của tôi</h1>
          <button type="button" onClick={() => onNavigate("#/orders")} className="text-xs font-semibold text-[#0275A9] hover:underline cursor-pointer">
            Xem đơn hàng của tôi
          </button>
        </div>
        <ProfileSection user={user} onUserUpdated={onUserUpdated} onShowToast={onShowToast} />
        <AddressSection user={user} onEdit={setEditingAddress} refreshKey={addressVersion} onShowToast={onShowToast} />
        <PasswordSection onShowToast={onShowToast} />
      </div>
      {editingAddress && (
        <AddressFormModal
          address={editingAddress}
          onClose={() => setEditingAddress(null)}
          onSaved={() => {
            setEditingAddress(null);
            setAddressVersion((v) => v + 1);
            onShowToast("Đã lưu địa chỉ.", "success");
          }}
        />
      )}
    </>
  );
}

export default AccountPage;
