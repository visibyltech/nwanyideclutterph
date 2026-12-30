import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { STORE_CATEGORIES } from '../lib/catalogDefaults';
import { useRouter } from '../lib/router';
import { useStore } from '../lib/storeContext';
import { ProductCard } from '../components/ProductCard';

export function StoreCatalogPage() {
  const { queryParams, navigate } = useRouter();
  const { products, searchQuery, setSearchQuery } = useStore();

  const initialCategory = queryParams.get('category') || 'All';
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [conditionFilter, setConditionFilter] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');

  const handleCategoryClick = (cat: string) => {
    setSelectedCategory(cat);
    const nextUrl = cat === 'All' ? '/store' : `/store?category=${encodeURIComponent(cat)}`;
    navigate(nextUrl, { replace: true });
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!p.active) return false;
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (conditionFilter !== 'All' && p.condition !== conditionFilter) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.description} ${p.condition}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  }, [products, selectedCategory, conditionFilter, inStockOnly, sortBy, searchQuery]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-ash-200 pb-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ash-900">Household Store</h1>
          <p className="text-sm text-ash-500 mt-1">
            Showing <span className="font-mono tabular-nums text-ash-900">{filteredProducts.length}</span> neatly used items
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-none sm:w-64">
            <Search className="w-4 h-4 text-ash-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter items..."
              className="w-full h-10 pl-9 pr-3 bg-ash-50 border border-ash-200 text-sm text-ash-900 focus:outline-none focus:border-blush-500 focus:bg-white"
            />
          </div>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
            className="h-10 px-3 bg-white border border-ash-200 text-sm text-ash-800 focus:outline-none focus:border-blush-500"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Filters */}
        <aside className="lg:col-span-3 bg-white border border-ash-200 p-4 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ash-900">
            <SlidersHorizontal className="w-4 h-4 text-blush-600" />
            Filters
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-ash-500">Category</p>
            <div className="flex flex-wrap lg:flex-col gap-1">
              {STORE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryClick(cat)}
                  className={`px-3 py-2 text-sm text-left transition-colors ${
                    selectedCategory === cat
                      ? 'bg-blush-50 text-blush-700 font-medium border border-blush-200'
                      : 'text-ash-700 hover:bg-ash-50 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-ash-100">
            <p className="text-xs font-medium text-ash-500">Condition</p>
            <select
              aria-label="Filter by condition"
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="w-full h-10 px-3 bg-ash-50 border border-ash-200 text-sm text-ash-800"
            >
              <option value="All">All Conditions</option>
              <option value="Mint">Mint</option>
              <option value="Neatly Used">Neatly Used</option>
              <option value="Refurbished">Refurbished</option>
              <option value="Fair">Fair</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-ash-700 pt-2 border-t border-ash-100 cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-blush-600 w-4 h-4"
            />
            In stock only
          </label>
        </aside>

        {/* Product Grid */}
        <section className="lg:col-span-9">
          {filteredProducts.length === 0 ? (
            <div className="bg-ash-50 border border-ash-200 p-10 text-center space-y-3">
              <p className="font-display text-lg font-semibold text-ash-900">No items match your filters</p>
              <p className="text-sm text-ash-500">Try clearing your search or choosing another category.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setConditionFilter('All');
                  setInStockOnly(false);
                  handleCategoryClick('All');
                }}
                className="px-4 py-2 bg-ash-900 text-white text-sm font-medium hover:bg-ash-800"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
