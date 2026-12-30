import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ToastContainer } from './components/ToastContainer';
import { RouterProvider, useRouter } from './lib/router';
import { StoreProvider } from './lib/storeContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { RealEstatePage } from './pages/RealEstatePage';
import { StoreCatalogPage } from './pages/StoreCatalogPage';

function AppRoutes() {
  const { pathname } = useRouter();

  let page: React.ReactNode;
  if (pathname === '/' || pathname === '') {
    page = <HomePage />;
  } else if (pathname === '/store') {
    page = <StoreCatalogPage />;
  } else if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.replace('/product/', '').split('/')[0]);
    page = <ProductDetailPage slug={slug} />;
  } else if (pathname === '/cart') {
    page = <CartPage />;
  } else if (pathname === '/checkout') {
    page = <CheckoutPage />;
  } else if (pathname === '/real-estate') {
    page = <RealEstatePage />;
  } else if (pathname.startsWith('/property/')) {
    const slug = decodeURIComponent(pathname.replace('/property/', '').split('/')[0]);
    page = <PropertyDetailPage slug={slug} />;
  } else if (pathname === '/account') {
    page = <CustomerDashboardPage />;
  } else if (pathname === '/admin') {
    page = <AdminDashboardPage />;
  } else {
    page = <HomePage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-ash-50 text-ash-900">
      <Header />
      <div className="flex-1">{page}</div>
      <Footer />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <StoreProvider>
          <AppRoutes />
        </StoreProvider>
      </RouterProvider>
    </ErrorBoundary>
  );
}
