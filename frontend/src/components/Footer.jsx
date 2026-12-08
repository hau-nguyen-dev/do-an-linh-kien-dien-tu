import React from 'react';
import Icon from './Icon.jsx';

export function Footer({ storeSettings = {} }) {
  const hotline = storeSettings?.hotline || "1900 6868";
  return (
<footer className="ChnTrang w-full bg-[#FFFFFF] border-t border-[#E5E8EC] pt-12 pb-8 text-[#707783] text-[13px]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-16">
          <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 pb-10 border-b border-[#E5E8EC]">
          {/* Brand Col */}
          <div className="lg:col-span-2 space-y-4">
            <a href="#/" className="Logo flex items-baseline">
              <span className="text-[#141923] text-[32px] font-extrabold tracking-tight">nét</span>
              <span className="text-[#0275A9] text-[32px] font-extrabold">.</span>
            </a>
            <p className="max-w-sm text-[13px] leading-relaxed">
              Hệ thống bán lẻ thiết bị công nghệ chính hãng hàng đầu Việt Nam. Nơi công nghệ đúng gu đồng hành cùng trải nghiệm uy tín.
            </p>
            <div className="pt-2 text-[12px] space-y-1">
              <div>Hotline CSKH & Khiếu nại: <a href="tel:19006868" className="text-[#0275A9] font-bold">{hotline}</a> (8h00 - 21h30)</div>
              <div>Email liên hệ: <a href="mailto:cskh@net.vn" className="text-[#0275A9]">cskh@net.vn</a></div>
            </div>
          </div>

          {/* Links 1 */}
          <div>
            <h4 className="text-[#141923] font-semibold mb-3">Về nét.</h4>
            <ul className="space-y-2 text-[12px]">
              <li><a href="#/policy/cua-hang" className="hover:text-[#0275A9] transition">Hệ thống cửa hàng</a></li>
              <li><a href="#/category/all" className="hover:text-[#0275A9] transition">Tất cả sản phẩm</a></li>
              <li><a href="#/category/all?filter=discount" className="hover:text-[#0275A9] transition">Góc giá tốt</a></li>
            </ul>
          </div>

          {/* Links 2 */}
          <div>
            <h4 className="text-[#141923] font-semibold mb-3">Hỗ trợ khách hàng</h4>
            <ul className="space-y-2 text-[12px]">
              <li><a href="#/orders" className="hover:text-[#0275A9] transition">Đơn hàng của tôi</a></li>
              <li><a href="#/policy/bao-hanh" className="hover:text-[#0275A9] transition">Chính sách bảo hành</a></li>
              <li><a href="#/policy/doi-tra" className="hover:text-[#0275A9] transition">Chính sách đổi trả 30 ngày</a></li>
              <li><a href="#/policy/giao-hang" className="hover:text-[#0275A9] transition">Giao hàng và thanh toán</a></li>
            </ul>
          </div>

          {/* Links 3 */}
          <div>
            <h4 className="text-[#141923] font-semibold mb-3">Thanh toán an toàn</h4>
            <div className="flex flex-wrap gap-2 text-[11px] text-[#141923]">
              <span className="px-2 py-1 bg-[#F5F6F8] rounded border border-[#E5E8EC]">VietQR</span>
              <span className="px-2 py-1 bg-[#F5F6F8] rounded border border-[#E5E8EC]">COD Tiền mặt</span>
            </div>
            <div className="mt-4">
              <span className="inline-block px-3 py-1 bg-[#EAF4FA] text-[#0275A9] font-bold text-xs rounded-full">
                100% Chính Hãng VN/A
              </span>
            </div>
          </div>
        </div>

        <div className="w-full pt-6 flex flex-col sm:flex-row justify-between items-center text-[11px] text-[#707783] gap-3">
          <div>© 2026 nét. Corporation. All rights reserved. Bản quyền thuộc về nét. công nghệ đúng gu.</div>
          <div className="flex gap-4">
            <a href="#/policy/dieu-khoan" className="hover:underline">Điều khoản sử dụng</a>
            <a href="#/policy/bao-mat" className="hover:underline">Chính sách bảo mật</a>
          </div>
        </div>
        </div>
      </footer>
  );
}

export default Footer;
