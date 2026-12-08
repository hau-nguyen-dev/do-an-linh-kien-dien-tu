import React from 'react';
import Icon from './Icon.jsx';

/** Thay nội dung trang cần tài khoản khi khách chưa đăng nhập */
export function LoginPrompt({ message, onLogin }) {
  return (
    <div className="max-w-md mx-auto py-20 px-4 text-center">
      <div className="w-16 h-16 rounded-full bg-[#EAF4FA] text-[#0275A9] flex items-center justify-center mx-auto mb-4">
        <Icon name="shield-check" className="w-8 h-8" strokeWidth={1.75} />
      </div>
      <h2 className="text-lg font-bold text-[#141923] mb-2">Vui lòng đăng nhập</h2>
      <p className="text-xs text-[#707783] mb-6">{message}</p>
      <button
        type="button"
        onClick={onLogin}
        className="px-6 py-2.5 bg-[#0275A9] text-white text-xs font-semibold rounded-full hover:bg-[#02628e] transition cursor-pointer"
      >
        Đăng nhập hoặc đăng ký
      </button>
    </div>
  );
}

export default LoginPrompt;
