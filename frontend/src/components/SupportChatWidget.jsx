import React, { useState, useEffect, useRef } from 'react';
import { supportService } from '../services/supportService.js';
import { formatVND } from '../utils/formatters.js';
import { getStorage, setStorage } from '../utils/storage.js';

const SUPPORT_CHAT_STORAGE_KEY = 'net_support_chat_v1';
const SUPPORT_MAX_MESSAGES = 40;

const SUPPORT_DEFAULT_CHIPS = [
  'Tư vấn điện thoại',
  'Laptop dưới 25 triệu',
  'Mã giảm giá hôm nay',
  'Kiểm tra đơn hàng',
  'Bảo hành & Đổi trả',
  'Gặp nhân viên',
];

const SUPPORT_WELCOME_MSG = {
  id: 'welcome',
  role: 'bot',
  text: 'Em chào Anh/Chị! Em là trợ lý CSKH nét. Care. Em có thể tư vấn sản phẩm theo tầm giá, so sánh cấu hình, kiểm tra đơn hàng hoặc gửi mã ưu đãi hôm nay ạ.',
  quickReplies: SUPPORT_DEFAULT_CHIPS,
};

const SUPPORT_ORDER_BADGES = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_qr: 'bg-sky-50 text-sky-700 border-sky-200',
  processing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  shipping: 'bg-blue-50 text-blue-700 border-blue-200',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

function SupportChatWidget({
  products = [],
  currentUser = null,
  onAddToCart,
  onNavigate,
  onRequireLogin,
  onShowToast,
  isCompact = false, // chỉ hiện biểu tượng, để không che nút mua ở trang sản phẩm
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    const saved = getStorage(SUPPORT_CHAT_STORAGE_KEY, null);
    return Array.isArray(saved) && saved.length > 0 ? saved : [SUPPORT_WELCOME_MSG];
  });
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [showHandoffForm, setShowHandoffForm] = useState(false);
  const [ticketName, setTicketName] = useState('');
  const [ticketPhone, setTicketPhone] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setStorage(SUPPORT_CHAT_STORAGE_KEY, messages.slice(-SUPPORT_MAX_MESSAGES));
  }, [messages]);

  useEffect(() => {
    if (!isOpen) return;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isSending, showHandoffForm]);

  useEffect(() => {
    if (currentUser) {
      setTicketName((prev) => prev || currentUser.fullName || currentUser.name || '');
      setTicketPhone((prev) => prev || currentUser.phone || '');
    }
  }, [currentUser]);

  const openHandoffForm = (prefillText = '') => {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.text || '';
    setTicketName((prev) => prev || currentUser?.fullName || currentUser?.name || '');
    setTicketPhone((prev) => prev || currentUser?.phone || '');
    setTicketMessage((prev) => prefillText || prev || lastUserMsg);
    setTicketError('');
    setShowHandoffForm(true);
  };

  const handleResetChat = () => {
    setMessages([SUPPORT_WELCOME_MSG]);
    setShowHandoffForm(false);
    setTicketError('');
  };

  const handleSend = async (overrideText) => {
    const text = String(overrideText ?? input).trim();
    if (!text || isSending) return;

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev.slice(-(SUPPORT_MAX_MESSAGES - 1)), userMsg]);
    if (overrideText === undefined) setInput('');
    setIsSending(true);

    try {
      const res = await supportService.sendMessage(text);
      const botMsg = {
        id: `b_${Date.now()}`,
        role: 'bot',
        text: res.reply || 'Em đã nhận thông tin của Anh/Chị ạ.',
        products: Array.isArray(res.products) ? res.products : [],
        orders: Array.isArray(res.orders) ? res.orders : [],
        vouchers: Array.isArray(res.vouchers) ? res.vouchers : [],
        quickReplies: Array.isArray(res.quickReplies) ? res.quickReplies : [],
        requireLogin: Boolean(res.requireLogin),
        suggestHandoff: Boolean(res.suggestHandoff),
      };
      setMessages((prev) => [...prev.slice(-(SUPPORT_MAX_MESSAGES - 1)), botMsg]);
      if (res.intent === 'human_handoff') {
        openHandoffForm();
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev.slice(-(SUPPORT_MAX_MESSAGES - 1)),
        {
          id: `err_${Date.now()}`,
          role: 'bot',
          text: err.message || 'Hiện kết nối tới hệ thống hỗ trợ đang gián đoạn. Anh/Chị có thể để lại số điện thoại để nhân viên liên hệ lại nhé.',
          suggestHandoff: true,
          quickReplies: ['Thử lại', 'Gặp nhân viên'],
        },
      ]);
    } finally {
      setIsSending(false);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (isSubmittingTicket) return;
    setTicketError('');
    setIsSubmittingTicket(true);
    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));
      const res = await supportService.createTicket({
        name: ticketName,
        phone: ticketPhone,
        message: ticketMessage,
        history: historyPayload,
      });
      const ticketId = res?.ticket?.id ? `#HT-${res.ticket.id}` : '';
      setShowHandoffForm(false);
      setTicketMessage('');
      setMessages((prev) => [
        ...prev.slice(-(SUPPORT_MAX_MESSAGES - 1)),
        {
          id: `t_${Date.now()}`,
          role: 'bot',
          text: `Đã tiếp nhận yêu cầu hỗ trợ ${ticketId}! Nhân viên CSKH của nét. sẽ liên hệ số ${ticketPhone.trim()} trong thời gian sớm nhất ạ.`,
          quickReplies: ['Tư vấn điện thoại', 'Mã giảm giá hôm nay'],
        },
      ]);
      onShowToast?.('Đã gửi yêu cầu tới nhân viên tư vấn!', 'success');
    } catch (err) {
      setTicketError(err.message || 'Không gửi được yêu cầu. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleCopyVoucher = (code) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    onShowToast?.(`Đã sao chép mã ${code}`, 'success');
  };

  const handleQuickAddProduct = (card) => {
    const fullProduct = products.find((p) => p.id === card.id) || card;
    onAddToCart?.(fullProduct);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Mở trợ lý chăm sóc khách hàng nét. Care"
        className={`fixed bottom-5 z-40 flex items-center gap-3 rounded-full bg-[#161E3E] hover:bg-[#0275A9] text-white shadow-xl border border-white/15 transition duration-200 cursor-pointer group ${
          isCompact ? 'right-2 p-1.5' : 'right-5 pl-3.5 pr-4 py-3'
        }`}
      >
        <span className="relative flex items-center justify-center w-9 h-9 rounded-full bg-[#0275A9] group-hover:bg-white group-hover:text-[#0275A9] transition shrink-0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#161E3E]" />
        </span>
        {!isCompact && (
          <span className="text-left leading-tight">
            <span className="block text-xs font-bold tracking-tight">nét. Care</span>
            <span className="hidden sm:block text-[10px] text-[#9FCBE2] font-medium">Tư vấn CSKH 24/7</span>
          </span>
        )}
      </button>
    );
  }

  const lastMessageId = messages[messages.length - 1]?.id;

  return (
    <section
      aria-label="Cửa sổ hỗ trợ khách hàng nét. Care"
      className="fixed bottom-4 right-3 sm:bottom-5 sm:right-5 z-40 w-[calc(100vw-1.5rem)] sm:w-[400px] h-[550px] max-h-[82vh] bg-white rounded-2xl shadow-2xl border border-[#E5E8EC] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom duration-200"
    >
      {/* Header */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#161E3E] to-[#0E4D6D] text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center font-black text-sm tracking-tighter shrink-0">
            nét<span className="text-[#9FCBE2]">.</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold truncate">nét. Care</h3>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Sẵn sàng
              </span>
            </div>
            <p className="text-[11px] text-[#B9C2D6] truncate">Trợ lý tư vấn & tra cứu chính hãng</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => (showHandoffForm ? setShowHandoffForm(false) : openHandoffForm())}
            title="Kết nối nhân viên tư vấn"
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
              showHandoffForm ? 'bg-white text-[#161E3E]' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            Nhân viên
          </button>
          <button
            type="button"
            onClick={handleResetChat}
            title="Bắt đầu cuộc trò chuyện mới"
            aria-label="Làm mới hội thoại"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
              <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
              <path d="M8 16H3v5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Thu gọn cửa sổ chat"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Messages Body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F5F6F8]">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const isLatest = msg.id === lastMessageId;

          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-2`}>
              <div
                className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                  isUser
                    ? 'bg-[#0275A9] text-white rounded-br-sm shadow-2xs'
                    : 'bg-white text-[#141923] border border-[#E5E8EC] rounded-bl-sm shadow-2xs'
                }`}
              >
                {msg.text}
              </div>

              {/* Thẻ sản phẩm gợi ý */}
              {!isUser && Array.isArray(msg.products) && msg.products.length > 0 && (
                <div className="w-full space-y-2">
                  {msg.products.map((p) => (
                    <div key={p.id} className="bg-white border border-[#E5E8EC] rounded-xl p-2.5 flex items-center gap-2.5 shadow-2xs">
                      <img
                        src={p.img}
                        alt={p.name}
                        className="w-12 h-12 rounded-lg object-contain bg-[#F5F6F8] p-1 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#141923] truncate">{p.name}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs font-extrabold text-[#0275A9]">{formatVND(p.price)}</span>
                          <span className={`text-[10px] font-semibold ${p.stock > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                            {p.stock > 0 ? 'Còn hàng' : 'Hết hàng'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() => onNavigate?.(p.link)}
                            className="px-2.5 py-1 rounded-lg bg-[#F5F6F8] hover:bg-[#EAF4FA] text-[#141923] hover:text-[#0275A9] text-[11px] font-semibold transition cursor-pointer"
                          >
                            Xem
                          </button>
                          {p.stock > 0 && (
                            <button
                              type="button"
                              onClick={() => handleQuickAddProduct(p)}
                              className="px-2.5 py-1 rounded-lg bg-[#0275A9] hover:bg-[#02628e] text-white text-[11px] font-semibold transition cursor-pointer"
                            >
                              + Giỏ hàng
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Thẻ đơn hàng */}
              {!isUser && Array.isArray(msg.orders) && msg.orders.length > 0 && (
                <div className="w-full space-y-2">
                  {msg.orders.map((ord) => (
                    <div key={ord.id} className="bg-white border border-[#E5E8EC] rounded-xl p-3 space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#141923]">#{ord.id}</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${SUPPORT_ORDER_BADGES[ord.statusCode] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                          {ord.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#707783]">
                        <span>{ord.itemCount} sản phẩm • {ord.isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}</span>
                        <span className="font-bold text-[#141923]">{formatVND(ord.total)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate?.(ord.link || '#/orders')}
                        className="text-[11px] font-bold text-[#0275A9] hover:underline cursor-pointer"
                      >
                        Xem chi tiết đơn hàng →
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Thẻ mã giảm giá */}
              {!isUser && Array.isArray(msg.vouchers) && msg.vouchers.length > 0 && (
                <div className="w-full space-y-1.5">
                  {msg.vouchers.map((v) => (
                    <div key={v.code} className="bg-white border border-[#9FCBE2] rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-2xs">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#0275A9]">{v.code}</div>
                        <div className="text-[11px] text-[#707783] truncate">{v.desc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyVoucher(v.code)}
                        className="px-2.5 py-1 rounded-lg bg-[#EAF4FA] hover:bg-[#0275A9] text-[#0275A9] hover:text-white text-[11px] font-bold transition shrink-0 cursor-pointer"
                      >
                        Sao chép
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* CTA Đăng nhập để xem đơn */}
              {!isUser && msg.requireLogin && !currentUser && (
                <button
                  type="button"
                  onClick={() => onRequireLogin?.()}
                  className="px-3.5 py-2 rounded-xl bg-[#161E3E] hover:bg-[#0275A9] text-white text-xs font-bold transition shadow-2xs cursor-pointer"
                >
                  Đăng nhập tài khoản để tra đơn →
                </button>
              )}

              {/* CTA Gặp nhân viên */}
              {!isUser && msg.suggestHandoff && !showHandoffForm && (
                <button
                  type="button"
                  onClick={() => openHandoffForm()}
                  className="px-3 py-1.5 rounded-xl bg-[#EAF4FA] hover:bg-[#0275A9] text-[#0275A9] hover:text-white border border-[#9FCBE2] text-[11px] font-bold transition cursor-pointer"
                >
                  Để lại SĐT để nhân viên hỗ trợ →
                </button>
              )}

              {/* Chip gợi ý nhanh dưới tin nhắn bot mới nhất */}
              {!isUser && isLatest && Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0 && !showHandoffForm && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {msg.quickReplies.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleSend(chip)}
                      className="px-2.5 py-1.5 rounded-full bg-white hover:bg-[#EAF4FA] border border-[#CBD5E1] hover:border-[#0275A9] text-[11px] font-medium text-[#141923] hover:text-[#0275A9] transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start">
            <div className="bg-white border border-[#E5E8EC] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-[#707783] flex items-center gap-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0275A9] animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#0275A9] animate-bounce" style={{ animationDelay: '0.15s' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#0275A9] animate-bounce" style={{ animationDelay: '0.3s' }} />
              <span className="ml-1 text-[11px]">Đang tra cứu dữ liệu...</span>
            </div>
          </div>
        )}

        {/* Form chuyển tiếp nhân viên inline */}
        {showHandoffForm && (
          <form onSubmit={handleSubmitTicket} className="bg-white border-2 border-[#0275A9]/25 rounded-2xl p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#141923]">Kết nối Nhân viên CSKH</span>
              <button
                type="button"
                onClick={() => setShowHandoffForm(false)}
                className="text-[11px] font-semibold text-[#707783] hover:text-[#141923] cursor-pointer"
              >
                Đóng
              </button>
            </div>
            {ticketError && (
              <div className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                {ticketError}
              </div>
            )}
            <input
              type="text"
              required
              value={ticketName}
              onChange={(e) => setTicketName(e.target.value)}
              placeholder="Họ và tên của Anh/Chị"
              className="w-full px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
            />
            <input
              type="tel"
              required
              value={ticketPhone}
              onChange={(e) => setTicketPhone(e.target.value)}
              placeholder="Số điện thoại liên hệ (VD: 0912345678)"
              className="w-full px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none"
            />
            <textarea
              rows={2}
              required
              value={ticketMessage}
              onChange={(e) => setTicketMessage(e.target.value)}
              placeholder="Nội dung cần nhân viên tư vấn hoặc hỗ trợ..."
              className="w-full px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-xl focus:border-[#0275A9] focus:outline-none resize-none"
            />
            <button
              type="submit"
              disabled={isSubmittingTicket}
              className="w-full py-2 rounded-xl bg-[#0275A9] hover:bg-[#02628e] disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
            >
              {isSubmittingTicket ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu cho nhân viên'}
            </button>
          </form>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 bg-white border-t border-[#E5E8EC] flex items-center gap-2 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập câu hỏi (VD: Laptop dưới 25 triệu)..."
          maxLength={500}
          className="flex-1 px-3.5 py-2 text-xs bg-[#F5F6F8] border border-[#E5E8EC] rounded-full focus:bg-white focus:border-[#0275A9] focus:outline-none transition"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          aria-label="Gửi tin nhắn"
          className="w-9 h-9 rounded-full bg-[#0275A9] hover:bg-[#02628e] disabled:bg-[#CBD5E1] text-white flex items-center justify-center transition shrink-0 cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </form>
    </section>
  );
}

export default SupportChatWidget;
