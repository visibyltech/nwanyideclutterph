import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { BUSINESS_INFO } from '../lib/catalogDefaults';
import { useRouter } from '../lib/router';

export function Footer() {
  const { navigate } = useRouter();

  return (
    <footer className="bg-ash-900 text-ash-200 mt-16 border-t border-ash-800 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        {/* Brand */}
        <div className="space-y-4 md:col-span-2">
          <div className="flex items-center gap-3">
            <img
              src={BUSINESS_INFO.logo}
              alt={BUSINESS_INFO.name}
              className="w-12 h-12 rounded-full object-cover border border-blush-400"
            />
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                {BUSINESS_INFO.name}
              </h3>
              <p className="text-xs text-blush-300">
                Neatly Used Household Store · Real Estate Sales & Rentals
              </p>
            </div>
          </div>
          <p className="text-sm text-ash-300 max-w-md leading-relaxed">
            Shop verified, neatly used household furniture, appliances, and electronics with flexible
            Paystack checkout (Buy Now, Pay Small Small from ₦5,000 daily, or BNPL). Explore Port Harcourt
            homes, rentals, and dry plots with online inspection booking and deposit plans.
          </p>
        </div>

        {/* Divisions */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-white">Explore</h4>
          <ul className="space-y-2 text-sm text-ash-300">
            <li>
              <button type="button" onClick={() => navigate('/store')} className="hover:text-blush-300 transition-colors">
                Household Store
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/real-estate')} className="hover:text-blush-300 transition-colors">
                Real Estate Catalog
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/cart')} className="hover:text-blush-300 transition-colors">
                Shopping Cart
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/account')} className="hover:text-blush-300 transition-colors">
                Customer Portal
              </button>
            </li>
          </ul>
        </div>

        {/* Contact */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-white">Contact & Office</h4>
          <ul className="space-y-2.5 text-sm text-ash-300">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-blush-400 shrink-0 mt-0.5" />
              <span>{BUSINESS_INFO.address}, {BUSINESS_INFO.city}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-blush-400 shrink-0" />
              <span>
                <a href="tel:08144366894" className="hover:text-white">08144366894</a>
                {' / '}
                <a href="tel:07067327304" className="hover:text-white">07067327304</a>
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-blush-400 shrink-0" />
              <a href={`mailto:${BUSINESS_INFO.email}`} className="hover:text-white break-all">
                {BUSINESS_INFO.email}
              </a>
            </li>
          </ul>
          <p className="text-xs text-ash-400 pt-1">{BUSINESS_INFO.hours}</p>
        </div>
      </div>

      <div className="border-t border-ash-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ash-400">
          <p>© {new Date().getFullYear()} {BUSINESS_INFO.name}. All rights reserved.</p>
          <p>Payments processed securely via Paystack (NGN)</p>
        </div>
      </div>
    </footer>
  );
}
