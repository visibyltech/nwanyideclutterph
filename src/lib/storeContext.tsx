import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isEmailAdmin,
  OperationType,
} from './firebase';
import { INITIAL_PRODUCTS, INITIAL_PROPERTIES } from './catalogDefaults';
import type {
  CartItem,
  InstallmentFrequency,
  PaymentMethod,
  Product,
  Property,
  UserProfile,
} from '../types';

export interface CheckoutDraft {
  paymentMethod: PaymentMethod;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  frequency: InstallmentFrequency;
  customInstallmentAmount: number;
  bnplNote: string;
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface StoreContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;

  products: Product[];
  properties: Property[];
  catalogSource: 'firestore' | 'starter';
  loadingCatalog: boolean;
  refreshCatalog: () => Promise<void>;
  seedInitialCatalogToFirestore: () => Promise<void>;

  cart: CartItem[];
  cartCount: number;
  cartTotal: number;
  addToCart: (product: Product, quantity?: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;

  checkoutDraft: CheckoutDraft;
  setCheckoutDraft: React.Dispatch<React.SetStateAction<CheckoutDraft>>;

  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const CART_STORAGE_KEY = 'ndg_cart_v1';
const DRAFT_STORAGE_KEY = 'ndg_checkout_draft_v1';

const defaultDraft: CheckoutDraft = {
  paymentMethod: 'buy_now',
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  deliveryAddress: '',
  frequency: 'daily',
  customInstallmentAmount: 5000,
  bnplNote: '',
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [properties, setProperties] = useState<Property[]>(INITIAL_PROPERTIES);
  const [catalogSource, setCatalogSource] = useState<'firestore' | 'starter'>('starter');
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!saved) return defaultDraft;
      return { ...defaultDraft, ...JSON.parse(saved) };
    } catch {
      return defaultDraft;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(checkoutDraft));
    } catch {
      // ignore storage quota errors
    }
  }, [checkoutDraft]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadUserProfile = useCallback(async (u: User) => {
    const emailAdmin = isEmailAdmin(u.email, u.emailVerified);
    let docAdmin = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', u.uid));
      docAdmin = adminSnap.exists();
    } catch {
      docAdmin = false;
    }
    const adminFlag = emailAdmin || docAdmin;
    setIsAdmin(adminFlag);

    try {
      const ref = doc(db, 'users', u.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        setCheckoutDraft((prev) => ({
          ...prev,
          customerName: prev.customerName || data.fullName || u.displayName || '',
          customerEmail: prev.customerEmail || data.email || u.email || '',
          customerPhone: prev.customerPhone || data.phone || '',
          deliveryAddress: prev.deliveryAddress || data.address || '',
        }));
      } else if (u.emailVerified && u.email) {
        const newProfile: Record<string, unknown> = {
          uid: u.uid,
          fullName: (u.displayName || u.email.split('@')[0] || 'Customer').slice(0, 120),
          email: u.email.slice(0, 160),
          role: emailAdmin ? 'admin' : 'customer',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, newProfile);
        setProfile({
          uid: u.uid,
          fullName: String(newProfile.fullName),
          email: String(newProfile.email),
          role: newProfile.role as 'customer' | 'admin',
        });
        setCheckoutDraft((prev) => ({
          ...prev,
          customerName: prev.customerName || String(newProfile.fullName),
          customerEmail: prev.customerEmail || String(newProfile.email),
        }));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          await loadUserProfile(u);
        } catch {
          // handled & logged in loadUserProfile
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserProfile]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserProfile(auth.currentUser);
    }
  }, [loadUserProfile]);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [prodSnap, propSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(80))),
        getDocs(query(collection(db, 'properties'), limit(60))),
      ]);

      const fetchedProducts = prodSnap.docs.map((d) => d.data() as Product);
      const fetchedProperties = propSnap.docs.map((d) => d.data() as Property);

      if (fetchedProducts.length > 0 || fetchedProperties.length > 0) {
        setCatalogSource('firestore');
        if (fetchedProducts.length > 0) setProducts(fetchedProducts);
        if (fetchedProperties.length > 0) setProperties(fetchedProperties);
      } else {
        setCatalogSource('starter');
        setProducts(INITIAL_PRODUCTS);
        setProperties(INITIAL_PROPERTIES);
      }
    } catch (error) {
      console.warn('Catalog read fell back to starter listings:', error);
      setCatalogSource('starter');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  const seedInitialCatalogToFirestore = useCallback(async () => {
    if (!isAdmin) {
      notify('Only an admin can initialize the store catalog.', 'error');
      return;
    }
    try {
      await Promise.all([
        ...INITIAL_PRODUCTS.map((item) =>
          setDoc(doc(db, 'products', item.id), {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ),
        ...INITIAL_PROPERTIES.map((item) =>
          setDoc(doc(db, 'properties', item.id), {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ),
      ]);
      await refreshCatalog();
      notify('Starter store products and real estate properties saved to Firestore.', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products/properties');
    }
  }, [isAdmin, notify, refreshCatalog]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign in.';
      if (!message.includes('popup-closed-by-user')) {
        notify('Sign-in cancelled or failed. Please try again.', 'error');
      }
    }
  }, [notify]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    notify('You have been signed out.', 'info');
  }, [notify]);

  const addToCart = useCallback(
    (product: Product, quantity = 1) => {
      if (product.stock <= 0) {
        notify('This item is currently out of stock.', 'error');
        return;
      }
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === product.id);
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(product.stock, updated[idx].quantity + quantity);
          updated[idx] = { ...updated[idx], quantity: nextQty, maxStock: product.stock };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            category: product.category,
            condition: product.condition,
            price: product.price,
            quantity: Math.min(product.stock, Math.max(1, quantity)),
            maxStock: product.stock,
            imageUrl: product.imageUrls?.[0],
            visualKey: product.visualKey,
          },
        ];
      });
      notify(`Added "${product.name}" to cart.`, 'success');
    },
    [notify]
  );

  const updateCartQty = useCallback((productId: string, quantity: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const clamped = Math.max(0, Math.min(item.maxStock, quantity));
          return { ...item, quantity: clamped };
        })
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);
  const cartTotal = useMemo(() => cart.reduce((sum, i) => sum + i.price * i.quantity, 0), [cart]);

  const value = useMemo<StoreContextValue>(
    () => ({
      authReady,
      user,
      profile,
      isAdmin,
      signInWithGoogle,
      signOut,
      refreshProfile,
      products,
      properties,
      catalogSource,
      loadingCatalog,
      refreshCatalog,
      seedInitialCatalogToFirestore,
      cart,
      cartCount,
      cartTotal,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      searchQuery,
      setSearchQuery,
      checkoutDraft,
      setCheckoutDraft,
      toasts,
      notify,
      dismissToast,
    }),
    [
      authReady,
      user,
      profile,
      isAdmin,
      signInWithGoogle,
      signOut,
      refreshProfile,
      products,
      properties,
      catalogSource,
      loadingCatalog,
      refreshCatalog,
      seedInitialCatalogToFirestore,
      cart,
      cartCount,
      cartTotal,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      searchQuery,
      checkoutDraft,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
