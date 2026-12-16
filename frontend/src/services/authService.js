/**
 * NÉT. Auth Service
 * Đăng ký / đăng nhập khách hàng, xác thực Email OTP và khôi phục mật khẩu.
 */
import { apiClient, AUTH_TOKEN_KEY } from './api.js';

function saveSession(result) {
  // Cập nhật hồ sơ chỉ trả token mới khi đổi mật khẩu
  if (result.token) localStorage.setItem(AUTH_TOKEN_KEY, result.token);
  return result.user;
}

export const authService = {
  async login(phone, password) {
    return saveSession(await apiClient('/auth/login', { method: 'POST', body: { phone, password } }));
  },

  async sendRegisterOtp(email) {
    return apiClient('/auth/send-otp', { method: 'POST', body: { email } });
  },

  async register({ fullName, phone, email, emailOtp, password }) {
    return saveSession(await apiClient('/auth/register', {
      method: 'POST',
      body: { fullName, phone, email, emailOtp, password },
    }));
  },

  async sendVerifyEmailOtp(email) {
    return apiClient('/auth/verify-email/send-otp', { method: 'POST', body: { email } });
  },

  async sendForgotPasswordOtp(email) {
    return apiClient('/auth/forgot-password/send-otp', { method: 'POST', body: { email } });
  },

  async resetPassword({ email, otp, newPassword }) {
    return apiClient('/auth/forgot-password/reset', {
      method: 'POST',
      body: { email, otp, newPassword },
    });
  },

  /** Chỉ gửi trường cần đổi; đổi mật khẩu kèm currentPassword; đổi/xác thực email kèm emailOtp */
  async updateProfile(changes) {
    return saveSession(await apiClient('/auth/profile', { method: 'PUT', body: changes }));
  },

  logout() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  },

  hasSession() {
    return Boolean(localStorage.getItem(AUTH_TOKEN_KEY));
  },
};
