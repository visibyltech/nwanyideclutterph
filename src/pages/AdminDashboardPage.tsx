import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  Database,
  LayoutDashboard,
  Plus,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { STORE_CATEGORIES } from '../lib/catalogDefaults';
import { formatNgn } from '../lib/paymentMath';
import { fetchWebhookEvents, verifyPaystackPayment, type WebhookEventLogItem } from '../lib/paystack';
import { useStore } from '../lib/storeContext';
import type {
  FinancingStatus,
  InspectionBooking,
  Order,
  OrderStatus,
  PaymentRecord,
  Product,
  ProductCategory,
  ProductCondition,
  Property,
  PropertyAvailability,
  PropertyListingType,
  PropertyReservation,
  PropertyType,
  StoreInstallmentPlan,
} from '../types';

type AdminTab = 'overview' | 'store' | 'real_estate' | 'payments';

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120) || `item-${Date.now()}`;
}

export function AdminDashboardPage() {
  const {
    user,
    authReady,
    isAdmin,
    signInWithGoogle,
    products,
    properties,
    catalogSource,
    refreshCatalog,
    seedInitialCatalogToFirestore,
    notify,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [plans, setPlans] = useState<StoreInstallmentPlan[]>([]);
  const [inspections, setInspections] = useState<InspectionBooking[]>([]);
  const [reservations, setReservations] = useState<PropertyReservation[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEventLogItem[]>([]);

  // Manual verify reference tool
  const [verifyInput, setVerifyInput] = useState('');

  // New Product form
  const [showProdForm, setShowProdForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState<ProductCategory>('Living Room');
  const [pCond, setPCond] = useState<ProductCondition>('Neatly Used');
  const [pPrice, setPPrice] = useState('');
  const [pStock, setPStock] = useState('1');
  const [pDesc, setPDesc] = useState('');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pVisualKey, setPVisualKey] = useState('sofa');

  // New Property form
  const [showPropForm, setShowPropForm] = useState(false);
  const [prTitle, setPrTitle] = useState('');
  const [prListing, setPrListing] = useState<PropertyListingType>('sale');
  const [prType, setPrType] = useState<PropertyType>('Duplex');
  const [prLoc, setPrLoc] = useState('');
  const [prPrice, setPrPrice] = useState('');
  const [prInspFee, setPrInspFee] = useState('5000');
  const [prDeposit, setPrDeposit] = useState('');
  const [prAllowInst, setPrAllowInst] = useState(true);
  const [prBeds, setPrBeds] = useState('3');
  const [prBaths, setPrBaths] = useState('3');
  const [prDesc, setPrDesc] = useState('');
  const [prImagesText, setPrImagesText] = useState('');

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [ordSnap, planSnap, inspSnap, resSnap, paySnap, hooks] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(80))),
        getDocs(query(collection(db, 'storeInstallmentPlans'), limit(80))),
        getDocs(query(collection(db, 'inspectionBookings'), limit(80))),
        getDocs(query(collection(db, 'propertyReservations'), limit(80))),
        getDocs(query(collection(db, 'payments'), limit(100))),
        fetchWebhookEvents(),
      ]);
      setOrders(ordSnap.docs.map((d) => d.data() as Order));
      setPlans(planSnap.docs.map((d) => d.data() as StoreInstallmentPlan));
      setInspections(inspSnap.docs.map((d) => d.data() as InspectionBooking));
      setReservations(resSnap.docs.map((d) => d.data() as PropertyReservation));
      setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      setWebhooks(hooks);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAllAdminData();
    }
  }, [authReady, isAdmin, loadAllAdminData]);

  if (!authReady) {
    return <main className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-ash-500">Loading admin console...</main>;
  }

  if (!user || !isAdmin) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-ash-200 p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-blush-600 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-ash-900">Admin Access Required</h1>
          <p className="text-sm text-ash-500">
            Sign in with a verified Nwanyi Declutter Global administrator account to manage inventory, properties, inspections, and financial records.
          </p>
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full h-11 bg-ash-900 text-white text-sm font-medium hover:bg-blush-700"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </main>
    );
  }

  // Financial Metrics
  const storeSalesTotal = orders.reduce((s, o) => s + o.totalAmount, 0);
  const realEstateSalesTotal = reservations
    .filter((r) => r.reservationStatus !== 'rejected' && r.reservationStatus !== 'cancelled')
    .reduce((s, r) => s + r.totalPrice, 0);
  const totalPaymentsReceived = payments
    .filter((p) => p.status === 'success')
    .reduce((s, p) => s + p.amount, 0);
  const storeOutstanding = plans
    .filter((p) => p.status === 'active')
    .reduce((s, p) => s + p.balanceRemaining, 0);
  const propOutstanding = reservations
    .filter((r) => r.reservationStatus !== 'rejected' && r.reservationStatus !== 'cancelled')
    .reduce((s, r) => s + r.balanceRemaining, 0);
  const outstandingTotal = storeOutstanding + propOutstanding;
  const pendingPaymentsCount =
    orders.filter((o) => o.paymentStatus === 'unpaid' || o.paymentStatus === 'partial').length +
    reservations.filter((r) => r.paymentStatus !== 'fully_paid' && r.reservationStatus !== 'rejected').length;
  const pendingInspectionsCount = inspections.filter((i) => i.status === 'pending').length;
  const pendingOrdersResCount =
    orders.filter((o) => o.orderStatus === 'pending').length +
    reservations.filter((r) => r.reservationStatus === 'pending_approval' || r.reservationStatus === 'pending_deposit').length;

  const storeReceived = payments.filter((p) => p.division === 'store' && p.status === 'success').reduce((s, p) => s + p.amount, 0);
  const propReceived = payments.filter((p) => p.division === 'real_estate' && p.status === 'success').reduce((s, p) => s + p.amount, 0);

  const chartData = [
    { name: 'Store Sales', value: storeSalesTotal },
    { name: 'Store Paid', value: storeReceived },
    { name: 'Property Value', value: realEstateSalesTotal },
    { name: 'Property Paid', value: propReceived },
  ];

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = `prod-${Date.now()}`;
      const newProd: Record<string, unknown> = {
        id,
        slug: toSlug(`${pName}-${Date.now().toString().slice(-4)}`),
        name: pName.trim().slice(0, 160),
        category: pCat,
        condition: pCond,
        price: Number(pPrice) || 0,
        stock: Math.max(0, Number(pStock) || 0),
        description: pDesc.trim().slice(0, 2000),
        imageUrls: pImageUrl.trim() ? [pImageUrl.trim()] : [],
        visualKey: pVisualKey,
        featured: true,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'products', id), newProd);
      await refreshCatalog();
      setShowProdForm(false);
      setPName('');
      setPPrice('');
      setPDesc('');
      setPImageUrl('');
      notify('Product saved to Firestore.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'products');
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteDoc(doc(db, 'products', product.id));
      await refreshCatalog();
      notify(`Deleted "${product.name}".`, 'info');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
    }
  };

  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = `prop-${Date.now()}`;
      const imageUrls = prImagesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await setDoc(doc(db, 'properties', id), {
        id,
        slug: toSlug(`${prTitle}-${Date.now().toString().slice(-4)}`),
        title: prTitle.trim().slice(0, 160),
        listingType: prListing,
        propertyType: prType,
        location: prLoc.trim().slice(0, 160),
        price: Number(prPrice) || 0,
        inspectionFee: Math.max(0, Number(prInspFee) || 0),
        requiredDeposit: Math.max(0, Number(prDeposit) || 0),
        allowInstallments: prAllowInst,
        bedrooms: Math.max(0, Number(prBeds) || 0),
        bathrooms: Math.max(0, Number(prBaths) || 0),
        availability: 'available',
        description: prDesc.trim().slice(0, 2400),
        imageUrls,
        visualKey: prType.toLowerCase(),
        agentName: 'Nwanyi Declutter Property Desk',
        agentPhone: '08144366894',
        featured: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshCatalog();
      setShowPropForm(false);
      setPrTitle('');
      setPrLoc('');
      setPrPrice('');
      setPrDeposit('');
      setPrDesc('');
      setPrImagesText('');
      notify('Property listing published.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'properties');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, field: 'orderStatus' | 'financingStatus', value: OrderStatus | FinancingStatus) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), { [field]: value, updatedAt: serverTimestamp() });
      await loadAllAdminData();
      notify('Order updated.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleUpdateInspection = async (bookingId: string, status: InspectionBooking['status']) => {
    try {
      await updateDoc(doc(db, 'inspectionBookings', bookingId), { status, updatedAt: serverTimestamp() });
      await loadAllAdminData();
      notify(`Inspection marked ${status}.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `inspectionBookings/${bookingId}`);
    }
  };

  const handleReservationDecision = async (res: PropertyReservation, approve: boolean) => {
    try {
      await updateDoc(doc(db, 'propertyReservations', res.id), {
        reservationStatus: approve ? 'approved' : 'rejected',
        updatedAt: serverTimestamp(),
      });
      // Prevent double reservation: only admin flips property availability to reserved!
      if (approve && catalogSource === 'firestore') {
        const nextAvail: PropertyAvailability = res.paymentStatus === 'fully_paid' ? 'sold' : 'reserved';
        await updateDoc(doc(db, 'properties', res.propertyId), {
          availability: nextAvail,
          reservedByUserId: res.userId,
          updatedAt: serverTimestamp(),
        });
        await refreshCatalog();
      }
      await loadAllAdminData();
      notify(approve ? 'Reservation approved & property locked.' : 'Reservation rejected.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `propertyReservations/${res.id}`);
    }
  };

  const handleManualVerify = async () => {
    const ref = verifyInput.trim();
    if (!ref) return;
    try {
      const result = await verifyPaystackPayment(ref);
      notify(`Reference ${result.reference}: ${result.status.toUpperCase()} (${formatNgn(result.amountNgn)})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ash-200 pb-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ash-900">Admin Dashboard</h1>
          <p className="text-sm text-ash-500 mt-0.5">Synchronized Store & Real Estate Operations</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {catalogSource === 'starter' && (
            <button
              type="button"
              onClick={() => void seedInitialCatalogToFirestore()}
              className="inline-flex items-center gap-1.5 h-10 px-4 bg-blush-600 text-white text-xs font-medium hover:bg-blush-700"
            >
              <Database className="w-3.5 h-3.5" />
              Save Starter Catalog to Firestore
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAllAdminData()}
            className="inline-flex items-center gap-1.5 h-10 px-3 border border-ash-200 text-xs font-medium text-ash-700 hover:bg-ash-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Data
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto gap-1 border-b border-ash-200">
        {[
          { key: 'overview' as const, label: 'Financial Overview', icon: LayoutDashboard },
          { key: 'store' as const, label: 'Store Management', icon: Store },
          { key: 'real_estate' as const, label: 'Real Estate Management', icon: Building2 },
          { key: 'payments' as const, label: 'Paystack & Webhooks', icon: Webhook },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                active ? 'border-blush-500 text-blush-700' : 'border-transparent text-ash-600 hover:text-ash-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Total Store Sales</p>
              <p className="font-mono tabular-nums text-xl font-bold text-ash-900 mt-1">{formatNgn(storeSalesTotal)}</p>
            </div>
            <div className="bg-white border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Total Real Estate Sales</p>
              <p className="font-mono tabular-nums text-xl font-bold text-ash-900 mt-1">{formatNgn(realEstateSalesTotal)}</p>
            </div>
            <div className="bg-white border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Payments Received</p>
              <p className="font-mono tabular-nums text-xl font-bold text-blush-700 mt-1">{formatNgn(totalPaymentsReceived)}</p>
            </div>
            <div className="bg-white border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Outstanding Balances</p>
              <p className="font-mono tabular-nums text-xl font-bold text-ash-900 mt-1">{formatNgn(outstandingTotal)}</p>
            </div>
            <div className="bg-ash-50 border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Pending Payments</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-ash-900 mt-1">{pendingPaymentsCount}</p>
            </div>
            <div className="bg-ash-50 border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Pending Inspections</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-ash-900 mt-1">{pendingInspectionsCount}</p>
            </div>
            <div className="bg-ash-50 border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Pending Orders & Reservations</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-ash-900 mt-1">{pendingOrdersResCount}</p>
            </div>
            <div className="bg-ash-50 border border-ash-200 p-4">
              <p className="text-xs text-ash-500">Catalog Source</p>
              <p className="font-display text-lg font-semibold text-ash-900 mt-1 capitalize">{catalogSource}</p>
            </div>
          </div>

          <div className="bg-white border border-ash-200 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-ash-900">Division Sales vs Collected Revenue (NGN)</h2>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#555963' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#555963' }} />
                  <Tooltip formatter={(val) => formatNgn(Number(val))} />
                  <Bar dataKey="value" fill="#EC4899" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'store' && (
        <div className="space-y-8">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-ash-900">Products ({products.length})</h2>
            <button
              type="button"
              onClick={() => setShowProdForm((v) => !v)}
              className="inline-flex items-center gap-1.5 h-10 px-4 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700"
            >
              <Plus className="w-4 h-4" /> Add Product
            </button>
          </div>

          {showProdForm && (
            <form onSubmit={handleAddProduct} className="bg-ash-50 border border-ash-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input required placeholder="Product Name" value={pName} onChange={(e) => setPName(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <select value={pCat} onChange={(e) => setPCat(e.target.value as ProductCategory)} className="h-10 px-3 bg-white border border-ash-200 text-sm">
                {STORE_CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={pCond} onChange={(e) => setPCond(e.target.value as ProductCondition)} className="h-10 px-3 bg-white border border-ash-200 text-sm">
                <option value="Mint">Mint</option>
                <option value="Neatly Used">Neatly Used</option>
                <option value="Refurbished">Refurbished</option>
                <option value="Fair">Fair</option>
              </select>
              <input required type="number" min={100} placeholder="Price (NGN)" value={pPrice} onChange={(e) => setPPrice(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input required type="number" min={0} placeholder="Stock Quantity" value={pStock} onChange={(e) => setPStock(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <select value={pVisualKey} onChange={(e) => setPVisualKey(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm">
                <option value="sofa">Fallback Graphic: Sofa</option>
                <option value="ac">Fallback Graphic: AC</option>
                <option value="fridge">Fallback Graphic: Fridge</option>
                <option value="tv">Fallback Graphic: TV</option>
                <option value="bed">Fallback Graphic: Bed</option>
                <option value="washer">Fallback Graphic: Washer</option>
                <option value="dining">Fallback Graphic: Dining</option>
                <option value="desk">Fallback Graphic: Desk</option>
                <option value="kitchen">Fallback Graphic: Kitchen</option>
                <option value="decor">Fallback Graphic: Decor</option>
              </select>
              <input placeholder="Product Image URL (optional)" value={pImageUrl} onChange={(e) => setPImageUrl(e.target.value)} className="sm:col-span-3 h-10 px-3 bg-white border border-ash-200 text-sm" />
              <textarea required rows={2} placeholder="Product description..." value={pDesc} onChange={(e) => setPDesc(e.target.value)} className="sm:col-span-3 p-3 bg-white border border-ash-200 text-sm" />
              <button type="submit" className="h-10 px-5 bg-blush-600 text-white text-xs font-medium hover:bg-blush-700 justify-self-start">
                Save Product
              </button>
            </form>
          )}

          <div className="bg-white border border-ash-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-ash-50 border-b border-ash-200 text-xs text-ash-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Item</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ash-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-medium text-ash-900">{p.name}</td>
                    <td className="py-3 px-4 text-xs text-ash-500">{p.category} · {p.condition}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNgn(p.price)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.stock}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${p.name}`}
                        onClick={() => void handleDeleteProduct(p)}
                        className="text-ash-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-ash-900">Orders & BNPL Financing ({orders.length})</h3>
            <div className="bg-white border border-ash-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ash-50 border-b border-ash-200 text-ash-600">
                  <tr>
                    <th className="py-2.5 px-3">Order / Customer</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3 text-right">Total / Paid</th>
                    <th className="py-2.5 px-3">Order Status</th>
                    <th className="py-2.5 px-3">Financing Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ash-100">
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-mono text-ash-900">{ord.id}</p>
                        <p className="text-ash-500">{ord.customerName}</p>
                      </td>
                      <td className="py-2.5 px-3 capitalize">{ord.paymentMethod.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatNgn(ord.totalAmount)} / <span className="text-blush-700">{formatNgn(ord.amountPaid)}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={ord.orderStatus}
                          onChange={(e) => void handleUpdateOrderStatus(ord.id, 'orderStatus', e.target.value as OrderStatus)}
                          className="h-8 px-2 border border-ash-200 bg-ash-50"
                        >
                          <option value="pending">pending</option>
                          <option value="processing">processing</option>
                          <option value="ready_for_pickup">ready for pickup</option>
                          <option value="delivered">delivered</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        {ord.paymentMethod === 'bnpl' ? (
                          <select
                            value={ord.financingStatus}
                            onChange={(e) => void handleUpdateOrderStatus(ord.id, 'financingStatus', e.target.value as FinancingStatus)}
                            className="h-8 px-2 border border-blush-200 bg-blush-50"
                          >
                            <option value="application_submitted">application submitted</option>
                            <option value="under_review">under review</option>
                            <option value="approved">approved</option>
                            <option value="declined">declined</option>
                            <option value="settled">settled</option>
                          </select>
                        ) : (
                          <span className="text-ash-400">n/a</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'real_estate' && (
        <div className="space-y-8">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-ash-900">Properties ({properties.length})</h2>
            <button
              type="button"
              onClick={() => setShowPropForm((v) => !v)}
              className="inline-flex items-center gap-1.5 h-10 px-4 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700"
            >
              <Plus className="w-4 h-4" /> Add Property
            </button>
          </div>

          {showPropForm && (
            <form onSubmit={handleAddProperty} className="bg-ash-50 border border-ash-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input required placeholder="Property Title" value={prTitle} onChange={(e) => setPrTitle(e.target.value)} className="sm:col-span-2 h-10 px-3 bg-white border border-ash-200 text-sm" />
              <select value={prListing} onChange={(e) => setPrListing(e.target.value as PropertyListingType)} className="h-10 px-3 bg-white border border-ash-200 text-sm">
                <option value="sale">For Sale</option>
                <option value="rent">For Rent</option>
              </select>
              <select value={prType} onChange={(e) => setPrType(e.target.value as PropertyType)} className="h-10 px-3 bg-white border border-ash-200 text-sm">
                <option value="Duplex">Duplex</option>
                <option value="Apartment">Apartment</option>
                <option value="Terrace">Terrace</option>
                <option value="Bungalow">Bungalow</option>
                <option value="Land">Land</option>
                <option value="Commercial">Commercial</option>
              </select>
              <input required placeholder="Location" value={prLoc} onChange={(e) => setPrLoc(e.target.value)} className="sm:col-span-2 h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input required type="number" min={1000} placeholder="Price (NGN)" value={prPrice} onChange={(e) => setPrPrice(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input type="number" min={0} placeholder="Inspection Fee (NGN)" value={prInspFee} onChange={(e) => setPrInspFee(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input type="number" min={0} placeholder="Required Deposit (NGN)" value={prDeposit} onChange={(e) => setPrDeposit(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input type="number" min={0} placeholder="Bedrooms" value={prBeds} onChange={(e) => setPrBeds(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <input type="number" min={0} placeholder="Bathrooms" value={prBaths} onChange={(e) => setPrBaths(e.target.value)} className="h-10 px-3 bg-white border border-ash-200 text-sm" />
              <label className="flex items-center gap-2 text-xs text-ash-700">
                <input type="checkbox" checked={prAllowInst} onChange={(e) => setPrAllowInst(e.target.checked)} className="accent-blush-600" />
                Allow installment plans
              </label>
              <textarea rows={2} placeholder="Image URLs (one per line, optional)" value={prImagesText} onChange={(e) => setPrImagesText(e.target.value)} className="sm:col-span-3 p-3 bg-white border border-ash-200 text-xs" />
              <textarea required rows={2} placeholder="Property description..." value={prDesc} onChange={(e) => setPrDesc(e.target.value)} className="sm:col-span-3 p-3 bg-white border border-ash-200 text-sm" />
              <button type="submit" className="h-10 px-5 bg-blush-600 text-white text-xs font-medium hover:bg-blush-700 justify-self-start">
                Publish Property
              </button>
            </form>
          )}

          {/* Inspections Queue */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-ash-900">Inspection Requests ({inspections.length})</h3>
            <div className="bg-white border border-ash-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ash-50 border-b border-ash-200 text-ash-600">
                  <tr>
                    <th className="py-2.5 px-3">Property</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Schedule</th>
                    <th className="py-2.5 px-3">Fee</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ash-100">
                  {inspections.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-3 font-medium text-ash-900">{b.propertyTitle}</td>
                      <td className="py-2.5 px-3">{b.customerName} · {b.customerPhone}</td>
                      <td className="py-2.5 px-3">{b.preferredDate} {b.preferredTime}</td>
                      <td className="py-2.5 px-3 capitalize">{b.feePaymentStatus}</td>
                      <td className="py-2.5 px-3">
                        <select
                          value={b.status}
                          onChange={(e) => void handleUpdateInspection(b.id, e.target.value as InspectionBooking['status'])}
                          className="h-8 px-2 border border-ash-200 bg-ash-50"
                        >
                          <option value="pending">pending</option>
                          <option value="approved">approved</option>
                          <option value="rescheduled">rescheduled</option>
                          <option value="rejected">rejected</option>
                          <option value="completed">completed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Reservations Queue */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-ash-900">Property Reservations ({reservations.length})</h3>
            <div className="bg-white border border-ash-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ash-50 border-b border-ash-200 text-ash-600">
                  <tr>
                    <th className="py-2.5 px-3">Property / Customer</th>
                    <th className="py-2.5 px-3 text-right">Paid / Total</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ash-100">
                  {reservations.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-ash-900">{r.propertyTitle}</p>
                        <p className="text-ash-500">{r.customerName} · {r.customerPhone}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatNgn(r.amountPaid)} / {formatNgn(r.totalPrice)}
                      </td>
                      <td className="py-2.5 px-3 capitalize">{r.reservationStatus.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => void handleReservationDecision(r, true)}
                          className="px-2.5 py-1 bg-ash-900 text-white hover:bg-blush-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReservationDecision(r, false)}
                          className="px-2.5 py-1 border border-ash-300 text-ash-700 hover:border-red-500"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="bg-ash-50 border border-ash-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder="Enter Paystack reference to verify server-side..."
              className="flex-1 h-10 px-3 bg-white border border-ash-200 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => void handleManualVerify()}
              className="h-10 px-4 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700 whitespace-nowrap"
            >
              Verify Reference
            </button>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-ash-900">Verified Payment Ledger ({payments.length})</h2>
            <div className="bg-white border border-ash-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ash-50 border-b border-ash-200 text-ash-600">
                  <tr>
                    <th className="py-2.5 px-3">Reference</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Division</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ash-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-mono">{p.reference}</td>
                      <td className="py-2.5 px-3">{p.customerName}</td>
                      <td className="py-2.5 px-3 capitalize">{p.division.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNgn(p.amount)}</td>
                      <td className="py-2.5 px-3 capitalize text-blush-700">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-ash-900">
              Verified Paystack Webhook Events ({webhooks.length})
            </h2>
            <div className="bg-white border border-ash-200 overflow-x-auto">
              {webhooks.length === 0 ? (
                <p className="p-6 text-xs text-ash-500">
                  No webhook events received yet. Configure Paystack webhook URL to{' '}
                  <code className="font-mono text-ash-800">{window.location.origin}/api/paystack/webhook</code>.
                </p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-ash-50 border-b border-ash-200 text-ash-600">
                    <tr>
                      <th className="py-2.5 px-3">Event</th>
                      <th className="py-2.5 px-3">Reference</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ash-100">
                    {webhooks.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2.5 px-3 font-mono">{w.event}</td>
                        <td className="py-2.5 px-3 font-mono">{w.reference}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNgn(w.amountNgn)}</td>
                        <td className="py-2.5 px-3 text-ash-500">{w.receivedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
