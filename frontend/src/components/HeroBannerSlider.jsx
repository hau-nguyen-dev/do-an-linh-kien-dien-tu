import React, { useState, useEffect, useMemo, useRef } from 'react';

const DEFAULT_HERO_SLIDES = [
  {
    id: 'hero_1',
    title: 'iPhone 17 Pro — Hiệu năng Pro, Thiết kế đỉnh cao',
    buttonLink: '#/product/apple-iphone-17-pro',
    img: 'src/assets/img/banners/slide-iphone-17-pro.png',
    isActive: true,
    position: 'hero_slide',
    sortOrder: 1,
  },
  {
    id: 'hero_2',
    title: 'Galaxy S25 Ultra — Quyền năng AI & Camera 200MP',
    buttonLink: '#/product/samsung-galaxy-s25-ultra',
    img: 'src/assets/img/banners/slide-galaxy-s25-ultra.png',
    isActive: true,
    position: 'hero_slide',
    sortOrder: 2,
  },
  {
    id: 'hero_3',
    title: 'MacBook Air 13 M4 — Siêu mỏng nhẹ, Pin đến 18 giờ',
    buttonLink: '#/product/apple-macbook-air-13-m4',
    img: 'src/assets/img/banners/slide-macbook-air-m4.png',
    isActive: true,
    position: 'hero_slide',
    sortOrder: 3,
  },
  {
    id: 'hero_4',
    title: 'Sony WH-1000XM6 — Chống ồn chủ động đỉnh cao',
    buttonLink: '#/product/sony-wh-1000xm6',
    img: 'src/assets/img/banners/slide-sony-wh1000xm6.png',
    isActive: true,
    position: 'hero_slide',
    sortOrder: 4,
  },
  {
    id: 'hero_5',
    title: 'Phụ Kiện Chính Hãng — Sạc nhanh, Pin dự phòng & AirTag',
    buttonLink: '#/category/accessories',
    img: 'src/assets/img/banners/slide-accessories.png',
    isActive: true,
    position: 'hero_slide',
    sortOrder: 5,
  },
];

const HERO_AUTOPLAY_MS = 4500;
const SWIPE_THRESHOLD_PX = 40;

function isHeroSlideBanner(b) {
  if (!b || b.isActive === false) return false;
  return b.position === 'hero_slide' || String(b.id || '').startsWith('hero_');
}

function HeroBannerSlider({ banners = [], onNavigate }) {
  const slides = useMemo(() => {
    const fromDb = (Array.isArray(banners) ? banners : [])
      .filter(isHeroSlideBanner)
      .sort((a, b) => (Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)) || String(a.id).localeCompare(String(b.id)));
    return fromDb.length > 0 ? fromDb : DEFAULT_HERO_SLIDES;
  }, [banners]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, HERO_AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [slides.length, isPaused]);

  const goToSlide = (idx) => {
    if (!slides.length) return;
    setActiveIndex(((idx % slides.length) + slides.length) % slides.length);
  };

  const handlePrev = (e) => {
    e.stopPropagation();
    goToSlide(safeIndex - 1);
  };

  const handleNext = (e) => {
    e.stopPropagation();
    goToSlide(safeIndex + 1);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || slides.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return;
    goToSlide(delta < 0 ? safeIndex + 1 : safeIndex - 1);
  };

  if (slides.length === 0) return null;

  return (
    <section
      aria-label="Banner khuyến mãi nổi bật"
      className="w-full pt-4 sm:pt-6 px-4 sm:px-8 lg:px-8"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="relative w-full overflow-hidden rounded-[16px] sm:rounded-[20px] bg-[#F0F2F4] border border-[#E5E8EC] shadow-card group"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {slides.map((slide) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => onNavigate?.(slide.buttonLink || '#/category/all')}
              aria-label={slide.title || 'Xem chi tiết ưu đãi'}
              title={slide.title || 'Xem chi tiết ưu đãi'}
              className="w-full shrink-0 block relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0275A9]"
            >
              <img
                src={slide.img}
                alt={slide.title || 'Banner quảng cáo'}
                className="w-full aspect-[16/6] sm:aspect-[16/5] object-cover object-center select-none block"
                draggable={false}
              />
            </button>
          ))}
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Banner trước"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/85 hover:bg-white text-[#141923] shadow-md backdrop-blur-xs flex items-center justify-center opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition duration-200 cursor-pointer z-10"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Banner tiếp theo"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/85 hover:bg-white text-[#141923] shadow-md backdrop-blur-xs flex items-center justify-center opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition duration-200 cursor-pointer z-10"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-2 mt-3" role="tablist" aria-label="Chọn banner">
          {slides.map((slide, idx) => {
            const isCurrent = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Chuyển đến banner ${idx + 1}: ${slide.title || ''}`}
                onClick={() => goToSlide(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isCurrent ? 'w-8 bg-[#0275A9]' : 'w-4 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

export default HeroBannerSlider;
