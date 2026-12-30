import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, ShieldCheck, ShoppingBag } from 'lucide-react';
import { formatNgn } from '../lib/paymentMath';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import { VisualAsset } from '../components/VisualAsset';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { goBack, navigate } = useRouter();
  const { products, addToCart } = useStore();
  const product = useMemo(() => products.find((p) => p.slug === slug || p.id === slug), [products, slug]);

  const [quantity, setQuantity] = useState(1);
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  if (!product) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-ash-900">Product not found</h1>
        <p className="text-sm text-ash-500">This item may have been removed or sold.</p>
        <button
          type="button"
          onClick={() => navigate('/store')}
          className="px-5 py-2.5 bg-ash-900 text-white text-sm font-medium"
        >
          Back to Store
        </button>
      </main>
    );
  }

  const images = product.imageUrls && product.imageUrls.length > 0 ? product.imageUrls : [undefined];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex items-center gap-2 text-sm text-ash-600 hover:text-ash-900 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-[4/3] border border-ash-200 bg-ash-50 overflow-hidden">
            <VisualAsset
              imageUrl={images[activeImgIdx]}
              visualKey={product.visualKey || 'sofa'}
              alt={product.name}
              className="w-full h-full"
            />
          </div>
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, quantity)}
            className="w-full mt-3 inline-flex items-center justify-center gap-2 h-12 px-5 bg-ash-900 text-white text-base font-semibold hover:bg-ash-800 disabled:bg-ash-200 disabled:text-ash-500 transition-colors"
          >
            <ShoppingBag className="w-5 h-5" />
            {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
          </button>
          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {images.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImgIdx(idx)}
                  className={`aspect-[4/3] border overflow-hidden ${
                    idx === activeImgIdx ? 'border-blush-500' : 'border-ash-200'
                  }`}
                >
                  <VisualAsset imageUrl={url} visualKey={product.visualKey} alt={`${product.name} ${idx + 1}`} className="w-full h-full" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-ash-200 p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs text-ash-500 flex items-center gap-2">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>{product.condition}</span>
              <span aria-hidden="true">·</span>
              <span>{product.stock > 0 ? `${product.stock} available` : 'Out of stock'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ash-900 leading-tight">
              {product.name}
            </h1>
            <div className="flex items-baseline gap-3 pt-1">
              <span className="font-mono tabular-nums text-2xl font-bold text-ash-900">
                {formatNgn(product.price)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="font-mono tabular-nums text-sm text-ash-400 line-through">
                  {formatNgn(product.originalPrice)}
                </span>
              )}
            </div>
          </div>

          <p className="text-sm text-ash-600 leading-relaxed">{product.description}</p>

          {product.highlights && product.highlights.length > 0 && (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-ash-700 border-t border-ash-100 pt-4">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blush-600 shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Quantity & Actions */}
          <div className="space-y-4 pt-4 border-t border-ash-100">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-ash-700">Quantity</span>
              <div className="inline-flex items-center border border-ash-300">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 flex items-center justify-center hover:bg-ash-100"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-12 text-center font-mono tabular-nums text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="w-10 h-10 flex items-center justify-center hover:bg-ash-100"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>


          </div>

          <div className="flex items-center gap-2 text-xs text-ash-500">
            <ShieldCheck className="w-4 h-4 text-blush-600 shrink-0" />
            Pickup at 26 Wilson Street, Aker Road, Iwofe or doorstep delivery across Port Harcourt.
          </div>
        </div>
      </div>
    </main>
  );
}
