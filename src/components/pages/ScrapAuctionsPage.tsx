import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AuctionAsset,
  AuctionAssetPagination,
  AuctionAssetFilterParams,
  AuctionAssetFilterMetadata,
} from '../../types';
import { AuctionAssetCard } from '../AuctionAssetCard';
import { AuctionAssetTable } from '../AuctionAssetTable';
import {
  getAuctionAssets,
  getAuctionAssetFilterMetadata,
  invalidateAuctionAssetsCache,
  DEFAULT_AUCTION_ASSET_PAGINATION,
} from '../../services/api';
import {
  Search,
  SlidersHorizontal,
  X,
  Loader2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Recycle,
  Sparkles,
  Cog,
  FileText,
  Phone,
  Layers,
  LayoutGrid,
  List,
} from 'lucide-react';
import { PageRoute } from '../Navbar';
import { useApi } from '../../context/ApiContext';

interface ScrapAuctionsPageProps {
  onViewAuction: (asset: AuctionAsset) => void;
  onNavigate?: (page: PageRoute, customUrl?: string) => void;
}

const EMPTY_META: AuctionAssetFilterMetadata = {
  scrapSubTypes: [],
  machinerySubTypes: [],
  allSubTypes: [],
  states: [],
  citiesByState: {},
  allCities: [],
  banks: [],
  statuses: [],
  scrapCount: 0,
  machineryCount: 0,
  totalCount: 0,
};

function formatStatusOptionLabel(st: string): string {
  const lower = st.toLowerCase();
  if (lower === 'active') return 'Active';
  if (lower === 'upcoming') return 'Upcoming';
  if (lower === 'closed') return 'Closed';
  return st.charAt(0).toUpperCase() + st.slice(1);
}

export const ScrapAuctionsPage: React.FC<ScrapAuctionsPageProps> = ({
  onViewAuction,
}) => {
  const { openCustomerRequirementModal, openShareModal, settings } = useApi();

  // Category & Filter state
  const [category, setCategory] = useState<'Scrap' | 'Plant & Machinery' | 'All'>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const cat = sp.get('category');
      if (cat === 'All' || cat === 'Plant & Machinery' || cat === 'Scrap') {
        return cat;
      }
    }
    return 'Scrap';
  });
  const [search, setSearch] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [subType, setSubType] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('sub_type') || sp.get('subcategory') || 'All';
    }
    return 'All';
  });
  const [selectedState, setSelectedState] = useState<string>('All');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [bankName, setBankName] = useState<string>('All');
  const [status, setStatus] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('status') || 'All';
    }
    return 'All';
  });
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [auctionDate, setAuctionDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<'auction_date' | 'reserve_price' | 'created_at'>('auction_date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [perPage, setPerPage] = useState<number>(12);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);

  // Dynamic metadata from backend
  const [filterMeta, setFilterMeta] = useState<AuctionAssetFilterMetadata>(EMPTY_META);

  // Re-sync category, sub_type and status when URL search changes
  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        const urlCat = sp.get('category');
        if (urlCat === 'All' || urlCat === 'Plant & Machinery' || urlCat === 'Scrap') {
          setCategory(urlCat);
        } else {
          setCategory('Scrap');
        }
        const urlSub = sp.get('sub_type') || sp.get('subcategory') || 'All';
        const urlStatus = sp.get('status') || 'All';
        setSubType(urlSub);
        setStatus(urlStatus);
        setCurrentPage(1);
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('app-url-change', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('app-url-change', syncFromUrl);
    };
  }, []);

  // Load dynamic filter metadata from backend
  const loadFilterMetadata = useCallback(async (forceRefresh = false) => {
    const meta = await getAuctionAssetFilterMetadata(forceRefresh);
    setFilterMeta(meta);
  }, []);

  useEffect(() => {
    loadFilterMetadata();
  }, [loadFilterMetadata]);

  // Data state
  const [assets, setAssets] = useState<AuctionAsset[]>([]);
  const [pagination, setPagination] = useState<AuctionAssetPagination>(DEFAULT_AUCTION_ASSET_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dynamic subcategories based on active category
  const activeSubcategories = useMemo(() => {
    if (category === 'Scrap') {
      return filterMeta.scrapSubTypes;
    }
    if (category === 'Plant & Machinery') {
      return filterMeta.machinerySubTypes;
    }
    return filterMeta.allSubTypes;
  }, [category, filterMeta]);

  // Dynamic cities based on selected state
  const availableCities = useMemo(() => {
    if (selectedState && selectedState !== 'All') {
      return filterMeta.citiesByState[selectedState] || [];
    }
    return filterMeta.allCities;
  }, [selectedState, filterMeta]);

  // Fetch data from Laravel API
  const fetchAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: AuctionAssetFilterParams = {
        category: category === 'All' ? undefined : category,
        page: currentPage,
        per_page: perPage,
        sort_by: sortBy,
        sort_order: sortOrder,
      };

      if (search.trim()) params.search = search.trim();
      if (referenceNo.trim()) params.reference_no = referenceNo.trim();
      if (subType !== 'All') params.sub_type = subType;
      if (selectedState !== 'All') params.state = selectedState;
      if (selectedCity !== 'All') params.city = selectedCity;
      if (bankName !== 'All') params.bank_name = bankName;
      if (status !== 'All') params.status = status;
      if (minPrice) params.min_price = Number(minPrice);
      if (maxPrice) params.max_price = Number(maxPrice);
      if (auctionDate) params.auction_date = auctionDate;

      const res = await getAuctionAssets(params);
      if (!res.success && res.message) {
        setError(res.message);
      }
      setAssets(res.data);
      setPagination(res.pagination);
    } catch (err: any) {
      console.error('Failed to load auction assets:', err);
      setError('Unable to load auction listings from server. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [
    category,
    currentPage,
    search,
    referenceNo,
    subType,
    selectedState,
    selectedCity,
    bankName,
    status,
    minPrice,
    maxPrice,
    auctionDate,
    sortBy,
    sortOrder,
    perPage,
  ]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const handleManualRefresh = async () => {
    invalidateAuctionAssetsCache();
    await loadFilterMetadata(true);
    await fetchAssets();
  };

  const resetFilters = () => {
    setSearch('');
    setReferenceNo('');
    setSubType('All');
    setSelectedState('All');
    setSelectedCity('All');
    setBankName('All');
    setStatus('All');
    setMinPrice('');
    setMaxPrice('');
    setAuctionDate('');
    setCurrentPage(1);
  };

  const activeFiltersCount = [
    search,
    referenceNo,
    subType !== 'All',
    selectedState !== 'All',
    selectedCity !== 'All',
    bankName !== 'All',
    status !== 'All',
    minPrice,
    maxPrice,
    auctionDate,
  ].filter(Boolean).length;

  const pageNumbers = useMemo(() => {
    const totalPages = pagination.last_page || 1;
    const current = pagination.current_page || 1;
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(totalPages, start + 4);
    const adjustedStart = Math.max(1, end - 4);
    for (let i = adjustedStart; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [pagination.current_page, pagination.last_page]);

  return (
    <div className="min-h-screen bg-[#FBF9F5] pb-20">
      <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-12 xl:px-16 py-5 sm:py-6 space-y-5">
        {/* Compact Light Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#D89B30] uppercase tracking-wider">
              <Recycle className="w-4 h-4" />
              <span>Industrial Scrap &amp; Plant Machinery Auctions</span>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#142533]">
              Industrial Scrap, Plant &amp; Machinery Auctions
            </h1>

            <p className="text-xs sm:text-sm text-[#64748B] max-w-3xl">
              Explore live and upcoming bank-authorized auctions for industrial scrap materials and plant &amp; machinery lots directly synchronized with published notices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openCustomerRequirementModal}
              className="px-4 py-2 rounded-xl bg-[#FAF1DE] hover:bg-[#F3E2BD] border border-[#D89B30]/40 text-[#9A6007] text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D89B30]" />
              <span>Post Buyer Requirement</span>
            </button>

            {settings.primary_phone && (
              <a
                href={`tel:${settings.primary_phone}`}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#142533] text-xs font-semibold border border-slate-200 transition-all flex items-center gap-1.5 shadow-2xs"
              >
                <Phone className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>{settings.primary_phone}</span>
              </a>
            )}
          </div>
        </div>

        {/* Category Switcher & Subcategories Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Scrap Auctions Tab */}
              <button
                type="button"
                onClick={() => {
                  setCategory('Scrap');
                  setSubType('All');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  category === 'Scrap'
                    ? 'bg-[#142533] text-white shadow-xs'
                    : 'bg-[#F8F9FA] text-[#142533] hover:bg-[#FAF1DE] border border-slate-200'
                }`}
              >
                <Recycle className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>
                  Scrap Auctions{filterMeta.scrapCount > 0 ? ` (${filterMeta.scrapCount})` : ''}
                </span>
              </button>

              {/* Plant & Machinery Tab */}
              <button
                type="button"
                onClick={() => {
                  setCategory('Plant & Machinery');
                  setSubType('All');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  category === 'Plant & Machinery'
                    ? 'bg-[#142533] text-white shadow-xs'
                    : 'bg-[#F8F9FA] text-[#142533] hover:bg-[#FAF1DE] border border-slate-200'
                }`}
              >
                <Cog className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>
                  Plant &amp; Machinery{filterMeta.machineryCount > 0 ? ` (${filterMeta.machineryCount})` : ''}
                </span>
              </button>

              {/* All Industrial Assets Tab */}
              <button
                type="button"
                onClick={() => {
                  setCategory('All');
                  setSubType('All');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  category === 'All'
                    ? 'bg-[#142533] text-white shadow-xs'
                    : 'bg-[#F8F9FA] text-[#142533] hover:bg-[#FAF1DE] border border-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>
                  All Scrap &amp; Machinery{filterMeta.totalCount > 0 ? ` (${filterMeta.totalCount})` : ''}
                </span>
              </button>
            </div>

            <span className="text-xs font-mono font-semibold text-slate-500">
              Showing {pagination.total} Verified Lots
            </span>
          </div>

          {activeSubcategories.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                <button
                  type="button"
                  onClick={() => {
                    setSubType('All');
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                    subType === 'All'
                      ? 'bg-[#D89B30] text-[#142533] shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Subcategories
                </button>
                {activeSubcategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSubType(cat);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-all cursor-pointer ${
                      subType === cat
                        ? 'bg-[#D89B30] text-[#142533] font-bold shadow-2xs'
                        : 'bg-[#FAF8F5] text-slate-700 hover:bg-[#FAF1DE] border border-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            {/* Title Search */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by title, subcategory, city, state, or bank..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#D89B30]/30 focus:border-[#D89B30]"
              />
            </div>

            {/* Reference Number Search */}
            <div className="relative md:w-56 shrink-0">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Reference No."
                value={referenceNo}
                onChange={(e) => {
                  setReferenceNo(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#D89B30]/30 focus:border-[#D89B30]"
              />
            </div>

            {/* Filter Toggle Button */}
            <button
              type="button"
              onClick={() => setIsFiltersOpen(!isFiltersOpen)}
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 ${
                isFiltersOpen || activeFiltersCount > 0
                  ? 'bg-[#FAF1DE] border-[#D89B30]/50 text-[#9A6007]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-[#D89B30]" />
              <span>Filters {activeFiltersCount > 0 && `(${activeFiltersCount})`}</span>
            </button>

            {/* Sort Dropdown */}
            <select
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split('-');
                setSortBy(sb as 'auction_date' | 'reserve_price' | 'created_at');
                setSortOrder(so as 'asc' | 'desc');
                setCurrentPage(1);
              }}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D89B30]/30 shrink-0 cursor-pointer"
            >
              <option value="auction_date-asc">Auction Date (Soonest)</option>
              <option value="auction_date-desc">Auction Date (Latest)</option>
              <option value="reserve_price-asc">Price: Low to High</option>
              <option value="reserve_price-desc">Price: High to Low</option>
              <option value="created_at-desc">Newly Listed</option>
            </select>

            {/* View Mode Switcher (Cards / Scrollable Table) */}
            <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#142533] shadow-2xs'
                    : 'text-slate-500 hover:text-[#142533]'
                }`}
                title="Card Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-[#142533] shadow-2xs'
                    : 'text-slate-500 hover:text-[#142533]'
                }`}
                title="Scrollable Table View"
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          </div>

          {/* Expandable Advanced Filters (Strictly Dynamic Backend Options) */}
          {isFiltersOpen && (
            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in duration-150">
              {/* State Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">State</label>
                <select
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCity('All');
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                >
                  <option value="All">All States</option>
                  {filterMeta.states.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* City Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">City</label>
                <select
                  value={selectedCity}
                  disabled={availableCities.length === 0}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30] disabled:opacity-50"
                >
                  <option value="All">All Cities</option>
                  {availableCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bank Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Bank / Institution</label>
                <select
                  value={bankName}
                  onChange={(e) => {
                    setBankName(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                >
                  <option value="All">All Institutions</option>
                  {filterMeta.banks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Auction Status</label>
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                >
                  <option value="All">All Statuses</option>
                  {filterMeta.statuses.map((st) => (
                    <option key={st} value={st}>
                      {formatStatusOptionLabel(st)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Min Reserve Price */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Min Reserve Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Min Price"
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                />
              </div>

              {/* Max Reserve Price */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Max Reserve Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Max Price"
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                />
              </div>

              {/* Auction Date Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Auction Date (On/After)</label>
                <input
                  type="date"
                  value={auctionDate}
                  onChange={(e) => {
                    setAuctionDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-[#D89B30]"
                />
              </div>

              {/* Clear Filters */}
              {activeFiltersCount > 0 && (
                <div className="flex items-end justify-end pb-1">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear all filters</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Listings Result Count, Per Page & Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="text-sm font-medium text-slate-700">
            Showing <strong className="text-[#142533]">{assets.length}</strong> of{' '}
            <strong className="text-[#142533]">{pagination.total}</strong>{' '}
            {category === 'All' ? 'Scrap & Plant Machinery' : category} Auction Assets
            {subType !== 'All' && (
              <span className="ml-2 text-[#9A6007] text-xs font-semibold">
                · Subcategory: {subType}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500">Per page:</span>
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono text-[#142533]"
              >
                <option value={12}>12</option>
                <option value={24}>24</option>
                <option value={48}>48</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#142533] bg-white border border-slate-200 px-3 py-1.5 rounded-xl cursor-pointer disabled:opacity-50"
              title="Refresh Listings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#D89B30]' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <Loader2 className="w-10 h-10 text-[#D89B30] animate-spin mb-4" />
            <div className="text-base font-bold text-[#142533]">Loading Scrap &amp; Plant Machinery Auctions...</div>
            <div className="text-xs text-slate-500 mt-1">Fetching live auction records</div>
          </div>
        ) : error ? (
          /* Error State */
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center max-w-lg mx-auto my-12">
            <p className="text-sm font-semibold text-rose-700">{error}</p>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="mt-4 px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : assets.length === 0 ? (
          /* Empty State */
          <div className="bg-white rounded-3xl border border-slate-200/80 p-8 sm:p-12 text-center max-w-2xl mx-auto my-8 shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#FAF1DE] text-[#D89B30] flex items-center justify-center mx-auto mb-4 border border-[#D89B30]/30">
              <Recycle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold font-serif text-[#142533]">
              No Matching Auction Assets Found
            </h3>
            <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
              No auction assets match your current filter selection. Try resetting filters or switching categories.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={openCustomerRequirementModal}
                className="px-4 py-2 rounded-xl bg-[#142533] hover:bg-[#203545] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>Submit Buyer Requirement</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          /* Grid of AuctionAssetCard */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {assets.map((asset) => (
              <AuctionAssetCard
                key={asset.id}
                asset={asset}
                onViewDetails={onViewAuction}
                onShare={() =>
                  openShareModal(null, false, undefined, null, asset)
                }
              />
            ))}
          </div>
        ) : (
          /* Horizontal Scrollable Table View */
          <AuctionAssetTable
            assets={assets}
            onViewDetails={onViewAuction}
            onShare={(asset) =>
              openShareModal(null, false, undefined, null, asset)
            }
          />
        )}

        {/* Pagination Bar */}
        {pagination.last_page > 1 && (
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white rounded-2xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-600 tabular-nums">
              Page <strong className="text-[#142533]">{pagination.current_page}</strong> of{' '}
              <strong className="text-[#142533]">{pagination.last_page}</strong> ({pagination.total} total)
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.current_page <= 1 || loading}
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#142533] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {pageNumbers.map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => {
                    setCurrentPage(pageNum);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`w-9 h-9 rounded-xl text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer ${
                    pageNum === pagination.current_page
                      ? 'bg-[#142533] text-white'
                      : 'bg-slate-50 hover:bg-[#FAF1DE] text-[#142533] border border-[#E2E8F0]'
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                disabled={pagination.current_page >= pagination.last_page || loading}
                onClick={() => {
                  setCurrentPage((p) => Math.min(pagination.last_page, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#142533] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
