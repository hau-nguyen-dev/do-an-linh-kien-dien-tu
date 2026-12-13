import React, { useState, useEffect } from 'react';
import Icon from './Icon.jsx';
import { authService } from '../services/authService.js';
import { INPUT_CLASS } from '../utils/formStyles.js';

export function AuthModal({ isOpen, currentUser, onLogin, onLogout, onClose, onNavigateOrders, onNavigateAccount }) {
  const [authTab, setAuthTab] = useState("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  if (!isOpen) return null;

  const switchTab = (tab) => {
    setAuthTab(tab);
    setError("");
    setNotice("");
    setEmailOtp("");
    setPassword("");
    setConfirmPassword("");
  };

  const handleSendOtp = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Vui lòng nhập Email trước khi gửi mã xác thực.");
      return;
    }
    if (sendingOtp || otpCooldown > 0) return;
    setError("");
    setNotice("");
    setSendingOtp(true);
    try {
      const res = authTab === "forgot"
        ? await authService.sendForgotPasswordOtp(cleanEmail)
        : await authService.sendRegisterOtp(cleanEmail);
      setOtpCooldown(Number(res.cooldownSec) || 60);
      setNotice(res.message || "Đã gửi mã xác thực 6 số. Vui lòng kiểm tra hộp thư (hoặc terminal máy chủ ở chế độ local).");
    } catch (err) {
      if (err.data?.retryAfterSec) {
        setOtpCooldown(Number(err.data.retryAfterSec));
      }
      setError(err.message || "Không gửi được mã xác thực.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");

    if (authTab === "forgot") {
      if (password !== confirmPassword) {
        setError("Mật khẩu xác nhận chưa khớp.");
        return;
      }
      setLoading(true);
      try {
        const res = await authService.resetPassword({
          email: email.trim(),
          otp: emailOtp.trim(),
          newPassword: password,
        });
        setAuthTab("login");
        setEmailOtp("");
        setPassword("");
        setConfirmPassword("");
        setNotice(res.message || "Đặt lại mật khẩu thành công! Vui lòng đăng nhập.");
      } catch (err) {
        setError(err.message || "Không đặt lại được mật khẩu.");
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const user = authTab === "login"
        ? await authService.login(phone.trim(), password)
        : await authService.register({
          fullName: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          emailOtp: emailOtp.trim(),
          password,
        });
      setPassword("");
      setEmailOtp("");
      onLogin(user);
    } catch (err) {
      setError(err.message || "Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 relative overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-7 h-7 rounded-full bg-[#F5F6F8] hover:bg-[#E5E8EC] flex items-center justify-center text-[#707783] hover:text-[#141923] transition cursor-pointer"
          aria-label="Đóng"
        >
          <Icon name="x" className="w-4 h-4" />
        </button>

        {currentUser ? (
          <div className="text-center space-y-4 py-2">
            <div className="w-16 h-16 rounded-full bg-[#EAF4FA] text-[#0275A9] text-2xl font-black flex items-center justify-center mx-auto">
              {currentUser.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="font-bold text-base text-[#141923]">{currentUser.name}</h3>
              <div className="text-xs text-[#707783]">{currentUser.phone}</div>
              {currentUser.email && (
                <div className="text-[11px] text-[#707783] mt-0.5">{currentUser.email}</div>
              )}
              <span className="inline-block mt-1 px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
                {currentUser.tier || "Hội viên nét. VIP"}
              </span>
            </div>
            <div className="pt-2 space-y-2">
              <button
                onClick={onNavigateAccount}
                className="w-full py-2.5 bg-[#F5F6F8] hover:bg-[#E5E8EC] text-xs font-semibold rounded-xl text-[#141923] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Icon name="map-pin" className="w-4 h-4 text-[#0275A9]" />
                <span>Tài khoản và sổ địa chỉ</span>
              </button>
              <button
                onClick={onNavigateOrders}
                className="w-full py-2.5 bg-[#F5F6F8] hover:bg-[#E5E8EC] text-xs font-semibold rounded-xl text-[#141923] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Icon name="package" className="w-4 h-4 text-[#0275A9]" />
                <span>Đơn hàng của tôi</span>
              </button>
              <button
                onClick={onLogout}
                className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-xs font-semibold rounded-xl text-rose-600 transition cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {authTab === "forgot" ? (
              <div className="border-b border-[#E5E8EC] pb-3 pr-6">
                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="text-[11px] font-semibold text-[#0275A9] hover:underline mb-1 cursor-pointer"
                >
                  ← Quay lại đăng nhập
                </button>
                <h3 className="text-sm font-bold text-[#141923]">Đặt lại mật khẩu qua Email</h3>
              </div>
            ) : (
              <div className="flex border-b border-[#E5E8EC]">
                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className={`flex-1 py-2 text-xs font-bold transition border-b-2 cursor-pointer ${
                    authTab === "login"
                      ? "border-[#0275A9] text-[#0275A9]"
                      : "border-transparent text-[#707783] hover:text-[#141923]"
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("register")}
                  className={`flex-1 py-2 text-xs font-bold transition border-b-2 cursor-pointer ${
                    authTab === "register"
                      ? "border-[#0275A9] text-[#0275A9]"
                      : "border-transparent text-[#707783] hover:text-[#141923]"
                  }`}
                >
                  Đăng ký nét. VIP
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {authTab === "register" && (
                <div>
                  <label className="block text-[#707783] mb-1 font-medium">Họ và tên</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {authTab !== "forgot" && (
                <div>
                  <label className="block text-[#707783] mb-1 font-medium">Số điện thoại</label>
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912 345 678"
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {(authTab === "register" || authTab === "forgot") && (
                <>
                  <div>
                    <label className="block text-[#707783] mb-1 font-medium">
                      {authTab === "forgot" ? "Email đã xác thực của tài khoản" : "Email xác thực (bắt buộc)"}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className={INPUT_CLASS}
                      />
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp || otpCooldown > 0}
                        className="px-3 py-2 rounded-xl bg-[#EAF4FA] hover:bg-[#0275A9] text-[#0275A9] hover:text-white disabled:opacity-60 disabled:hover:bg-[#EAF4FA] disabled:hover:text-[#0275A9] font-bold whitespace-nowrap transition cursor-pointer shrink-0"
                      >
                        {sendingOtp ? "Đang gửi..." : otpCooldown > 0 ? `${otpCooldown}s` : "Gửi mã"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#707783] mb-1 font-medium">Mã xác thực Email (6 số)</label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Nhập 6 chữ số từ email"
                      className={INPUT_CLASS}
                    />
                  </div>
                </>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[#707783] font-medium">
                    {authTab === "forgot"
                      ? "Mật khẩu mới (từ 8 ký tự)"
                      : `Mật khẩu${authTab === "register" ? " (từ 8 ký tự)" : ""}`}
                  </label>
                  {authTab === "login" && (
                    <button
                      type="button"
                      onClick={() => switchTab("forgot")}
                      className="text-[11px] font-semibold text-[#0275A9] hover:underline cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={authTab === "login" ? undefined : 8}
                  autoComplete={authTab === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              {authTab === "forgot" && (
                <div>
                  <label className="block text-[#707783] mb-1 font-medium">Nhập lại mật khẩu mới</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {notice && (
                <div className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 leading-relaxed">
                  {notice}
                </div>
              )}
              {error && (
                <div className="text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-white font-bold rounded-xl transition shadow-card mt-2 cursor-pointer"
              >
                {loading
                  ? "Đang xử lý..."
                  : authTab === "login"
                    ? "Đăng nhập ngay"
                    : authTab === "register"
                      ? "Tạo tài khoản thành viên"
                      : "Đặt lại mật khẩu"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default AuthModal;
