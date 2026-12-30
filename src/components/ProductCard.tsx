import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { formatNgn } from '../lib/paymentMath';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import type { Product } from '../types';
import { VisualAsset } from './VisualAsset';

export function ProductCard({ product }: { product: Product }) {
  const { navigate } = useRouter();
  const { addToCart } = useStore();
  const dailyPreview = Math.max(5000, Math.ceil(product.price / 30 / 1000) * 1000);

  return (
    <article className="group h-full bg-white border border-ash-200 flex flex-col transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => navigate(`/product/${product.slug}`)}
        className="block w-full aspect-square overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blush-500"
      >
        <VisualAsset
          imageUrl={product.imageUrls?.[0]}
          visualKey={product.visualKey || 'sofa'}
          alt={product.name}
          className="w-full h-full transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </button>

      <div className="p-2 sm:p-2.5 flex flex-col flex-1 gap-1">
        <div className="text-[10px] sm:text-xs text-ash-500 flex items-center gap-1 truncate">
          <span>{product.category}</span>
          <span aria-hidden="true">·</span>
          <span>{product.condition}</span>
          <span aria-hidden="true">·</span>
          <span>{product.stock > 0 ? `${product.stock} in stock` : 'Sold out'}</span>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="text-left font-display text-xs sm:text-sm font-semibold text-ash-900 hover:text-blush-700 transition-colors line-clamp-2 leading-snug"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-1.5 flex flex-wrap items-baseline gap-1.5">
          <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-ash-900">
            {formatNgn(product.price)}
          </span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className="font-mono tabular-nums text-[10px] sm:text-xs text-ash-400 line-through">
              {formatNgn(product.originalPrice)}
            </span>
          )}
        </div>

        <p className="text-[10px] sm:text-xs text-ash-500">
          Pay Small Small from <span className="font-mono tabular-nums text-blush-700">{formatNgn(Math.min(5000, dailyPreview))}/day</span>
        </p>

        <div className="pt-1.5 flex items-center gap-1.5">
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, 1)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-7 sm:h-8 px-1.5 bg-ash-900 text-white text-[9px] sm:text-[11px] font-medium hover:bg-blush-700 disabled:bg-ash-200 disabled:text-ash-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="w-3 h-3" />
            {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/product/${product.slug}`)}
            className="h-8 sm:h-9 px-2 border border-ash-200 text-[10px] sm:text-xs font-medium text-ash-700 hover:border-ash-400 hover:text-ash-900 transition-colors whitespace-nowrap"
          >
            Details
          </button>
        </div>
      </div>
    </article>
  );
}