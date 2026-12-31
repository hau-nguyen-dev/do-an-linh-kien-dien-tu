/** Vô hiệu hóa ký tự HTML trong văn bản trước khi ghép vào trang hoặc email. */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Khung chung của mọi email cửa hàng gửi đi; `content` là HTML đã an toàn. */
export function emailLayout(content) {
  return `<!DOCTYPE html>
<html lang="vi">
<body style="font-family:Arial,sans-serif;background:#F5F6F8;margin:0;padding:24px;color:#141923;">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E8EC;border-radius:16px;padding:28px;">
    <div style="font-size:22px;font-weight:900;letter-spacing:-0.5px;margin-bottom:16px;">nét<span style="color:#0275A9;">.</span> Tech Store</div>
${content}
  </div>
</body>
</html>`;
}
