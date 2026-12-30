import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, CreditCard, Lock, ShieldCheck, Wallet } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  calculateInstallmentPlan,
  formatDisplayDate,
  formatNgn,
  MIN_DAILY_INSTALLMENT_NGN,
} from '../lib/paymentMath';
import {
  fetchPaystackConfig,
  generatePaymentReference,
  initializePaystackPayment,
  type PaystackConfigStatus,
} from '../lib/paystack';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import type { InstallmentFrequency, PaymentMethod } from '../types';

export function CheckoutPage() {
  const { navigate, goBack } = useRouter();
  const {
    cart,
    cartTotal,
    clearCart,
    user,
    signInWithGoogle,
    checkoutDraft,
    setCheckoutDraft,
    notify,
  } = useStore();

  const [paystackConfig, setPaystackConfig] = useState<PaystackConfigStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void fetchPaystackConfig().then(setPaystackConfig);
  }, []);

  if (cart.length === 0) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-ash-900">Your cart is empty</h1>
        <p className="text-sm text-ash-500">Add household items to your cart before proceeding to checkout.</p>
        <button
          type="button"
          onClick={() => navigate('/store')}
          className="px-6 py-3 bg-ash-900 text-white text-sm font-medium"
        >
          Browse Store
        </button>
      </main>
    );
  }

  const method = checkoutDraft.paymentMethod;
  const installmentCalc = calculateInstallmentPlan(
    cartTotal,
    checkoutDraft.frequency,
    checkoutDraft.customInstallmentAmount
  );

  const amountDueToday =
    method === 'buy_now'
      ? cartTotal
      : method === 'pay_small_small'
        ? Math.min(cartTotal, Math.max(MIN_DAILY_INSTALLMENT_NGN, checkoutDraft.customInstallmentAmount))
        : 0;

  const setMethod = (next: PaymentMethod) => {
    setCheckoutDraft((prev) => ({ ...prev, paymentMethod: next }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }

    const customerName = checkoutDraft.customerName.trim();
    const customerEmail = (checkoutDraft.customerEmail || user.email || '').trim();
    const customerPhone = checkoutDraft.customerPhone.trim();
    const deliveryAddress = checkoutDraft.deliveryAddress.trim();

    if (!customerName || !customerEmail || !customerPhone || !deliveryAddress) {
      notify('Please complete all customer and delivery fields.', 'error');
      return;
    }

    if (method === 'pay_small_small' && !installmentCalc.isValid) {
      notify(installmentCalc.validationError || 'Invalid installment amount.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const planId =
        method === 'pay_small_small'
          ? `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
          : undefined;

      const orderDoc: Record<string, unknown> = {
        id: orderId,
        userId: user.uid,
        customerName: customerName.slice(0, 120),
        customerEmail: customerEmail.slice(0, 160),
        customerPhone: customerPhone.slice(0, 32),
        deliveryAddress: deliveryAddress.slice(0, 240),
        items: cart.map((item) => ({
          productId: item.productId,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
        })),
        totalAmount: cartTotal,
        amountPaid: 0,
        balanceRemaining: cartTotal,
        paymentMethod: method,
        orderStatus: 'pending',
        paymentStatus: 'unpaid',
        financingStatus: method === 'bnpl' ? 'application_submitted' : 'not_applicable',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (planId) orderDoc.installmentPlanId = planId;
      if (method === 'bnpl' && checkoutDraft.bnplNote.trim()) {
        orderDoc.bnplProviderNote = checkoutDraft.bnplNote.trim().slice(0, 400);
      }

      await setDoc(doc(db, 'orders', orderId), orderDoc);

      if (method === 'pay_small_small' && planId) {
        await setDoc(doc(db, 'storeInstallmentPlans', planId), {
          id: planId,
          orderId,
          userId: user.uid,
          customerName: customerName.slice(0, 120),
          customerEmail: customerEmail.slice(0, 160),
          totalAmount: cartTotal,
          amountPaid: 0,
          balanceRemaining: cartTotal,
          frequency: checkoutDraft.frequency,
          installmentAmount: installmentCalc.installmentAmount,
          totalInstallments: installmentCalc.totalInstallments,
          paidInstallments: 0,
          estimatedCompletionDate: installmentCalc.estimatedCompletionDate,
          nextDueDate: installmentCalc.nextDueDate,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // BNPL does NOT treat regular Paystack payments as approved credit!
      if (method === 'bnpl') {
        clearCart();
        notify(
          'BNPL financing application submitted. Financing status, payment status, and order status are tracked separately in My Account.',
          'success'
        );
        navigate('/account?tab=orders');
        return;
      }

      // Buy Now or Pay Small Small first installment via Paystack
      const payRef = generatePaymentReference(method === 'buy_now' ? 'ORD' : 'PSS');
      const purpose = method === 'buy_now' ? 'store_buy_now' : 'store_installment';
      const targetType = method === 'buy_now' ? 'order' : 'store_installment';
      const targetId = method === 'buy_now' ? orderId : planId!;

      try {
        const init = await initializePaystackPayment({
          email: customerEmail,
          amountNgn: amountDueToday,
          purpose,
          targetId,
          targetLabel:
            method === 'buy_now'
              ? `Order ${orderId}`
              : `First ${checkoutDraft.frequency} installment (${orderId})`,
          reference: payRef,
          callbackUrl: `${window.location.origin}/account?verifyRef=${encodeURIComponent(payRef)}&targetType=${targetType}&targetId=${encodeURIComponent(targetId)}&orderId=${encodeURIComponent(orderId)}`,
        });
        clearCart();
        notify('Redirecting to secure Paystack checkout...', 'info');
        window.location.assign(init.authorizationUrl);
        return;
      } catch (payErr) {
        clearCart();
        const msg = payErr instanceof Error ? payErr.message : 'Paystack is not configured yet.';
        notify(`Order saved as Unpaid/Pending. ${msg}`, 'info');
        navigate('/account?tab=orders');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1 border-b border-ash-200 pb-4">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 text-xs text-ash-500 hover:text-ash-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to cart
        </button>
        <h1 className="font-display text-3xl font-bold text-ash-900">Checkout</h1>
      </div>

      {paystackConfig && !paystackConfig.configured && (
        <div className="bg-blush-50 border border-blush-200 px-4 py-3 text-sm text-blush-900">
          Paystack secret key is not set yet. Orders and installment plans will be saved as{' '}
          <strong>Pending / Unpaid</strong> until <code className="font-mono text-xs">PAYSTACK_SECRET_KEY</code> is added in Settings &gt; Secrets.
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-8 space-y-6">
          {/* Customer Details */}
          <div className="bg-white border border-ash-200 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-ash-900">1. Customer & Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-ash-600 block mb-1">Full Name</label>
                <input
                  required
                  value={checkoutDraft.customerName}
                  onChange={(e) => setCheckoutDraft((p) => ({ ...p, customerName: e.target.value }))}
                  placeholder="Enter full name"
                  className="w-full h-11 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-ash-600 block mb-1">Email Address</label>
                <input
                  required
                  type="email"
                  value={checkoutDraft.customerEmail || user?.email || ''}
                  onChange={(e) => setCheckoutDraft((p) => ({ ...p, customerEmail: e.target.value }))}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-ash-600 block mb-1">Phone Number</label>
                <input
                  required
                  type="tel"
                  value={checkoutDraft.customerPhone}
                  onChange={(e) => setCheckoutDraft((p) => ({ ...p, customerPhone: e.target.value }))}
                  placeholder="081..."
                  className="w-full h-11 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-ash-600 block mb-1">Delivery Address (or Iwofe Pickup)</label>
                <input
                  required
                  value={checkoutDraft.deliveryAddress}
                  onChange={(e) => setCheckoutDraft((p) => ({ ...p, deliveryAddress: e.target.value }))}
                  placeholder="Street, area, Port Harcourt"
                  className="w-full h-11 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Payment Option Selector */}
          <div className="bg-white border border-ash-200 p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-ash-900">2. Choose Checkout Option (Paystack)</h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: 'buy_now' as const,
                  title: 'Buy and Pay Now',
                  desc: 'Pay full total via Paystack',
                  icon: CreditCard,
                },
                {
                  id: 'pay_small_small' as const,
                  title: 'Pay Small Small',
                  desc: 'From ₦5,000 daily schedule',
                  icon: Wallet,
                },
                {
                  id: 'bnpl' as const,
                  title: 'Buy Now Pay Later',
                  desc: 'Financing approval workflow',
                  icon: CalendarClock,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = method === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMethod(opt.id)}
                    className={`p-4 border text-left transition-colors space-y-1.5 ${
                      active
                        ? 'border-blush-500 bg-blush-50'
                        : 'border-ash-200 bg-white hover:border-ash-400'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-blush-700' : 'text-ash-500'}`} />
                    <p className="font-display text-sm font-semibold text-ash-900">{opt.title}</p>
                    <p className="text-xs text-ash-500">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            {method === 'pay_small_small' && (
              <div className="bg-ash-50 border border-ash-200 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-ash-600 block mb-1">Installment Frequency</label>
                    <select
                      value={checkoutDraft.frequency}
                      onChange={(e) =>
                        setCheckoutDraft((p) => ({
                          ...p,
                          frequency: e.target.value as InstallmentFrequency,
                        }))
                      }
                      className="w-full h-10 px-3 bg-white border border-ash-200 text-sm"
                    >
                      <option value="daily">Daily (min ₦5,000)</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-ash-600 block mb-1">Custom Payment Amount (₦)</label>
                    <input
                      type="number"
                      min={MIN_DAILY_INSTALLMENT_NGN}
                      step={1000}
                      value={checkoutDraft.customInstallmentAmount}
                      onChange={(e) =>
                        setCheckoutDraft((p) => ({
                          ...p,
                          customInstallmentAmount: Number(e.target.value),
                        }))
                      }
                      className="w-full h-10 px-3 bg-white border border-ash-200 font-mono tabular-nums text-sm"
                    />
                  </div>
                </div>

                {!installmentCalc.isValid ? (
                  <p className="text-xs text-red-700 font-medium">{installmentCalc.validationError}</p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-ash-200 py-3">
                      <div>
                        <p className="text-ash-500">Per payment</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">
                          {formatNgn(installmentCalc.installmentAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-ash-500">Installments</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">
                          {installmentCalc.totalInstallments} {checkoutDraft.frequency}
                        </p>
                      </div>
                      <div>
                        <p className="text-ash-500">Balance after 1st</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">
                          {formatNgn(Math.max(0, cartTotal - amountDueToday))}
                        </p>
                      </div>
                      <div>
                        <p className="text-ash-500">Est. completion</p>
                        <p className="font-semibold text-ash-900">
                          {formatDisplayDate(installmentCalc.estimatedCompletionDate)}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-56 overflow-y-auto border border-ash-200 bg-white">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-ash-100 text-ash-600 sticky top-0">
                          <tr>
                            <th className="py-2 px-3 font-medium">#</th>
                            <th className="py-2 px-3 font-medium">Due Date</th>
                            <th className="py-2 px-3 font-medium text-right">Amount</th>
                            <th className="py-2 px-3 font-medium text-right">Balance Left</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ash-100">
                          {installmentCalc.schedule.map((row) => (
                            <tr key={row.index}>
                              <td className="py-1.5 px-3 font-mono tabular-nums">{row.index}</td>
                              <td className="py-1.5 px-3">{formatDisplayDate(row.dueDate)}</td>
                              <td className="py-1.5 px-3 text-right font-mono tabular-nums">{formatNgn(row.amount)}</td>
                              <td className="py-1.5 px-3 text-right font-mono tabular-nums text-ash-600">
                                {formatNgn(row.remainingBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {method === 'bnpl' && (
              <div className="bg-ash-50 border border-ash-200 p-5 space-y-3 text-sm text-ash-700">
                <p className="font-semibold text-ash-900">Buy Now Pay Later Financing Review</p>
                <p className="text-xs text-ash-600 leading-relaxed">
                  Submitting this order records your BNPL application separately from payment approval.
                  Financing status begins as <strong>Application Submitted</strong>, Payment status stays{' '}
                  <strong>Unpaid</strong>, and Order status stays <strong>Pending</strong> until credit
                  approval and Paystack provider settlement are verified.
                </p>
                <div>
                  <label className="text-xs font-medium text-ash-600 block mb-1">
                    Employer / Income / Preferred Tenor (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={checkoutDraft.bnplNote}
                    onChange={(e) => setCheckoutDraft((p) => ({ ...p, bnplNote: e.target.value }))}
                    placeholder="e.g. Monthly salary earner, prefer 3-month BNPL plan..."
                    className="w-full p-2.5 bg-white border border-ash-200 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Summary */}
        <aside className="lg:col-span-4 bg-white border border-ash-200 p-6 space-y-5 sticky top-28">
          <h2 className="font-display text-lg font-semibold text-ash-900">Order Summary</h2>
          <ul className="divide-y divide-ash-100 text-sm max-h-60 overflow-y-auto">
            {cart.map((item) => (
              <li key={item.productId} className="py-2.5 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-ash-900 font-medium truncate">{item.name}</p>
                  <p className="text-xs text-ash-500">Qty {item.quantity}</p>
                </div>
                <span className="font-mono tabular-nums text-ash-900 shrink-0">
                  {formatNgn(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-ash-200 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-ash-600">
              <span>Order Total</span>
              <span className="font-mono tabular-nums font-medium text-ash-900">{formatNgn(cartTotal)}</span>
            </div>
            <div className="flex justify-between text-ash-900 font-semibold text-base pt-1">
              <span>Due Today</span>
              <span className="font-mono tabular-nums text-blush-700">{formatNgn(amountDueToday)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || (method === 'pay_small_small' && !installmentCalc.isValid)}
            className="w-full h-12 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700 disabled:bg-ash-300 transition-colors inline-flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {!user
              ? 'Sign In with Google to Checkout'
              : submitting
                ? 'Processing...'
                : method === 'bnpl'
                  ? 'Submit BNPL Application'
                  : `Pay ${formatNgn(amountDueToday)} via Paystack`}
          </button>

          <div className="flex items-start gap-2 text-xs text-ash-500">
            <ShieldCheck className="w-4 h-4 text-blush-600 shrink-0 mt-0.5" />
            <span>Items are not marked fully paid until 100% of the order total is verified on Paystack.</span>
          </div>
        </aside>
      </form>
    </main>
  );
}
