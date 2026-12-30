import React, { useMemo, useState } from 'react';
import { Building2, Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../lib/storeContext';
import { PropertyCard } from '../components/PropertyCard';

const PROPERTY_TYPES = ['All', 'Duplex', 'Apartment', 'Terrace', 'Bungalow', 'Land', 'Commercial'] as const;

export function RealEstatePage() {
  const { properties, searchQuery, setSearchQuery } = useStore();
  const [listingType, setListingType] = useState<'all' | 'sale' | 'rent'>('all');
  const [propertyType, setPropertyType] = useState('All');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [maxBudget, setMaxBudget] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return properties.filter((p) => {
      if (listingType !== 'all' && p.listingType !== listingType) return false;
      if (propertyType !== 'All' && p.propertyType !== propertyType) return false;
      if (availabilityFilter !== 'all' && p.availability !== availabilityFilter) return false;
      if (maxBudget !== 'all' && p.price > Number(maxBudget)) return false;
      if (q) {
        const hay = `${p.title} ${p.location} ${p.propertyType} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, listingType, propertyType, availabilityFilter, maxBudget, searchQuery]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-ash-900 text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs text-blush-300">
            <Building2 className="w-4 h-4" />
            Real Estate Sales, Rentals & Property Management
          </div>
          <h1 className="font-display text-3xl font-bold">Port Harcourt Properties</h1>
          <p className="text-sm text-ash-300 leading-relaxed">
            Book verified inspections online, reserve with Paystack deposit protection, and track installment payment plans right inside your customer portal.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-ash-800 border border-ash-700 self-start">
          {(['all', 'sale', 'rent'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setListingType(mode)}
              className={`px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                listingType === mode ? 'bg-blush-500 text-white' : 'text-ash-300 hover:text-white'
              }`}
            >
              {mode === 'all' ? 'All Listings' : mode === 'sale' ? 'For Sale' : 'For Rent'}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-ash-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="text-xs font-medium text-ash-500 block mb-1">Location or keyword</label>
          <div className="relative">
            <Search className="w-4 h-4 text-ash-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Iwofe, GRA Phase 2, Peter Odili..."
              className="w-full h-10 pl-9 pr-3 bg-ash-50 border border-ash-200 text-sm text-ash-900 focus:outline-none focus:border-blush-500 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-ash-500 block mb-1">Property Type</label>
          <select
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm text-ash-800"
          >
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>{t === 'All' ? 'All Types' : t}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-ash-500 block mb-1">Max Budget</label>
          <select
            value={maxBudget}
            onChange={(e) => setMaxBudget(e.target.value)}
            className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm text-ash-800"
          >
            <option value="all">Any Budget</option>
            <option value="5000000">Up to ₦5M</option>
            <option value="20000000">Up to ₦20M</option>
            <option value="50000000">Up to ₦50M</option>
            <option value="100000000">Up to ₦100M</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-ash-500 block mb-1">Availability</label>
          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm text-ash-800"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
            <option value="rented">Rented</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-ash-500">
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <strong className="font-mono tabular-nums text-ash-900">{filtered.length}</strong> properties listed
        </span>
        {(listingType !== 'all' || propertyType !== 'All' || maxBudget !== 'all' || availabilityFilter !== 'all' || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setListingType('all');
              setPropertyType('All');
              setMaxBudget('all');
              setAvailabilityFilter('all');
              setSearchQuery('');
            }}
            className="text-blush-700 font-medium hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-ash-50 border border-ash-200 p-12 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-ash-900">No properties match your criteria</p>
          <p className="text-sm text-ash-500">Adjust your budget, location, or listing type to see more options.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      )}
    </main>
  );
}
