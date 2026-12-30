import React, { useState } from 'react';
import {
  Building2,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  X,
} from 'lucide-react';
import { BUSINESS_INFO } from '../lib/catalogDefaults';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';

export function Header() {
  const { pathname, navigate } = useRouter();
  const { cartCount, user, isAdmin, searchQuery, setSearchQuery } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isRealEstate = pathname.startsWith('/real-estate') || pathname.startsWith('/property');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRealEstate) {
      navigate('/real-estate');
    } else {
      navigate('/store');
    }
    setMobileMenuOpen(false);
  };

  const navItems = [
    { label: 'Store', href: '/store', active: pathname === '/' || pathname.startsWith('/store') || pathname.startsWith('/product') },
    { label: 'Real Estate', href: '/real-estate', active: isRealEstate },
    { label: 'Account', href: '/account', active: pathname.startsWith('/account') },
    ...(isAdmin ? [{ label: 'Admin', href: '/admin', active: pathname.startsWith('/admin') }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-ash-200 no-print">
      {/* Slim announcement strip (hidden on very short viewports / concise on mobile) */}
      <div className="bg-ash-900 text-white text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex items-center justify-between gap-4">
          <p className="truncate">
            26 Wilson Street, Aker Road, Iwofe · Pay Small Small from ₦5,000 daily via Paystack
          </p>
          <a
            href="tel:08144366894"
            className="hidden sm:inline-block whitespace-nowrap shrink-0 text-blush-300 hover:text-blush-200 transition-colors"
          >
            08144366894 / 07067327304
          </a>
        </div>
      </div>

      {/* Main Header Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blush-500 rounded-md"
        >
          <img
            src={BUSINESS_INFO.logo}
            alt={BUSINESS_INFO.name}
            className="w-10 h-10 rounded-full object-cover border border-blush-300 shrink-0"
          />
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-ash-900 whitespace-nowrap">
            Nwanyi Declutter Global
          </span>
        </button>

        {/* Desktop Search */}
        <form onSubmit={handleSearchSubmit} className="hidden lg:flex items-center flex-1 max-w-md mx-2">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-ash-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRealEstate ? 'Search location, duplex, land...' : 'Search sofas, fridges, TVs...'}
              className="w-full h-10 pl-9 pr-20 bg-ash-50 border border-ash-200 rounded-lg text-sm text-ash-900 placeholder:text-ash-400 focus:outline-none focus:border-blush-500 focus:bg-white transition-colors"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 px-3 rounded-md bg-ash-900 text-white text-xs font-medium hover:bg-ash-800 transition-colors whitespace-nowrap"
            >
              Search
            </button>
          </div>
        </form>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 shrink-0" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.href}
              type="button"
              onClick={() => navigate(item.href)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                item.active
                  ? 'text-blush-700 border-blush-500'
                  : 'text-ash-600 border-transparent hover:text-ash-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            aria-label={`Shopping cart with ${cartCount} items`}
            className="relative inline-flex items-center gap-2 h-10 px-3 rounded-lg bg-blush-50 border border-blush-200 text-ash-900 hover:bg-blush-100 transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 text-blush-700" />
            <span className="hidden sm:inline text-sm font-medium">Cart</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-blush-700">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-ash-200 text-ash-700 hover:bg-ash-50"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-ash-200 bg-white px-4 py-4 space-y-4">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-ash-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRealEstate ? 'Search properties...' : 'Search household items...'}
              className="w-full h-11 pl-9 pr-20 bg-ash-50 border border-ash-200 rounded-lg text-sm text-ash-900"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 px-3 rounded-md bg-ash-900 text-white text-xs font-medium"
            >
              Go
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                navigate('/store');
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-2 p-3 rounded-lg border border-ash-200 text-sm font-medium text-ash-900 hover:bg-blush-50"
            >
              <Store className="w-4 h-4 text-blush-600" />
              Store Catalog
            </button>
            <button
              type="button"
              onClick={() => {
                navigate('/real-estate');
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-2 p-3 rounded-lg border border-ash-200 text-sm font-medium text-ash-900 hover:bg-blush-50"
            >
              <Building2 className="w-4 h-4 text-blush-600" />
              Real Estate
            </button>
            <button
              type="button"
              onClick={() => {
                navigate('/account');
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-2 p-3 rounded-lg border border-ash-200 text-sm font-medium text-ash-900 hover:bg-blush-50"
            >
              <User className="w-4 h-4 text-ash-600" />
              {user ? 'My Account' : 'Sign In'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  navigate('/admin');
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-2 p-3 rounded-lg bg-ash-900 text-sm font-medium text-white"
              >
                <ShieldCheck className="w-4 h-4 text-blush-400" />
                Admin Panel
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
