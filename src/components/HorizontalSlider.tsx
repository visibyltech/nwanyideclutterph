import React, { useRef } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalSliderProps {
  title: string;
  subtitle?: string;
  viewAllLabel?: string;
  onViewAll?: () => void;
  children: React.ReactNode;
}

export function HorizontalSlider({
  title,
  subtitle,
  viewAllLabel = 'View all',
  onViewAll,
  children,
}: HorizontalSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-ash-200 pb-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-ash-900">{title}</h2>
          {subtitle && <p className="text-sm text-ash-500 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-sm font-medium text-blush-700 hover:text-blush-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              {viewAllLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={`Scroll ${title} left`}
              onClick={() => scrollByAmount('prev')}
              className="w-9 h-9 border border-ash-300 bg-white flex items-center justify-center text-ash-700 hover:border-blush-500 hover:text-blush-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={`Scroll ${title} right`}
              onClick={() => scrollByAmount('next')}
              className="w-9 h-9 border border-ash-300 bg-white flex items-center justify-center text-ash-700 hover:border-blush-500 hover:text-blush-700 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal scroll-snap track */}
      <div
        ref={trackRef}
        className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth"
      >
        {React.Children.map(children, (child, index) => (
          <div
            key={index}
            className="w-[190px] sm:w-[220px] lg:w-[240px] shrink-0 snap-start flex flex-col"
          >
            {child}
          </div>
        ))}
      </div>
    </section>
  );
}
