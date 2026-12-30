import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { SLIDESHOW_PROMOS, STORE_CATEGORIES } from '../lib/catalogDefaults';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import { HorizontalSlider } from '../components/HorizontalSlider';
import { ProductCard } from '../components/ProductCard';
import { PropertyCard } from '../components/PropertyCard';

export function HomePage() {
  const { navigate } = useRouter();
  const { products, properties } = useStore();
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % SLIDESHOW_PROMOS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = SLIDESHOW_PROMOS[slideIndex];

  // Category groups for sideways-sliding product carousels
  const activeProducts = products.filter((p) => p.active);
  const livingAndDecor = activeProducts.filter((p) =>
    ['Living Room', 'Dining', 'Decor', 'Office'].includes(p.category)
  );
  const kitchenAndAppliances = activeProducts.filter((p) =>
    ['Kitchen', 'Appliances'].includes(p.category)
  );
  const bedroomAndElectronics = activeProducts.filter((p) =>
    ['Bedroom', 'Electronics'].includes(p.category)
  );

  return (
    <main className="space-y-12 pb-8">
      {/* FULL-BLEED HERO WITH REAL PRODUCT PHOTO BACKGROUND SLIDESHOW */}
      <section className="relative w-full min-h-[250px] sm:min-h-[280px] bg-ash-950 overflow-hidden flex items-end">
        {/* Background Sliding Images */}
        {SLIDESHOW_PROMOS.map((slide, idx) => {
          const isActive = idx === slideIndex;
          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                isActive ? 'opacity-100 z-0' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              <img
                src={slide.imageUrl}
                alt={slide.title}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-[5500ms] ease-out ${
                  isActive ? 'scale-105' : 'scale-100'
                }`}
              />
              {/* Measured Dark Ash Scrim for WCAG AA Contrast */}
              <div className="absolute inset-0 bg-gradient-to-r from-ash-950/90 via-ash-950/65 to-ash-950/25" />
              <div className="absolute inset-0 bg-gradient-to-t from-ash-950/80 via-transparent to-ash-950/30" />
            </div>
          );
        })}

        {/* Hero Foreground Overlay Content */}
        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col justify-between gap-4 min-h-[250px] sm:min-h-[280px]">
          <div className="max-w-2xl mt-auto space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-medium text-blush-300">
              <span>{currentSlide.eyebrow}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-white/90">{currentSlide.priceLabel}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight tracking-tight">
              {currentSlide.title}
            </h1>

            <p className="text-sm sm:text-base text-ash-200 leading-relaxed max-w-xl">
              {currentSlide.subtitle}
            </p>

            <div className="pt-1 flex flex-row flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(currentSlide.ctaRoute)}
                className="inline-flex items-center gap-2 h-10 px-4 sm:px-5 bg-blush-500 text-white text-sm font-semibold hover:bg-blush-600 transition-colors whitespace-nowrap"
              >
                {currentSlide.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => navigate(currentSlide.secondaryRoute)}
                className="inline-flex items-center gap-2 h-10 px-4 sm:px-5 bg-white/10 backdrop-blur-sm border border-white/40 text-white text-sm font-semibold hover:bg-white hover:text-ash-900 transition-colors whitespace-nowrap"
              >
                <Building2 className="w-4 h-4" />
                {currentSlide.secondaryLabel}
              </button>
            </div>
          </div>

          {/* Slide Navigation Controls */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/15">
            <div className="flex items-center gap-2" role="tablist" aria-label="Hero slideshow">
              {SLIDESHOW_PROMOS.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === slideIndex}
                  aria-label={`Show slide ${idx + 1}: ${slide.eyebrow}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`h-1.5 transition-all ${
                    idx === slideIndex ? 'w-10 bg-blush-400' : 'w-4 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous hero slide"
                onClick={() =>
                  setSlideIndex((i) => (i - 1 + SLIDESHOW_PROMOS.length) % SLIDESHOW_PROMOS.length)
                }
                className="w-10 h-10 bg-ash-950/60 border border-white/30 text-white flex items-center justify-center hover:border-blush-400 hover:bg-blush-600 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next hero slide"
                onClick={() => setSlideIndex((i) => (i + 1) % SLIDESHOW_PROMOS.length)}
                className="w-10 h-10 bg-ash-950/60 border border-white/30 text-white flex items-center justify-center hover:border-blush-400 hover:bg-blush-600 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Scrollable Category Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-6">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {STORE_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => navigate(`/store?category=${encodeURIComponent(cat)}`)}
              className="px-4 py-2.5 bg-white border border-ash-200 text-sm font-medium text-ash-800 hover:border-blush-500 hover:text-blush-700 hover:bg-blush-50 transition-colors whitespace-nowrap shrink-0"
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={() => navigate('/real-estate')}
            className="px-4 py-2.5 bg-ash-900 border border-ash-900 text-sm font-medium text-white hover:bg-blush-700 hover:border-blush-700 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <Building2 className="w-4 h-4" />
            Real Estate
          </button>
        </div>
      </section>

      {/* Sideways-Sliding Product Categories */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        <HorizontalSlider
          title="Living Room, Dining & Decor"
          subtitle="Slide sideways to browse sofas, lounge sets, consoles, and home accents"
          viewAllLabel="Shop living"
          onViewAll={() => navigate('/store?category=Living%20Room')}
        >
          {livingAndDecor.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </HorizontalSlider>

        <HorizontalSlider
          title="Kitchen & Home Appliances"
          subtitle="Side-by-side fridges, digital microwaves, and serviced split inverter ACs"
          viewAllLabel="Shop appliances"
          onViewAll={() => navigate('/store?category=Appliances')}
        >
          {kitchenAndAppliances.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </HorizontalSlider>

        <HorizontalSlider
          title="Bedroom & Electronics"
          subtitle="King & queen tufted bed sets, bedside lamps, and 4K UHD smart TVs"
          viewAllLabel="Shop bedroom"
          onViewAll={() => navigate('/store?category=Bedroom')}
        >
          {bedroomAndElectronics.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </HorizontalSlider>

        {/* Compact Flexible Payment Highlight Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 border-y border-ash-200 py-8">
          <div className="bg-white border border-ash-200 p-5 space-y-2">
            <CreditCard className="w-5 h-5 text-blush-600" />
            <h3 className="font-display text-base font-semibold text-ash-900">Buy and Pay Now</h3>
            <p className="text-xs text-ash-600 leading-relaxed">
              Full secure checkout via Paystack with instant server-side verification and downloadable receipt.
            </p>
          </div>
          <div className="bg-blush-50 border border-blush-200 p-5 space-y-2">
            <Wallet className="w-5 h-5 text-blush-700" />
            <h3 className="font-display text-base font-semibold text-ash-900">Pay Small Small</h3>
            <p className="text-xs text-ash-600 leading-relaxed">
              Daily, weekly, or monthly installment plans starting at ₦5,000 daily with live balance tracking.
            </p>
          </div>
          <div className="bg-white border border-ash-200 p-5 space-y-2">
            <CalendarClock className="w-5 h-5 text-ash-800" />
            <h3 className="font-display text-base font-semibold text-ash-900">Buy Now Pay Later</h3>
            <p className="text-xs text-ash-600 leading-relaxed">
              Clear financing application workflow tracking financing, payment, and order statuses separately.
            </p>
          </div>
        </section>

        {/* Real Estate Sideways Slider */}
        <HorizontalSlider
          title="Real Estate Sales & Rentals"
          subtitle="Slide through homes, apartments, and dry plots in Port Harcourt — book inspections online"
          viewAllLabel="All properties"
          onViewAll={() => navigate('/real-estate')}
        >
          {properties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </HorizontalSlider>

        {/* Bottom Trust Note */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-ash-200 px-6 py-5 text-sm">
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-blush-600 shrink-0" />
            <p className="text-ash-700">
              Visit our showroom at <strong>26 Wilson Street, Aker Road, Iwofe</strong> or call{' '}
              <a href="tel:08144366894" className="text-blush-700 font-medium">08144366894</a> /{' '}
              <a href="tel:07067327304" className="text-blush-700 font-medium">07067327304</a>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/store')}
            className="h-10 px-5 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700 transition-colors whitespace-nowrap shrink-0"
          >
            Browse Full Catalog
          </button>
        </section>
      </div>
    </main>
  );
}
