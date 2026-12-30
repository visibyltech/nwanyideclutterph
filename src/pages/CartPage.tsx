import React from 'react';
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { formatNgn } from '../lib/paymentMath';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import { VisualAsset } from '../components/VisualAsset';

export function CartPage() {
  const { navigate, goBack } = useRouter();
  const { cart, cartTotal, updateCartQty, removeFromCart, clearCart } = useStore();

  if (cart.length === 0) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto bg-blush-50 border border-blush-200 flex items-center justify-center">
          <ShoppingBag className="w-6 h-6 text-blush-600" />
        </div>
        <h1 className="font-display text-2xl font-bold text-ash-900">Your cart is empty</h1>
        <p className="text-sm text-ash-500">Browse neatly used household items and add them to your cart.</p>
        <button
          type="button"
          onClick={() => navigate('/store')}
          className="px-6 py-3 bg-ash-900 text-white text-sm font-medium hover:bg-ash-800"
        >
          Browse Store
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-ash-200 pb-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 text-xs text-ash-500 hover:text-ash-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Continue shopping
          </button>
          <h1 className="font-display text-3xl font-bold text-ash-900">Shopping Cart</h1>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="text-xs font-medium text-ash-500 hover:text-red-600 transition-colors"
        >
          Clear cart
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-8 space-y-4">
          {cart.map((item) => (
            <div key={item.productId} className="bg-white border border-ash-200 p-4 flex flex-col sm:flex-row gap-4">
              <button
                type="button"
                onClick={() => navigate(`/product/${item.slug}`)}
                className="w-full sm:w-28 aspect-[4/3] shrink-0 overflow-hidden border border-ash-100"
              >
                <VisualAsset
                  imageUrl={item.imageUrl}
                  visualKey={item.visualKey || 'sofa'}
                  alt={item.name}
                  className="w-full h-full"
                />
              </button>

              <div className="flex-1 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-ash-500">
                      {item.category} · {item.condition}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${item.slug}`)}
                      className="font-display text-base font-semibold text-ash-900 hover:text-blush-700 text-left"
                    >
                      {item.name}
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeFromCart(item.productId)}
                    className="text-ash-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center border border-ash-300">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                      className="w-9 h-9 flex items-center justify-center hover:bg-ash-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 text-center font-mono tabular-nums text-sm font-medium">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                      className="w-9 h-9 flex items-center justify-center hover:bg-ash-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="font-mono tabular-nums text-base font-semibold text-ash-900">
                      {formatNgn(item.price * item.quantity)}
                    </p>
                    <p className="text-xs text-ash-500 font-mono tabular-nums">
                      {formatNgn(item.price)} each
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </section>

        <aside className="lg:col-span-4 bg-white border border-ash-200 p-6 space-y-5 sticky top-28">
          <h2 className="font-display text-lg font-semibold text-ash-900">Order Summary</h2>
          <div className="space-y-2.5 text-sm border-y border-ash-100 py-4">
            <div className="flex justify-between text-ash-600">
              <span>Items subtotal</span>
              <span className="font-mono tabular-nums text-ash-900">{formatNgn(cartTotal)}</span>
            </div>
            <div className="flex justify-between text-ash-600">
              <span>Store pickup (Iwofe)</span>
              <span className="text-ash-900">Free</span>
            </div>
            <div className="flex justify-between text-ash-600">
              <span>Payment gateway</span>
              <span className="text-ash-900">Paystack</span>
            </div>
          </div>

          <div className="flex justify-between items-baseline">
            <span className="text-sm font-semibold text-ash-900">Total</span>
            <span className="font-mono tabular-nums text-xl font-bold text-ash-900">{formatNgn(cartTotal)}</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full h-12 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700 transition-colors inline-flex items-center justify-center gap-2"
          >
            Proceed to Checkout
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-xs text-ash-500 leading-relaxed">
            Choose Buy and Pay Now, Pay Small Small (from ₦5,000 daily), or Buy Now Pay Later on the next step.
          </p>
        </aside>
      </div>
    </main>
  );
}
