import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  CreditCard,
  Download,
  LogOut,
  Package,
  Printer,
  RefreshCw,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BUSINESS_INFO } from '../lib/catalogDefaults';
import { formatDisplayDate, formatNgn } from '../lib/paymentMath';
import {
  generatePaymentReference,
  generateReceiptNumber,
  initializePaystackPayment,
  verifyPaystackPayment,
} from '../lib/paystack';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import type {
  InspectionBooking,
  Order,
  PaymentPurpose,
  PaymentRecord,
  PropertyReservation,
  StoreInstallmentPlan,
} from '../types';

type TabKey = 'orders' | 'installments' | 'inspections' | 'properties' | 'payments' | 'profile';

export function CustomerDashboardPage() {
  const { queryParams, navigate } = useRouter();
  const { user, profile, authReady, signInWithGoogle, signOut, refreshProfile, notify } = useStore();

  const initialTab = (queryParams.get('tab') as TabKey) || 'orders';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [plans, setPlans] = useState<StoreInstallmentPlan[]>([]);
  const [inspections, setInspections] = useState<InspectionBooking[]>([]);
  const [reservations, setReservations] = useState<PropertyReservation[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PaymentRecord | null>(null);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
      setAddress(profile.address || '');
      setCity(profile.city || '');
      setStateName(profile.state || '');
    }
  }, [profile]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const uid = user.uid;
      const [ordSnap, planSnap, inspSnap, resSnap, paySnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'storeInstallmentPlans'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'inspectionBookings'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'propertyReservations'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'payments'), where('userId', '==', uid), limit(80))),
      ]);
      setOrders(ordSnap.docs.map((d) => d.data() as Order));
      setPlans(planSnap.docs.map((d) => d.data() as StoreInstallmentPlan));
      setInspections(inspSnap.docs.map((d) => d.data() as InspectionBooking));
      setReservations(resSnap.docs.map((d) => d.data() as PropertyReservation));
      setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'customer_portal');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void loadAccountData();
    }
  }, [authReady, user, loadAccountData]);

  // Verify Paystack return callback server-side (NEVER trust client redirect params alone)
  const verifyRef = queryParams.get('verifyRef') || queryParams.get('reference') || queryParams.get('trxref');
  const targetType = queryParams.get('targetType');
  const targetId = queryParams.get('targetId');
  const linkedOrderId = queryParams.get('orderId');

  useEffect(() => {
    if (!authReady || !user || !verifyRef) return;
    let cancelled = false;

    const runVerification = async () => {
      setVerifying(true);
      try {
        const verified = await verifyPaystackPayment(verifyRef);
        if (cancelled) return;

        // Idempotent check: skip if payment doc keyed by reference already exists
        const payDocRef = doc(db, 'payments', verified.reference);
        const existingPay = await getDoc(payDocRef);

        if (verified.status === 'success' && !existingPay.exists()) {
          const division: 'store' | 'real_estate' =
            targetType === 'inspection' || targetType === 'reservation' ? 'real_estate' : 'store';
          const purpose: PaymentPurpose =
            (verified.metadata?.purpose as PaymentPurpose) ||
            (division === 'store' ? 'store_buy_now' : 'property_deposit');

          await setDoc(payDocRef, {
            id: verified.reference,
            reference: verified.reference,
            userId: user.uid,
            customerName: (profile?.fullName || user.displayName || 'Customer').slice(0, 120),
            customerEmail: (verified.customerEmail || user.email || '').slice(0, 160),
            division,
            purpose,
            targetId: (targetId || String(verified.metadata?.targetId || 'general')).replace(/[^a-zA-Z0-9_-]/g, '_'),
            targetLabel: String(verified.metadata?.targetLabel || `Paystack payment ${verified.reference}`).slice(0, 180),
            amount: verified.amountNgn,
            currency: 'NGN',
            channel: (verified.channel || 'card').slice(0, 40),
            status: 'success',
            gatewayResponse: (verified.gatewayResponse || 'Approved').slice(0, 240),
            verifiedByServer: true,
            receiptNumber: generateReceiptNumber(),
            createdAt: serverTimestamp(),
          });

          // Synchronize target record
          if (targetType === 'order' && targetId) {
            const ordRef = doc(db, 'orders', targetId);
            const ordSnap = await getDoc(ordRef);
            if (ordSnap.exists()) {
              const ord = ordSnap.data() as Order;
              const nextPaid = Math.min(ord.totalAmount, ord.amountPaid + verified.amountNgn);
              const nextBalance = Math.max(0, ord.totalAmount - nextPaid);
              await updateDoc(ordRef, {
                amountPaid: nextPaid,
                balanceRemaining: nextBalance,
                paymentStatus: nextBalance === 0 ? 'paid' : 'partial',
                lastPaystackReference: verified.reference,
                updatedAt: serverTimestamp(),
              });
            }
          } else if (targetType === 'store_installment' && targetId) {
            const planRef = doc(db, 'storeInstallmentPlans', targetId);
            const planSnap = await getDoc(planRef);
            if (planSnap.exists()) {
              const plan = planSnap.data() as StoreInstallmentPlan;
              const nextPaid = Math.min(plan.totalAmount, plan.amountPaid + verified.amountNgn);
              const nextBalance = Math.max(0, plan.totalAmount - nextPaid);
              await updateDoc(planRef, {
                amountPaid: nextPaid,
                balanceRemaining: nextBalance,
                paidInstallments: plan.paidInstallments + 1,
                status: nextBalance === 0 ? 'completed' : 'active',
                updatedAt: serverTimestamp(),
              });
              const ordId = linkedOrderId || plan.orderId;
              const ordRef = doc(db, 'orders', ordId);
              const ordSnap = await getDoc(ordRef);
              if (ordSnap.exists()) {
                const ord = ordSnap.data() as Order;
                const ordPaid = Math.min(ord.totalAmount, ord.amountPaid + verified.amountNgn);
                const ordBal = Math.max(0, ord.totalAmount - ordPaid);
                await updateDoc(ordRef, {
                  amountPaid: ordPaid,
                  balanceRemaining: ordBal,
                  paymentStatus: ordBal === 0 ? 'paid' : 'partial',
                  lastPaystackReference: verified.reference,
                  updatedAt: serverTimestamp(),
                });
              }
            }
          } else if (targetType === 'inspection' && targetId) {
            await updateDoc(doc(db, 'inspectionBookings', targetId), {
              feePaymentStatus: 'paid',
              paystackReference: verified.reference,
              updatedAt: serverTimestamp(),
            });
          } else if (targetType === 'reservation' && targetId) {
            const resRef = doc(db, 'propertyReservations', targetId);
            const resSnap = await getDoc(resRef);
            if (resSnap.exists()) {
              const r = resSnap.data() as PropertyReservation;
              const nextPaid = Math.min(r.totalPrice, r.amountPaid + verified.amountNgn);
              const nextBalance = Math.max(0, r.totalPrice - nextPaid);
              await updateDoc(resRef, {
                amountPaid: nextPaid,
                balanceRemaining: nextBalance,
                paymentStatus:
                  nextBalance === 0
                    ? 'fully_paid'
                    : nextPaid >= r.requiredDeposit && r.paymentMode === 'deposit_only'
                      ? 'deposit_paid'
                      : 'in_progress',
                reservationStatus: r.reservationStatus === 'pending_deposit' ? 'pending_approval' : r.reservationStatus,
                lastPaystackReference: verified.reference,
                updatedAt: serverTimestamp(),
              });
            }
          }

          notify(`Payment ${verified.reference} verified (${formatNgn(verified.amountNgn)}).`, 'success');
        } else if (verified.status === 'success' && existingPay.exists()) {
          notify('Payment already verified and recorded.', 'info');
        } else {
          notify(`Paystack transaction status: ${verified.status}.`, 'error');
        }

        await loadAccountData();
        navigate('/account?tab=payments', { replace: true });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to verify transaction.', 'error');
      } finally {
        if (!cancelled) setVerifying(false);
      }
    };

    void runVerification();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, verifyRef, targetType, targetId, linkedOrderId, profile, loadAccountData, navigate, notify]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        fullName: fullName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 32),
        address: address.trim().slice(0, 240),
        city: city.trim().slice(0, 80),
        state: stateName.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      notify('Profile updated.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLaunchPayment = async (opts: {
    amountNgn: number;
    purpose: PaymentPurpose;
    targetType: 'order' | 'store_installment' | 'inspection' | 'reservation';
    targetId: string;
    targetLabel: string;
    orderId?: string;
    prefix: string;
  }) => {
    if (!user?.email) return;
    const payRef = generatePaymentReference(opts.prefix);
    try {
      const cb = `${window.location.origin}/account?verifyRef=${encodeURIComponent(payRef)}&targetType=${opts.targetType}&targetId=${encodeURIComponent(opts.targetId)}${opts.orderId ? `&orderId=${encodeURIComponent(opts.orderId)}` : ''}`;
      const init = await initializePaystackPayment({
        email: user.email,
        amountNgn: opts.amountNgn,
        purpose: opts.purpose,
        targetId: opts.targetId,
        targetLabel: opts.targetLabel,
        reference: payRef,
        callbackUrl: cb,
      });
      window.location.assign(init.authorizationUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start Paystack payment.', 'error');
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-ash-500">
        Loading your account...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-ash-200 p-8 text-center space-y-5">
          <img
            src={BUSINESS_INFO.logo}
            alt={BUSINESS_INFO.name}
            className="w-16 h-16 rounded-full mx-auto object-cover border border-blush-300"
          />
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-ash-900">Customer Portal</h1>
            <p className="text-sm text-ash-500">
              Sign in with Google to track store orders, Pay Small Small installments, property inspections, and receipts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full h-12 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700 transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      </main>
    );
  }

  const totalOutstandingStore = plans.reduce((sum, p) => sum + p.balanceRemaining, 0);
  const totalOutstandingProperty = reservations.reduce((sum, r) => sum + r.balanceRemaining, 0);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ash-200 pb-4 no-print">
        <div>
          <h1 className="font-display text-3xl font-bold text-ash-900">
            Welcome, {profile?.fullName || user.displayName || 'Customer'}
          </h1>
          <p className="text-sm text-ash-500 mt-0.5">{user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAccountData()}
            className="inline-flex items-center gap-1.5 h-10 px-3 border border-ash-200 text-xs font-medium text-ash-700 hover:bg-ash-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 h-10 px-3 border border-ash-200 text-xs font-medium text-ash-700 hover:text-red-700"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {verifying && (
        <div className="bg-blush-50 border border-blush-200 px-4 py-3 text-sm text-blush-800">
          Verifying your Paystack transaction with the server...
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-ash-200 p-4">
          <p className="text-xs text-ash-500">Store Orders</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-ash-900 mt-1">{orders.length}</p>
        </div>
        <div className="bg-white border border-ash-200 p-4">
          <p className="text-xs text-ash-500">Store Balance Left</p>
          <p className="font-mono tabular-nums text-xl font-bold text-blush-700 mt-1">
            {formatNgn(totalOutstandingStore)}
          </p>
        </div>
        <div className="bg-white border border-ash-200 p-4">
          <p className="text-xs text-ash-500">Inspection Requests</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-ash-900 mt-1">{inspections.length}</p>
        </div>
        <div className="bg-white border border-ash-200 p-4">
          <p className="text-xs text-ash-500">Property Balance Left</p>
          <p className="font-mono tabular-nums text-xl font-bold text-ash-900 mt-1">
            {formatNgn(totalOutstandingProperty)}
          </p>
        </div>
      </section>

      {/* Tab Bar */}
      <div className="flex overflow-x-auto gap-1 border-b border-ash-200 no-print">
        {[
          { key: 'orders' as const, label: 'Orders & BNPL', icon: Package },
          { key: 'installments' as const, label: 'Pay Small Small', icon: Wallet },
          { key: 'inspections' as const, label: 'Inspections', icon: Calendar },
          { key: 'properties' as const, label: 'Properties', icon: Building2 },
          { key: 'payments' as const, label: 'Payments & Receipts', icon: CreditCard },
          { key: 'profile' as const, label: 'Profile', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-blush-500 text-blush-700'
                  : 'border-transparent text-ash-600 hover:text-ash-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <section className="no-print">
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="bg-ash-50 border border-ash-200 p-8 text-center text-sm text-ash-500">
                No store orders yet. Visit the store to place your first order.
              </div>
            ) : (
              orders.map((ord) => (
                <div key={ord.id} className="bg-white border border-ash-200 p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-ash-500">{ord.id}</p>
                      <p className="font-display text-base font-semibold text-ash-900">
                        {ord.items.map((i) => `${i.name} (×${i.quantity})`).join(', ')}
                      </p>
                    </div>
                    <p className="font-mono tabular-nums text-lg font-bold text-ash-900">
                      {formatNgn(ord.totalAmount)}
                    </p>
                  </div>

                  {/* Separate tracking for Order, Payment, and BNPL Financing */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-ash-100 py-3">
                    <div>
                      <p className="text-ash-500">Order Status</p>
                      <p className="font-medium text-ash-900 capitalize">{ord.orderStatus.replace(/_/g, ' ')}</p>
                    </div>
                    <div>
                      <p className="text-ash-500">Payment Status</p>
                      <p className="font-medium text-blush-700 capitalize">{ord.paymentStatus.replace(/_/g, ' ')}</p>
                    </div>
                    <div>
                      <p className="text-ash-500">Financing Status</p>
                      <p className="font-medium text-ash-900 capitalize">{ord.financingStatus.replace(/_/g, ' ')}</p>
                    </div>
                    <div>
                      <p className="text-ash-500">Balance Left</p>
                      <p className="font-mono tabular-nums font-semibold text-ash-900">
                        {formatNgn(ord.balanceRemaining)}
                      </p>
                    </div>
                  </div>

                  {ord.paymentMethod !== 'bnpl' && ord.balanceRemaining > 0 && ord.orderStatus !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleLaunchPayment({
                          amountNgn: ord.balanceRemaining,
                          purpose: 'store_buy_now',
                          targetType: 'order',
                          targetId: ord.id,
                          targetLabel: `Balance for order ${ord.id}`,
                          prefix: 'ORD',
                        })
                      }
                      className="h-9 px-4 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700"
                    >
                      Pay Balance ({formatNgn(ord.balanceRemaining)}) via Paystack
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'installments' && (
          <div className="space-y-4">
            {plans.length === 0 ? (
              <div className="bg-ash-50 border border-ash-200 p-8 text-center text-sm text-ash-500">
                No active Pay Small Small plans yet. Select Pay Small Small at checkout to start from ₦5,000 daily.
              </div>
            ) : (
              plans.map((plan) => {
                const pct = plan.totalAmount > 0 ? Math.min(100, Math.round((plan.amountPaid / plan.totalAmount) * 100)) : 0;
                const nextPay = Math.min(plan.balanceRemaining, plan.installmentAmount);
                return (
                  <div key={plan.id} className="bg-white border border-ash-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-ash-500">{plan.id} · Order {plan.orderId}</p>
                        <p className="font-display text-base font-semibold text-ash-900 capitalize">
                          {plan.frequency} Plan · {formatNgn(plan.installmentAmount)} / payment
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-blush-700 capitalize">{plan.status}</span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-ash-600">
                        <span>Paid: <strong className="font-mono tabular-nums">{formatNgn(plan.amountPaid)}</strong></span>
                        <span>{pct}% of <strong className="font-mono tabular-nums">{formatNgn(plan.totalAmount)}</strong></span>
                      </div>
                      <div className="w-full h-2.5 bg-ash-100 overflow-hidden">
                        <div className="h-full bg-blush-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-ash-600">
                      <div>
                        <p>Balance Remaining</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">{formatNgn(plan.balanceRemaining)}</p>
                      </div>
                      <div>
                        <p>Payments Made</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">
                          {plan.paidInstallments} / {plan.totalInstallments}
                        </p>
                      </div>
                      <div>
                        <p>Next Due</p>
                        <p className="font-semibold text-ash-900">
                          {plan.nextDueDate ? formatDisplayDate(plan.nextDueDate) : '—'}
                        </p>
                      </div>
                      <div>
                        <p>Est. Completion</p>
                        <p className="font-semibold text-ash-900">
                          {formatDisplayDate(plan.estimatedCompletionDate)}
                        </p>
                      </div>
                    </div>

                    {plan.balanceRemaining > 0 && plan.status === 'active' && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleLaunchPayment({
                            amountNgn: nextPay,
                            purpose: 'store_installment',
                            targetType: 'store_installment',
                            targetId: plan.id,
                            orderId: plan.orderId,
                            targetLabel: `Installment payment (${plan.id})`,
                            prefix: 'PSS',
                          })
                        }
                        className="h-10 px-4 bg-blush-600 text-white text-xs font-medium hover:bg-blush-700"
                      >
                        Pay Next Installment ({formatNgn(nextPay)}) via Paystack
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'inspections' && (
          <div className="space-y-4">
            {inspections.length === 0 ? (
              <div className="bg-ash-50 border border-ash-200 p-8 text-center text-sm text-ash-500">
                No property inspection bookings yet.
              </div>
            ) : (
              inspections.map((b) => (
                <div key={b.id} className="bg-white border border-ash-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-ash-500">{b.id}</p>
                    <p className="font-display text-base font-semibold text-ash-900">{b.propertyTitle}</p>
                    <p className="text-xs text-ash-600">
                      Date: <strong>{b.preferredDate}</strong> · Time: <strong>{b.preferredTime}</strong> · Status:{' '}
                      <strong className="capitalize text-blush-700">{b.status}</strong> · Fee:{' '}
                      <strong className="capitalize">{b.feePaymentStatus}</strong>
                    </p>
                    {b.adminNote && <p className="text-xs text-ash-500">Admin note: {b.adminNote}</p>}
                  </div>
                  {b.inspectionFee > 0 && b.feePaymentStatus === 'unpaid' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleLaunchPayment({
                          amountNgn: b.inspectionFee,
                          purpose: 'property_inspection',
                          targetType: 'inspection',
                          targetId: b.id,
                          targetLabel: `Inspection fee: ${b.propertyTitle}`,
                          prefix: 'INSP',
                        })
                      }
                      className="h-10 px-4 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700 shrink-0"
                    >
                      Pay Fee ({formatNgn(b.inspectionFee)})
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'properties' && (
          <div className="space-y-4">
            {reservations.length === 0 ? (
              <div className="bg-ash-50 border border-ash-200 p-8 text-center text-sm text-ash-500">
                No property reservations or installment plans yet.
              </div>
            ) : (
              reservations.map((r) => {
                const dueNow =
                  r.amountPaid === 0
                    ? r.requiredDeposit > 0
                      ? r.requiredDeposit
                      : r.totalPrice
                    : Math.min(r.balanceRemaining, r.installmentAmount || r.balanceRemaining);
                return (
                  <div key={r.id} className="bg-white border border-ash-200 p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-ash-500">{r.id}</p>
                        <p className="font-display text-base font-semibold text-ash-900">{r.propertyTitle}</p>
                      </div>
                      <p className="font-mono tabular-nums text-lg font-bold text-ash-900">{formatNgn(r.totalPrice)}</p>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-ash-100 py-3">
                      <div>
                        <p className="text-ash-500">Reservation Status</p>
                        <p className="font-medium capitalize text-ash-900">{r.reservationStatus.replace(/_/g, ' ')}</p>
                      </div>
                      <div>
                        <p className="text-ash-500">Payment Status</p>
                        <p className="font-medium capitalize text-blush-700">{r.paymentStatus.replace(/_/g, ' ')}</p>
                      </div>
                      <div>
                        <p className="text-ash-500">Amount Paid</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">{formatNgn(r.amountPaid)}</p>
                      </div>
                      <div>
                        <p className="text-ash-500">Balance Left</p>
                        <p className="font-mono tabular-nums font-semibold text-ash-900">{formatNgn(r.balanceRemaining)}</p>
                      </div>
                    </div>
                    {r.balanceRemaining > 0 && r.reservationStatus !== 'rejected' && r.reservationStatus !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleLaunchPayment({
                            amountNgn: dueNow,
                            purpose: r.amountPaid === 0 ? 'property_deposit' : 'property_installment',
                            targetType: 'reservation',
                            targetId: r.id,
                            targetLabel: `${r.amountPaid === 0 ? 'Deposit' : 'Installment'}: ${r.propertyTitle}`,
                            prefix: 'PROP',
                          })
                        }
                        className="h-10 px-4 bg-blush-600 text-white text-xs font-medium hover:bg-blush-700"
                      >
                        Pay {formatNgn(dueNow)} via Paystack
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="bg-white border border-ash-200 overflow-x-auto">
            {payments.length === 0 ? (
              <p className="p-8 text-center text-sm text-ash-500">No verified payments recorded yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-ash-50 border-b border-ash-200 text-xs text-ash-600">
                  <tr>
                    <th className="py-3 px-4 font-medium">Receipt</th>
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-4 font-medium">Description</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ash-100">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-3 px-4 font-mono text-xs text-ash-700">{pay.receiptNumber}</td>
                      <td className="py-3 px-4 font-mono text-xs text-ash-500">{pay.reference}</td>
                      <td className="py-3 px-4 text-ash-900">{pay.targetLabel}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{formatNgn(pay.amount)}</td>
                      <td className="py-3 px-4 text-xs capitalize text-blush-700">{pay.status}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(pay)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-ash-800 hover:text-blush-700"
                        >
                          <Download className="w-3.5 h-3.5" /> Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="bg-white border border-ash-200 p-6 max-w-xl space-y-4">
            <h2 className="font-display text-lg font-semibold text-ash-900">Account Details</h2>
            <div>
              <label className="text-xs text-ash-600 block mb-1">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-ash-600 block mb-1">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-ash-600 block mb-1">Default Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-ash-600 block mb-1">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-ash-600 block mb-1">State</label>
                <input
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="h-11 px-6 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700 disabled:bg-ash-300"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        )}
      </section>

      {/* Printable Receipt Modal */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full border border-ash-200 p-6 sm:p-8 space-y-5 relative">
            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              aria-label="Close receipt"
              className="absolute top-4 right-4 text-ash-400 hover:text-ash-900 no-print"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-ash-200 pb-4">
              <img
                src={BUSINESS_INFO.logo}
                alt={BUSINESS_INFO.name}
                className="w-12 h-12 rounded-full object-cover border border-blush-300"
              />
              <div>
                <h3 className="font-display text-lg font-bold text-ash-900">{BUSINESS_INFO.name}</h3>
                <p className="text-xs text-ash-500">{BUSINESS_INFO.address}</p>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-ash-500">Receipt No.</span>
                <span className="font-mono font-semibold text-ash-900">{activeReceipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ash-500">Paystack Reference</span>
                <span className="font-mono text-xs text-ash-900">{activeReceipt.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ash-500">Customer</span>
                <span className="text-ash-900">{activeReceipt.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ash-500">Description</span>
                <span className="text-ash-900 text-right max-w-[60%]">{activeReceipt.targetLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ash-500">Channel</span>
                <span className="capitalize text-ash-900">{activeReceipt.channel || 'Paystack'}</span>
              </div>
              <div className="flex justify-between border-t border-ash-200 pt-3 text-base">
                <span className="font-semibold text-ash-900">Amount Verified</span>
                <span className="font-mono tabular-nums font-bold text-blush-700">
                  {formatNgn(activeReceipt.amount)}
                </span>
              </div>
            </div>

            <div className="flex gap-3 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 h-10 bg-ash-900 text-white text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-ash-800"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="h-10 px-4 border border-ash-300 text-xs font-medium text-ash-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
