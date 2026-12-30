import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Calendar,
  Check,
  MapPin,
  Maximize2,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { calculateInstallmentPlan, formatDisplayDate, formatNgn } from '../lib/paymentMath';
import { generatePaymentReference, initializePaystackPayment } from '../lib/paystack';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import type { InstallmentFrequency } from '../types';
import { VisualAsset } from '../components/VisualAsset';

export function PropertyDetailPage({ slug }: { slug: string }) {
  const { goBack, navigate } = useRouter();
  const { properties, user, profile, signInWithGoogle, notify } = useStore();

  const property = useMemo(
    () => properties.find((p) => p.slug === slug || p.id === slug),
    [properties, slug]
  );

  const [activeTab, setActiveTab] = useState<'inspect' | 'reserve'>('inspect');
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Inspection form
  const [name, setName] = useState(profile?.fullName || user?.displayName || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('11:00');
  const [notes, setNotes] = useState('');

  // Reservation / Deposit form
  const [paymentMode, setPaymentMode] = useState<'deposit_only' | 'installment_plan' | 'full_payment'>(
    property?.allowInstallments ? 'installment_plan' : 'deposit_only'
  );
  const [frequency, setFrequency] = useState<InstallmentFrequency>(property?.defaultFrequency || 'monthly');
  const [installmentAmt, setInstallmentAmt] = useState<number>(property?.defaultInstallmentAmount || 500000);

  if (!property) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-ash-900">Property not found</h1>
        <button
          type="button"
          onClick={() => navigate('/real-estate')}
          className="px-5 py-2.5 bg-ash-900 text-white text-sm font-medium"
        >
          Back to Real Estate
        </button>
      </main>
    );
  }

  const images = property.imageUrls && property.imageUrls.length > 0 ? property.imageUrls : [undefined];
  const remainingAfterDeposit = Math.max(0, property.price - property.requiredDeposit);
  const planPreview = calculateInstallmentPlan(
    property.price,
    frequency,
    installmentAmt || 5000,
    property.requiredDeposit
  );

  const handleBookInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const cleanName = (name || profile?.fullName || user.displayName || '').trim();
    const cleanEmail = (email || user.email || '').trim();
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanEmail || !cleanPhone || !preferredDate) {
      notify('Please complete name, phone, email, and preferred date.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const bookingId = `insp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isFree = property.inspectionFee <= 0;
      const bookingRef = doc(db, 'inspectionBookings', bookingId);

      await setDoc(bookingRef, {
        id: bookingId,
        propertyId: property.id,
        propertyTitle: property.title.slice(0, 160),
        userId: user.uid,
        customerName: cleanName.slice(0, 120),
        customerEmail: cleanEmail.slice(0, 160),
        customerPhone: cleanPhone.slice(0, 32),
        preferredDate: preferredDate.slice(0, 32),
        preferredTime: preferredTime.slice(0, 32),
        inspectionFee: property.inspectionFee,
        feePaymentStatus: isFree ? 'free' : 'unpaid',
        notes: notes.slice(0, 600),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!isFree) {
        const payRef = generatePaymentReference('INSP');
        try {
          const init = await initializePaystackPayment({
            email: cleanEmail,
            amountNgn: property.inspectionFee,
            purpose: 'property_inspection',
            targetId: bookingId,
            targetLabel: `Inspection: ${property.title}`,
            reference: payRef,
            callbackUrl: `${window.location.origin}/account?verifyRef=${encodeURIComponent(payRef)}&targetType=inspection&targetId=${encodeURIComponent(bookingId)}`,
          });
          notify('Redirecting to Paystack for inspection fee payment...', 'info');
          window.location.assign(init.authorizationUrl);
          return;
        } catch (payErr) {
          const msg = payErr instanceof Error ? payErr.message : 'Paystack is not configured yet.';
          notify(`Booking saved as Pending. ${msg}`, 'info');
        }
      } else {
        notify('Property inspection booking submitted! Track status in My Account.', 'success');
      }
      navigate('/account?tab=inspections');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'inspectionBookings');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReserveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (property.availability !== 'available') {
      notify('This property is currently reserved, sold, or rented.', 'error');
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const cleanName = (name || profile?.fullName || user.displayName || '').trim();
    const cleanEmail = (email || user.email || '').trim();
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanEmail || !cleanPhone) {
      notify('Please enter your name, email, and phone number.', 'error');
      return;
    }

    const dueNow =
      paymentMode === 'full_payment'
        ? property.price
        : property.requiredDeposit > 0
          ? property.requiredDeposit
          : Math.min(property.price, 500000);

    setSubmitting(true);
    try {
      const reservationId = `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'propertyReservations', reservationId), {
        id: reservationId,
        propertyId: property.id,
        propertyTitle: property.title.slice(0, 160),
        userId: user.uid,
        customerName: cleanName.slice(0, 120),
        customerEmail: cleanEmail.slice(0, 160),
        customerPhone: cleanPhone.slice(0, 32),
        totalPrice: property.price,
        requiredDeposit: property.requiredDeposit,
        amountPaid: 0,
        balanceRemaining: property.price,
        paymentMode,
        frequency: paymentMode === 'installment_plan' ? frequency : 'monthly',
        installmentAmount: paymentMode === 'installment_plan' ? installmentAmt : 0,
        durationCount: paymentMode === 'installment_plan' ? planPreview.totalInstallments : 0,
        nextDueDate: paymentMode === 'installment_plan' ? planPreview.nextDueDate : '',
        reservationStatus: 'pending_deposit',
        paymentStatus: 'unpaid',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const payRef = generatePaymentReference('PROP');
      const purpose = paymentMode === 'full_payment' ? 'property_full_payment' : 'property_deposit';
      try {
        const init = await initializePaystackPayment({
          email: cleanEmail,
          amountNgn: dueNow,
          purpose,
          targetId: reservationId,
          targetLabel: `${paymentMode === 'full_payment' ? 'Full Payment' : 'Deposit'}: ${property.title}`,
          reference: payRef,
          callbackUrl: `${window.location.origin}/account?verifyRef=${encodeURIComponent(payRef)}&targetType=reservation&targetId=${encodeURIComponent(reservationId)}`,
        });
        notify('Redirecting to Paystack to complete property deposit...', 'info');
        window.location.assign(init.authorizationUrl);
        return;
      } catch (payErr) {
        const msg = payErr instanceof Error ? payErr.message : 'Paystack is not configured yet.';
        notify(`Reservation created as Pending Deposit. ${msg}`, 'info');
      }

      navigate('/account?tab=properties');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'propertyReservations');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex items-center gap-2 text-sm text-ash-600 hover:text-ash-900"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to listings
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Gallery & Property Info */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <div className="aspect-[16/10] border border-ash-200 bg-ash-50 overflow-hidden">
              <VisualAsset
                imageUrl={images[activeImgIdx]}
                visualKey={property.visualKey || property.propertyType.toLowerCase()}
                alt={property.title}
                className="w-full h-full"
              />
            </div>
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
                    <VisualAsset imageUrl={url} visualKey={property.visualKey} alt={`${property.title} ${idx + 1}`} className="w-full h-full" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 border-b border-ash-200 pb-6">
            <div className="text-xs text-ash-500 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-blush-700">
                For {property.listingType === 'sale' ? 'Sale' : 'Rent'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{property.propertyType}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{property.availability}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ash-900">{property.title}</h1>
            <p className="text-sm text-ash-600 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blush-600 shrink-0" />
              {property.location}
            </p>
            <div className="flex flex-wrap items-center gap-6 pt-2 text-sm text-ash-700">
              {property.bedrooms > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <BedDouble className="w-4 h-4 text-ash-400" /> {property.bedrooms} Bedrooms
                </span>
              )}
              {property.bathrooms > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Bath className="w-4 h-4 text-ash-400" /> {property.bathrooms} Bathrooms
                </span>
              )}
              {property.sizeSqm && property.sizeSqm > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Maximize2 className="w-4 h-4 text-ash-400" /> {property.sizeSqm} sqm
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-ash-900">Property Overview</h2>
            <p className="text-sm text-ash-600 leading-relaxed">{property.description}</p>
          </div>

          {property.features && property.features.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-ash-900">Key Features</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-ash-700">
                {property.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-blush-600 shrink-0" /> {f}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {property.amenities && property.amenities.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-ash-900">Estate Amenities</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-ash-700">
                {property.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-ash-500 shrink-0" /> {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-ash-50 border border-ash-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-ash-500">Assigned Agent / Desk</p>
              <p className="font-display text-base font-semibold text-ash-900">{property.agentName}</p>
            </div>
            <a
              href={`tel:${property.agentPhone}`}
              className="inline-flex items-center gap-2 h-10 px-4 bg-white border border-ash-300 text-sm font-medium text-ash-900 hover:border-blush-500"
            >
              <Phone className="w-4 h-4 text-blush-600" />
              {property.agentPhone}
            </a>
          </div>
        </div>

        {/* Right Action Card: Book Inspection or Reserve / Deposit */}
        <aside className="lg:col-span-5 bg-white border border-ash-200 p-6 space-y-5 sticky top-28">
          <div className="space-y-1 border-b border-ash-100 pb-4">
            <p className="text-xs text-ash-500">
              {property.listingType === 'rent' ? 'Annual Rent' : 'Asking Price'}
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold text-ash-900">
              {formatNgn(property.price)}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ash-500 pt-1">
              <span>
                Deposit: <strong className="font-mono tabular-nums text-ash-800">{formatNgn(property.requiredDeposit)}</strong>
              </span>
              <span>
                Inspection Fee: <strong className="font-mono tabular-nums text-ash-800">{property.inspectionFee > 0 ? formatNgn(property.inspectionFee) : 'Free'}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-ash-100">
            <button
              type="button"
              onClick={() => setActiveTab('inspect')}
              className={`py-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'inspect' ? 'bg-white text-ash-900 shadow-sm' : 'text-ash-600 hover:text-ash-900'
              }`}
            >
              Book Inspection
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reserve')}
              className={`py-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'reserve' ? 'bg-white text-ash-900 shadow-sm' : 'text-ash-600 hover:text-ash-900'
              }`}
            >
              Deposit / Reserve
            </button>
          </div>

          {activeTab === 'inspect' ? (
            <form onSubmit={handleBookInspection} className="space-y-3">
              <div>
                <label className="text-xs text-ash-600 block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Phone Number</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="080..."
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Email Address</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Preferred Date</label>
                  <input
                    required
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Preferred Time</label>
                  <select
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  >
                    <option value="09:00">9:00 AM</option>
                    <option value="11:00">11:00 AM</option>
                    <option value="13:00">1:00 PM</option>
                    <option value="15:00">3:00 PM</option>
                    <option value="16:30">4:30 PM</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-ash-600 block mb-1">Additional Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Questions or access preferences..."
                  className="w-full p-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700 disabled:bg-ash-300 transition-colors inline-flex items-center justify-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                {!user
                  ? 'Sign In to Book Inspection'
                  : submitting
                    ? 'Submitting...'
                    : property.inspectionFee > 0
                      ? `Book & Pay ${formatNgn(property.inspectionFee)}`
                      : 'Request Free Inspection'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleReserveProperty} className="space-y-3">
              {property.availability !== 'available' && (
                <div className="bg-blush-50 border border-blush-200 p-3 text-xs text-blush-800">
                  This property is currently marked <strong>{property.availability}</strong>. Reservations are paused until released by admin.
                </div>
              )}

              <div>
                <label className="text-xs text-ash-600 block mb-1">Payment Option</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'deposit_only' | 'installment_plan' | 'full_payment')}
                  className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                >
                  <option value="deposit_only">Reservation Deposit Only ({formatNgn(property.requiredDeposit)})</option>
                  {property.allowInstallments && (
                    <option value="installment_plan">Deposit + Installment Payment Plan</option>
                  )}
                  <option value="full_payment">Full Payment ({formatNgn(property.price)})</option>
                </select>
              </div>

              {paymentMode === 'installment_plan' && (
                <div className="bg-ash-50 border border-ash-200 p-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-ash-600 block mb-1">Frequency</label>
                      <select
                        value={frequency}
                        onChange={(e) => setFrequency(e.target.value as InstallmentFrequency)}
                        className="w-full h-9 px-2 bg-white border border-ash-200 text-xs"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-ash-600 block mb-1">Installment (₦)</label>
                      <input
                        type="number"
                        min={5000}
                        step={10000}
                        value={installmentAmt}
                        onChange={(e) => setInstallmentAmt(Number(e.target.value))}
                        className="w-full h-9 px-2 bg-white border border-ash-200 font-mono tabular-nums text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-ash-600">
                    Remaining after deposit: <strong className="font-mono tabular-nums">{formatNgn(remainingAfterDeposit)}</strong>
                    {planPreview.isValid && (
                      <>
                        {' · '}<strong className="font-mono tabular-nums">{planPreview.totalInstallments}</strong> payments, est. done{' '}
                        <strong>{formatDisplayDate(planPreview.estimatedCompletionDate)}</strong>
                      </>
                    )}
                  </p>
                </div>
              )}

              <div>
                <label className="text-xs text-ash-600 block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Phone</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-ash-600 block mb-1">Email</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || property.availability !== 'available'}
                className="w-full h-12 bg-blush-600 text-white text-sm font-medium hover:bg-blush-700 disabled:bg-ash-200 disabled:text-ash-500 transition-colors"
              >
                {!user
                  ? 'Sign In to Reserve Property'
                  : submitting
                    ? 'Starting Paystack...'
                    : `Pay ${formatNgn(paymentMode === 'full_payment' ? property.price : property.requiredDeposit)} via Paystack`}
              </button>
            </form>
          )}

          <div className="flex items-start gap-2 text-xs text-ash-500 pt-2 border-t border-ash-100">
            <ShieldCheck className="w-4 h-4 text-blush-600 shrink-0 mt-0.5" />
            <span>Properties remain protected against double reservation until admin approves your verified Paystack deposit.</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
