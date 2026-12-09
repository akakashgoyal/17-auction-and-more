import React, { useState, useEffect, useMemo } from 'react';
import { Property, PropertyDocument } from '../../types';
import { formatINR, calculateDiscount } from '../../utils/storage';
import { useApi } from '../../context/ApiContext';
import { getPropertyById, getProperties } from '../../services/api';
import { resolveMatchedBank } from '../../utils/bankUtils';
import { rankSimilarByBudgetLocationCity } from '../../utils/similarPropertyUtils';
import {
  ArrowLeft,
  MapPin,
  Building,
  CheckCircle2,
  Phone,
  FileText,
  Download,
  Share2,
  Bell,
  ArrowRight,
  MessageSquare,
  ChevronRight,
  Home,
  Check,
  ExternalLink,
  Play,
  Video,
  Landmark,
  Sparkles,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { PageRoute } from '../Navbar';
import { AuctionCtaBanner } from '../AuctionCtaBanner';
import { PropertyWatermark } from '../PropertyWatermark';
import { getPropertyFallbackImage } from '../../data/fallbackImages';
import { PropertyVideoPlayer } from '../PropertyVideoPlayer';
import { getYouTubeWatchUrl } from '../../utils/videoUtils';
import { generatePropertyMetadata, updateClientPageMetadata } from '../../utils/propertyMetadata';
import { OFFICIAL_SITE_URL } from '../../utils/routes';

interface PropertyDetailPageProps {
  property?: Property | null;
  propertyIdOrSlug?: string;
  isLoading?: boolean;
  notFound?: boolean;
  onBack: () => void;
  onExpressInterest: (property: Property) => void;
  onSelectRelatedProperty: (property: Property) => void;
  onNavigate: (page: PageRoute, customUrl?: string) => void;
}

export const PropertyDetailPage: React.FC<PropertyDetailPageProps> = ({
  property: initialProperty,
  propertyIdOrSlug,
  isLoading: initialLoading = false,
  notFound: initialNotFound = false,
  onBack,
  onExpressInterest,
  onSelectRelatedProperty,
  onNavigate,
}) => {
  const [property, setProperty] = useState<Property | null>(initialProperty || null);
  const [internalLoading, setInternalLoading] = useState<boolean>(!initialProperty && Boolean(propertyIdOrSlug));
  const [internalNotFound, setInternalNotFound] = useState<boolean>(initialNotFound);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [copiedToast, setCopiedToast] = useState(false);
  const [bankLogoFailed, setBankLogoFailed] = useState(false);
  const [failedRelatedBankLogos, setFailedRelatedBankLogos] = useState<Record<string, boolean>>({});

  const [catalogProperties, setCatalogProperties] = useState<Property[]>([]);

  const {
    properties: apiProperties,
    homeProperties,
    banks,
    settings,
    openShareModal,
  } = useApi();
  const primaryPhone = settings?.primary_phone || '';
  const whatsappNumber = settings?.whatsapp_number || '';

  useEffect(() => {
    let active = true;
    getProperties({ per_page: 100 })
      .then((res) => {
        if (active && res?.success && Array.isArray(res.properties)) {
          setCatalogProperties(res.properties);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const matchedBankInfo = useMemo(
    () => resolveMatchedBank(property, banks),
    [property, banks]
  );

  // Find comparable properties prioritized strictly by Budget -> Location -> City
  const relatedProperties = useMemo(() => {
    if (!property) return [];
    const poolMap = new Map<string, Property>();
    for (const p of [...catalogProperties, ...homeProperties, ...apiProperties]) {
      if (p && p.id !== undefined && p.id !== null) {
        poolMap.set(String(p.id), p);
      }
    }
    return rankSimilarByBudgetLocationCity(
      property,
      Array.from(poolMap.values()),
      (item) => {
        const postPrice = Number(
          item.postAuctionPrice ?? item.raw?.post_auction_price ?? 0
        );
        const effectivePrice = postPrice > 0 ? postPrice : Number(item.reservePrice || 0);
        return {
          id: item.id,
          price: effectivePrice,
          locality: item.areaName || item.location?.locality || '',
          address: item.location?.address || '',
          city: item.cityName || item.location?.city || '',
          state: item.stateName || item.location?.state || '',
          category: item.category || item.propertyType || '',
        };
      },
      3
    );
  }, [property, catalogProperties, homeProperties, apiProperties]);

  // Synchronize initial property or fetch complete property record by id/slug from API
  useEffect(() => {
    setBankLogoFailed(false);
    if (initialProperty) {
      setProperty(initialProperty);
      setInternalLoading(false);
      setInternalNotFound(false);
      setSelectedImageIndex(0);

      if (initialProperty.id) {
        getPropertyById(initialProperty.id).then((res) => {
          if (res?.success && res?.property) {
            setProperty(res.property);
          }
        });
      }
    } else if (propertyIdOrSlug) {
      setInternalLoading(true);
      setInternalNotFound(false);
      getPropertyById(propertyIdOrSlug)
        .then((res) => {
          setInternalLoading(false);
          if (res?.success && res?.property) {
            setProperty(res.property);
          } else {
            setInternalNotFound(true);
          }
        })
        .catch(() => {
          setInternalLoading(false);
          setInternalNotFound(true);
        });
    }
  }, [initialProperty, propertyIdOrSlug]);

  useEffect(() => {
    setBankLogoFailed(false);
  }, [matchedBankInfo.logoUrl]);

  // Dynamically update document title, Open Graph, Twitter metadata, and canonical slug URL
  useEffect(() => {
    if (property) {
      const canonicalSegment =
        (property.slug && property.slug.trim()) ||
        propertyIdOrSlug ||
        String(property.id);

      if (
        typeof window !== 'undefined' &&
        window.location &&
        property.slug &&
        property.slug.trim()
      ) {
        const expectedPath = `/${property.slug.trim().replace(/^\/+/, '')}`;
        if (window.location.pathname !== expectedPath) {
          window.history.replaceState(
            { page: 'property-detail', propertyId: property.slug.trim() },
            '',
            `${expectedPath}${window.location.search || ''}`
          );
        }
      }

      const baseUrl =
        typeof window !== 'undefined' && window.location && window.location.origin
          ? window.location.origin
          : OFFICIAL_SITE_URL;
      const meta = generatePropertyMetadata(property, baseUrl, canonicalSegment);
      updateClientPageMetadata(meta);
    }
  }, [property, propertyIdOrSlug]);

  const isLoading = initialLoading || internalLoading;
  const isNotFound = initialNotFound || internalNotFound || (!property && !isLoading);

  if (isLoading) {
    return (
      <div className="w-full min-h-[65vh] py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 animate-pulse">
        <div className="h-4 bg-slate-200 rounded w-48 mb-6" />
        <div className="space-y-3">
          <div className="h-8 bg-slate-200 rounded w-3/4" />
          <div className="h-4 bg-slate-200 rounded w-1/2" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            <div className="aspect-16/10 bg-slate-200 rounded-2xl" />
            <div className="grid grid-cols-4 gap-3">
              <div className="h-20 bg-slate-200 rounded-xl" />
              <div className="h-20 bg-slate-200 rounded-xl" />
              <div className="h-20 bg-slate-200 rounded-xl" />
              <div className="h-20 bg-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="space-y-4">
            <div className="h-64 bg-slate-200 rounded-2xl" />
            <div className="h-48 bg-slate-200 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isNotFound || !property) {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8 bg-slate-50">
        <div className="max-w-xl w-full text-center space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-slate-200 shadow-xl shadow-slate-100">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            <span>Listing Not Found</span>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#142533] font-serif-title">
              Auction Property Not Available
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              The property <span className="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-800">{propertyIdOrSlug || 'requested'}</span> could not be found or has concluded. Please explore our active inventory.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={onBack}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-sm transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Properties</span>
            </button>
            <button
              onClick={() => onNavigate('property', '/properties')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#D89B30] hover:bg-[#c58920] text-[#142533] font-semibold text-sm transition-all shadow-md cursor-pointer"
            >
              <Building className="w-4 h-4" />
              <span>Browse All Bank Auctions</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Actual market estimate from the API (only if explicitly provided)
  const rawMarketEstimate = Number(
    property.raw?.market_estimate || property.raw?.market_value || 0
  );
  const hasRealMarketEstimate = rawMarketEstimate > property.reservePrice;
  const discountPercent = hasRealMarketEstimate
    ? calculateDiscount(property.reservePrice, rawMarketEstimate)
    : 0;
  const savingsAmount = hasRealMarketEstimate ? rawMarketEstimate - property.reservePrice : 0;

  // Post-Auction / Bank Sale Price from API
  const rawPostAuctionPrice =
    property.postAuctionPrice !== undefined && property.postAuctionPrice !== null
      ? Number(property.postAuctionPrice)
      : (property.raw?.post_auction_price !== undefined && property.raw?.post_auction_price !== null && property.raw?.post_auction_price !== ''
          ? Number(property.raw.post_auction_price)
          : undefined);

  // Official Bank Name & Matched Logo for auction property
  const bankName =
    matchedBankInfo.displayName ||
    (property.bank_name && property.bank_name.trim()) ||
    (property.bankName && property.bankName.trim()) ||
    ((property.raw as any)?.bank_name && String((property.raw as any).bank_name).trim()) ||
    '';
  const bankLogoUrl = !bankLogoFailed ? matchedBankInfo.logoUrl : null;

  const hasPostAuctionPrice = Boolean(
    rawPostAuctionPrice !== undefined &&
    !isNaN(rawPostAuctionPrice) &&
    rawPostAuctionPrice > 0
  );
  const postAuctionPriceValue = hasPostAuctionPrice ? rawPostAuctionPrice! : 0;

  const rawPostAuctionDate =
    property.postAuctionPriceDate ||
    property.raw?.post_auction_price_date ||
    undefined;

  // Format date as "DD MMM YYYY" (e.g. 15 Oct 2024)
  const formatPostAuctionDate = (dateStr?: string) => {
    if (!dateStr || !dateStr.trim()) return '';
    try {
      const d = new Date(dateStr.trim());
      if (isNaN(d.getTime())) return dateStr.trim();
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr.trim();
    }
  };
  const formattedPostAuctionDate = formatPostAuctionDate(rawPostAuctionDate);
  const formattedAuctionDate = formatPostAuctionDate(property.auctionDate);
  const formattedEmdDeadline = formatPostAuctionDate(property.emdDeadline);

  // Real location formatting using actual API values
  const addressParts = [
    property.location?.address?.trim(),
    property.areaName || property.location?.locality?.trim(),
    property.cityName || property.location?.city?.trim(),
    property.stateName || property.location?.state?.trim(),
    property.location?.pinCode?.trim(),
  ].filter(Boolean);
  const formattedAddress = Array.from(new Set(addressParts)).join(', ');

  // Direct Google Maps redirect from backend or address search query
  const googleMapsHref =
    property.googleMapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      formattedAddress || [property.location?.address, property.location?.city, property.location?.state].filter(Boolean).join(', ')
    )}`;

  const handleShare = () => {
    if (property) {
      openShareModal(property);
    }
  };

  // Documents from API
  const propertyDocs: PropertyDocument[] = property.documents || [];

  // Primary YouTube video URL (for click-to-redirect to YouTube)
  const primaryVideo = property.videos && property.videos.length > 0 ? property.videos[0] : null;
  const primaryVideoUrl = primaryVideo
    ? getYouTubeWatchUrl(primaryVideo.video_url || primaryVideo.video_path)
    : '';

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] text-slate-800 pb-16 selection:bg-[#D89B30]/30">
      {/* 1. ARCHITECTURAL BREADCRUMB BAR */}
      <div className="w-full bg-[#142533] text-white border-b border-white/10 py-3">
        <div className="w-full max-w-[1500px] mx-auto px-3 sm:px-6 lg:px-12 xl:px-16 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <button
              onClick={() => onNavigate('home')}
              className="flex items-center gap-1.5 hover:text-[#D89B30] transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#D89B30]" />
              <span>Home</span>
            </button>
            <ChevronRight className="w-3 h-3 text-slate-500" />
            <button
              onClick={onBack}
              className="hover:text-[#D89B30] transition-colors cursor-pointer"
            >
              Auction Inventory
            </button>
            <ChevronRight className="w-3 h-3 text-slate-500 hidden sm:inline-block" />
            <span className="text-slate-400 font-mono truncate max-w-[200px] sm:max-w-xs">{property.title}</span>
          </div>

          <div className="flex items-center gap-2.5">

            {primaryVideoUrl && (
              <a
                href={primaryVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 transition-all cursor-pointer shadow-xs"
                title="Watch on YouTube"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Watch on YouTube</span>
                <ExternalLink className="w-3 h-3 ml-0.5" />
              </a>
            )}

            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#D89B30]" />
              <span>Back to Listings</span>
            </button>

            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 transition-all cursor-pointer"
              title="Share Property"
            >
              <Share2 className="w-3.5 h-3.5 text-[#D89B30]" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. TOP HERO HEADER */}
      <section className="relative w-full bg-gradient-to-b from-[#F5EFE6] via-[#FAF8F5] to-white border-b border-[#E8E2D5] py-6 sm:py-8">
        <div className="w-full max-w-[1500px] mx-auto px-3 sm:px-6 lg:px-12 xl:px-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Left 8 cols: Property Identity & Dynamic Badges */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                {bankName && (
                  <span
                    className={`rounded-xl bg-[#FAF8F5] border border-[#EAE3D2] text-[#142533] text-xs font-bold flex items-center gap-2.5 shadow-2xs ${
                      bankLogoUrl ? 'p-0 pr-3.5 overflow-hidden' : 'px-3.5 py-1.5'
                    }`}
                  >
                    {bankLogoUrl ? (
                      <span className="h-9 sm:h-10 w-16 sm:w-20 p-0 bg-white border-r border-[#EAE3D2] flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={bankLogoUrl}
                          alt={`${bankName} Logo`}
                          onError={() => setBankLogoFailed(true)}
                          className="w-full h-full object-contain"
                        />
                      </span>
                    ) : (
                      <Landmark className="w-4 h-4 text-[#D89B30] shrink-0" />
                    )}
                    <span className="py-1.5">Bank: <strong className="font-extrabold text-[#142533]">{bankName}</strong></span>
                  </span>
                )}
                {formattedAuctionDate && (
                  <span className="px-3.5 py-1.5 rounded-xl bg-white border border-[#E2DDD2] text-[#142533] text-xs font-mono font-bold flex items-center gap-1.5 shadow-2xs">
                    <Calendar className="w-3.5 h-3.5 text-[#D89B30] shrink-0" />
                    <span>Auction Date: {formattedAuctionDate}</span>
                  </span>
                )}
                {primaryVideoUrl && (
                  <a
                    href={primaryVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-red-100 transition-colors shadow-2xs"
                    title="Watch property video tour on YouTube"
                  >
                    <Play className="w-3 h-3 fill-red-600 text-red-600" />
                    <span>Watch on YouTube</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>

              <h1 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#142533] tracking-tight leading-tight">
                {property.title}
              </h1>

              {formattedAddress && (
                <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-xs sm:text-sm text-slate-600">
                  <a
                    href={googleMapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 font-medium text-slate-700 hover:text-[#D89B30] transition-colors group cursor-pointer"
                    title="Open location in Google Maps"
                  >
                    <MapPin className="w-4 h-4 text-[#D89B30] group-hover:scale-110 transition-transform shrink-0" />
                    <span className="underline decoration-dotted decoration-slate-300 underline-offset-4 group-hover:decoration-[#D89B30]">
                      {formattedAddress}
                    </span>
                    <ExternalLink className="w-3 h-3 text-[#D89B30] opacity-70 group-hover:opacity-100 shrink-0" />
                  </a>
                </div>
              )}
            </div>

            {/* Right 4 cols: High-Impact Pricing Snapshot Box */}
            <div className="lg:col-span-4 bg-white rounded-3xl border border-[#E2DDD2] p-6 shadow-md flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-3">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  {hasPostAuctionPrice ? 'Auction & Bank Sale Pricing' : 'Price'}
                </span>
                {hasPostAuctionPrice ? (
                  <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-full bg-[#FAF1DE] text-[#9A6007] border border-[#D89B30]/40 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#D89B30]" />
                    <span>Direct Bank Sale</span>
                  </span>
                ) : hasRealMarketEstimate && discountPercent > 0 ? (
                  <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Save ~{discountPercent}%
                  </span>
                ) : property.propertyStatus ? (
                  <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                    {property.propertyStatus}
                  </span>
                ) : null}
              </div>

              {/* Price Details */}
              {hasPostAuctionPrice ? (
                <div className="space-y-3">
                  {/* Post-Auction / Bank Sale Price Card with cut-through Reserve Price */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[#FAF8F5] via-[#FFFDF9] to-[#FAF1DE]/50 border-2 border-[#D89B30]/60 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-mono font-extrabold uppercase tracking-wide text-[#9A6007]">
                        Post-Auction / Bank Sale Price
                      </span>
                      <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-md bg-[#D89B30] text-[#142533]">
                        OFFER
                      </span>
                    </div>

                    <div className="flex items-baseline flex-wrap gap-2.5">
                      <span className="font-serif text-3xl sm:text-4xl font-extrabold text-[#142533]">
                        {formatINR(postAuctionPriceValue)}
                      </span>
                      {property.reservePrice > 0 && (
                        <div className="flex items-center gap-1.5 text-slate-400 font-mono text-xs sm:text-sm">
                          <span>Reserve:</span>
                          <span className="line-through font-semibold text-slate-400 text-sm sm:text-base decoration-red-500/80 decoration-1 sm:decoration-2">
                            {formatINR(property.reservePrice)}
                          </span>
                        </div>
                      )}
                    </div>

                    {property.reservePrice > postAuctionPriceValue && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                        <span>Save {formatINR(property.reservePrice - postAuctionPriceValue)}</span>
                        <span className="text-[11px] font-normal text-emerald-700">
                          (~{Math.round(((property.reservePrice - postAuctionPriceValue) / property.reservePrice) * 100)}% below Reserve)
                        </span>
                      </div>
                    )}

                    {formattedPostAuctionDate && (
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#D89B30]/20 font-mono text-slate-600">
                        <span className="text-[11px] text-slate-500">Price Updated/Offered On:</span>
                        <span className="font-bold text-[#142533]">{formattedPostAuctionDate}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="font-serif text-3xl sm:text-4xl font-extrabold text-[#142533]">
                    {property.reservePrice > 0 ? formatINR(property.reservePrice) : 'Price on Request'}
                  </div>
                  {hasRealMarketEstimate && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400 line-through">Market Est: {formatINR(rawMarketEstimate)}</span>
                      <span className="text-emerald-700 font-bold">
                        (₹{((rawMarketEstimate - property.reservePrice) / 10000000).toFixed(2)} Cr Below Market)
                      </span>
                    </div>
                  )}
                </div>
              )}

              {(property.emdAmount > 0 || formattedEmdDeadline) && (
                <div className="rounded-xl bg-[#FAF8F5] border border-[#EAE3D2] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#9A6007] block font-mono">
                      EMD Amount
                    </span>
                    <span className="font-extrabold text-sm sm:text-base text-[#142533] font-mono tabular-nums">
                      {property.emdAmount > 0 ? formatINR(property.emdAmount) : 'On Request'}
                    </span>
                  </div>
                  {formattedEmdDeadline && (
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block font-mono">
                        EMD Last Date
                      </span>
                      <span className="font-bold text-xs text-[#142533] font-mono">
                        {formattedEmdDeadline}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <button
                id={`btn-hero-express-interest-${property.id}`}
                onClick={() => onExpressInterest(property)}
                className="w-full py-3.5 px-4 rounded-xl bg-[#D89B30] hover:bg-[#C58920] text-[#142533] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span>Express Interest &amp; Enquire</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. MAIN DOSSIER BODY & SPLIT COLUMNS */}
      <main className="w-full max-w-[1500px] mx-auto px-6 sm:px-10 lg:px-16 xl:px-20 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column (8 cols): Visual Gallery, Verification Tabs & Specifications */}
          <div className="lg:col-span-8 space-y-8">
            {/* Gallery Viewer */}
            <div className="space-y-3">
              {(() => {
                const hasRealImages = property.images && property.images.length > 0;
                const currentImg = hasRealImages
                  ? property.images[selectedImageIndex] || property.images[0]
                  : getPropertyFallbackImage(property.propertyType);

                return (
                  <>
                    <div className="rounded-3xl overflow-hidden bg-slate-900 aspect-16/10 relative border border-[#E2DDD2] shadow-lg group">
                      <img
                        src={currentImg}
                        alt={property.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-700"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          const fb = getPropertyFallbackImage(property.propertyType);
                          if (target.src !== fb) target.src = fb;
                        }}
                      />
                      {/* Official Brand Logo Watermark only */}
                      <PropertyWatermark variant="corner" position="top-right" size="md" />
                    </div>

                    {/* Clean Address, Map & Gallery Meta Bar Below Image */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white rounded-2xl p-3.5 sm:px-4 border border-[#E2DDD2] text-xs shadow-2xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="w-4 h-4 text-[#D89B30] shrink-0" />
                        <span className="font-medium text-slate-700 truncate">
                          {formattedAddress || property.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
                        {hasRealImages && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E8E2D5] text-[#142533] text-[11px] font-mono font-semibold">
                            Photo {selectedImageIndex + 1} of {property.images.length}
                          </span>
                        )}
                        <a
                          href={googleMapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#D89B30] hover:bg-[#C58920] text-[#142533] font-bold text-[11px] flex items-center gap-1 transition-all shadow-2xs cursor-pointer"
                          title="Open location in Google Maps"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>Open Map</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* Thumbnails Carousel */}
              {property.images && property.images.length > 1 && (
                <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
                  {property.images.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedImageIndex(idx)}
                      className={`relative w-24 sm:w-28 h-16 sm:h-18 rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                        selectedImageIndex === idx
                          ? 'border-[#D89B30] shadow-md ring-2 ring-[#D89B30]/30 scale-102'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt={`Asset Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Property Video Tour (YouTube Embed / HTML5 Video Player) */}
            {property.videos && property.videos.length > 0 && (
              <PropertyVideoPlayer
                videos={property.videos}
                propertyTitle={property.title}
              />
            )}

            {/* Property Overview / Description (if provided by API) */}
            {property.description && property.description.trim() && (
              <div className="bg-white rounded-3xl border border-[#E2DDD2] p-6 sm:p-8 space-y-4 shadow-xs">
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#142533]">
                  Property Overview &amp; Description
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {property.description}
                </p>
              </div>
            )}

            {/* Verified Listing Details */}
            <div className="bg-white rounded-3xl border border-[#E2DDD2] p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-4">
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#142533]">
                  Listing Details &amp; Specifications
                </h3>
              </div>

              {/* Post-Auction / Bank Sale Price Section - ONLY when valid */}
              {hasPostAuctionPrice && (
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-[#FAF8F5] via-white to-[#FAF1DE]/40 border-2 border-[#D89B30]/40 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-[#FAF1DE] text-[#9A6007] border border-[#D89B30]/30 shrink-0">
                        <Landmark className="w-4 h-4 text-[#D89B30]" />
                      </div>
                      <div>
                        <h4 className="font-serif font-bold text-base sm:text-lg text-[#142533]">
                          Post-Auction / Bank Sale Price
                        </h4>
                        <p className="text-xs text-slate-500">
                          Direct acquisition opportunity from bank post-auction under statutory mandate
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#142533] text-[#D89B30] text-xs font-mono font-bold">
                      Direct Bank Sale
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E8E2D5]">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                        Original Reserve Price
                      </span>
                      <span className="font-bold text-sm sm:text-base text-slate-400 line-through font-mono">
                        {property.reservePrice > 0 ? formatINR(property.reservePrice) : 'On Request'}
                      </span>
                    </div>

                    <div className="p-3 bg-[#FAF1DE]/60 rounded-xl border border-[#D89B30]/40">
                      <span className="text-[10px] uppercase font-bold text-[#9A6007] block font-mono">
                        Post-Auction / Bank Sale Price
                      </span>
                      <span className="font-extrabold text-base sm:text-lg text-[#142533] font-mono">
                        {formatINR(postAuctionPriceValue)}
                      </span>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                        Price Updated/Offered On
                      </span>
                      <span className="font-bold text-sm sm:text-base text-slate-800 font-mono">
                        {formattedPostAuctionDate || 'Active Mandate'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Key Area Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {property.totalArea ? (
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D5]">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                      Total Area
                    </span>
                    <span className="font-bold text-sm sm:text-base text-[#142533] mt-0.5 block">
                      {property.totalArea.toLocaleString('en-IN')} {property.areaUnit || ''}
                    </span>
                  </div>
                ) : null}

                {property.builtUpArea ? (
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D5]">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                      Built-Up Area
                    </span>
                    <span className="font-bold text-sm sm:text-base text-[#142533] mt-0.5 block">
                      {property.builtUpArea.toLocaleString('en-IN')} {property.areaUnit || 'sq.ft'}
                    </span>
                  </div>
                ) : null}

                {property.carpetAreaSqFt ? (
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D5]">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                      Carpet Area
                    </span>
                    <span className="font-bold text-sm sm:text-base text-[#142533] mt-0.5 block">
                      {property.carpetAreaSqFt.toLocaleString('en-IN')} sq.ft
                    </span>
                  </div>
                ) : null}

                {bankName && (
                  <div
                    className={`rounded-2xl bg-[#FAF8F5] border border-[#E8E2D5] col-span-2 sm:col-span-1 flex items-center gap-3 min-w-0 ${
                      bankLogoUrl ? 'p-0 pr-4 overflow-hidden' : 'p-4'
                    }`}
                  >
                    {bankLogoUrl && (
                      <div className="h-full min-h-[60px] w-20 sm:w-24 p-0 bg-white border-r border-[#E8E2D5] flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={bankLogoUrl}
                          alt={`${bankName} Logo`}
                          onError={() => setBankLogoFailed(true)}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className={`min-w-0 flex-1 ${bankLogoUrl ? 'py-3' : ''}`}>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">
                        Bank Name
                      </span>
                      <span className="font-bold text-sm sm:text-base text-[#142533] mt-0.5 block truncate" title={bankName}>
                        {bankName}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Asset & Statutory Specifications Table */}
              <div className="border border-[#E8E2D5] rounded-2xl overflow-hidden text-xs">
                <div className="bg-[#FAF8F5] px-4 py-2.5 border-b border-[#E8E2D5] font-mono font-bold text-[11px] text-[#9A6007] uppercase">
                  Asset &amp; Statutory Parameters
                </div>
                <div className="divide-y divide-[#E8E2D5]">
                  {bankName && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5 bg-slate-50 items-center gap-2">
                      <span className="text-slate-500 font-mono">Bank Name</span>
                      <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center gap-2.5 min-w-0">
                        {bankLogoUrl && (
                          <span className="h-10 w-18 sm:h-11 sm:w-22 p-0 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                            <img
                              src={bankLogoUrl}
                              alt={`${bankName} Logo`}
                              onError={() => setBankLogoFailed(true)}
                              className="w-full h-full object-contain"
                            />
                          </span>
                        )}
                        <span className="font-mono font-bold text-[#142533]">{bankName}</span>
                      </div>
                    </div>
                  )}
                  {formattedAuctionDate && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">Auction Date</span>
                      <span className="col-span-2 sm:col-span-3 font-mono font-bold text-[#142533]">
                        {formattedAuctionDate}
                      </span>
                    </div>
                  )}
                  {property.emdAmount > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">EMD Amount</span>
                      <span className="col-span-2 sm:col-span-3 font-mono font-bold text-[#142533]">
                        {formatINR(property.emdAmount)}
                      </span>
                    </div>
                  )}
                  {formattedEmdDeadline && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">EMD Last Date</span>
                      <span className="col-span-2 sm:col-span-3 font-mono font-bold text-[#142533]">
                        {formattedEmdDeadline}
                      </span>
                    </div>
                  )}
                  {property.location?.city && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">City / District</span>
                      <span className="col-span-2 sm:col-span-3 font-bold text-slate-800">{property.location.city}</span>
                    </div>
                  )}
                  {property.location?.state && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">State</span>
                      <span className="col-span-2 sm:col-span-3 font-medium text-slate-800">{property.location.state}</span>
                    </div>
                  )}
                  {property.location?.pinCode && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-2.5">
                      <span className="text-slate-500 font-mono">Postal Code</span>
                      <span className="col-span-2 sm:col-span-3 font-mono font-medium text-slate-800">{property.location.pinCode}</span>
                    </div>
                  )}
                  {property.location?.address && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 px-4 py-3 items-center">
                      <span className="text-slate-500 font-mono">Registered Address</span>
                      <div className="col-span-2 sm:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-slate-700 leading-relaxed font-mono text-[11px]">
                          {property.location.address}
                        </span>
                        <a
                          href={googleMapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF1DE] hover:bg-[#F5E5C4] text-[#9A6007] text-xs font-bold transition-colors shrink-0 w-fit cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#D89B30]" />
                          <span>View on Google Maps</span>
                          <ExternalLink className="w-3 h-3 text-[#D89B30]" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Real Amenities from API */}
              {property.amenities && property.amenities.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-[#F1EFEA]">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 block">
                    Amenities &amp; Features:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {property.amenities.map((amenity: string, i: number) => (
                      <span
                        key={i}
                        className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#E8E2D5] text-xs font-medium text-slate-800 flex items-center gap-1.5 shadow-2xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D89B30]" />
                        <span>{amenity}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Official Uploaded Documents (Only if actually uploaded to API) */}
            {propertyDocs.length > 0 && (
              <div className="bg-white rounded-3xl border border-[#E2DDD2] p-6 sm:p-8 space-y-4 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-3">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-5 h-5 text-[#D89B30]" />
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#142533]">
                      Official Notice Documents ({propertyDocs.length})
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {propertyDocs.map((doc, idx) => (
                    <div
                      key={doc.id || idx}
                      className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D5] flex flex-col justify-between space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-xl bg-white border border-[#E2DDD2] text-[#9A6007] shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-sm break-all">{doc.document_name}</p>
                          <span className="uppercase text-[10px] font-semibold text-slate-500 font-mono">
                            {doc.document_type || 'PDF'}
                          </span>
                        </div>
                      </div>

                      {doc.url && (
                        <div className="pt-2 border-t border-slate-200/60">
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D89B30] hover:text-[#9A6007] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Official Notice</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column (4 cols): Sticky Bidding Desk & Direct Advisory Desk */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {/* Live Bidding Box */}
            <div className="bg-[#142533] text-white rounded-3xl p-6 sm:p-7 space-y-5 border border-white/10 shadow-xl relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-xs font-mono font-bold text-[#D89B30] uppercase tracking-wider flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-[#D89B30]" />
                  <span>Advisory &amp; Pricing Desk</span>
                </span>
              </div>

              {/* Financial Breakdown Rows */}
              <div className="space-y-2.5 text-xs pt-1">
                {/* Show Post-Auction / Bank Sale Price FIRST when valid */}
                {hasPostAuctionPrice && (
                  <div className="p-3 rounded-xl bg-[#D89B30]/15 border border-[#D89B30]/50 space-y-1.5 my-1">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[#D89B30] font-bold text-[11px] font-mono uppercase tracking-wide">
                        Post-Auction / Bank Sale Price:
                      </span>
                      <span className="font-extrabold text-[#D89B30] font-mono text-base">
                        {formatINR(postAuctionPriceValue)}
                      </span>
                    </div>
                    {formattedPostAuctionDate && (
                      <div className="flex justify-between items-center text-[10px] font-mono text-slate-300 pt-1 border-t border-white/10">
                        <span>Price Updated/Offered On:</span>
                        <span className="text-white font-semibold">{formattedPostAuctionDate}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between py-1.5 border-b border-white/10">
                  <span className="text-slate-300">
                    {hasPostAuctionPrice ? 'Original Reserve Price:' : 'Reserve Price:'}
                  </span>
                  <span className={`font-mono text-sm ${hasPostAuctionPrice ? 'line-through text-slate-400 font-semibold decoration-red-400/80' : 'font-bold text-white'}`}>
                    {property.reservePrice > 0 ? formatINR(property.reservePrice) : 'On Request'}
                  </span>
                </div>

                {property.emdAmount > 0 && (
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-300">EMD Amount:</span>
                    <span className="font-mono font-bold text-[#D89B30] text-sm">
                      {formatINR(property.emdAmount)}
                    </span>
                  </div>
                )}

                {formattedEmdDeadline && (
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-300">EMD Last Date:</span>
                    <span className="font-mono font-semibold text-white text-sm">
                      {formattedEmdDeadline}
                    </span>
                  </div>
                )}

                {formattedAuctionDate && (
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#D89B30]" />
                      <span>Auction Date:</span>
                    </span>
                    <span className="font-mono font-bold text-white text-sm">
                      {formattedAuctionDate}
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-2">
                <button
                  id={`btn-express-interest-desk-${property.id}`}
                  onClick={() => onExpressInterest(property)}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#D89B30] hover:bg-[#C58920] text-[#142533] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span>Express Interest &amp; Enquire</span>
                </button>

                {primaryVideoUrl && (
                  <a
                    href={primaryVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xs"
                    title="Open official video tour on YouTube"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Watch Video Tour on YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                {primaryPhone && (
                  <a
                    href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
                    className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    <Phone className="w-4 h-4 text-[#D89B30]" />
                    <span>Advisory Desk: {primaryPhone}</span>
                  </a>
                )}

                {whatsappNumber && (
                  <a
                    href={`https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '')}?text=Hi%2C%20I%20am%20interested%20in%20auction%20property%3A%20${encodeURIComponent(
                      property.title
                    )}${property.reservePrice > 0 ? `%20-%20Reserve%3A%20${encodeURIComponent(formatINR(property.reservePrice))}` : ''}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp Advisory Desk</span>
                  </a>
                )}
              </div>
            </div>

            {/* Auctions & More Site Inspection & Advisory Liaison Desk Card */}
            <div className="bg-white rounded-3xl border border-[#E2DDD2] p-5 shadow-xs space-y-3 text-xs">
              <div className="flex items-center gap-2 text-[#9A6007] font-bold">
                <Building className="w-4 h-4" />
                <span>Site Inspection &amp; Liaison</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Schedule an on-site property inspection or request complete legal and title documentation from our advisory desk.
              </p>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-slate-400 font-mono text-[11px]">By Prior Request</span>
                <button
                  onClick={() => onExpressInterest(property)}
                  className="text-xs font-bold text-[#D89B30] hover:text-[#9A6007] flex items-center gap-1 cursor-pointer"
                >
                  <span>Request Site Visit</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Share & Quick Actions */}
            <div className="bg-white rounded-2xl border border-[#E2DDD2] p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-700">Share this Property:</span>
              <button
                onClick={handleShare}
                className="px-4 py-2 rounded-xl bg-[#FAF1DE] hover:bg-[#F3E2BD] border border-[#D89B30]/40 text-[#9A6007] hover:text-[#142533] font-bold flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
                title="Share this property"
              >
                <Share2 className="w-3.5 h-3.5 text-[#D89B30]" />
                <span>Share Property</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* 4. SIMILAR DISTRESSED AUCTION INVENTORY SECTION */}
      {relatedProperties.length > 0 && (
        <section className="w-full bg-[#FAF8F5] border-t border-[#E8E2D5] pt-10 sm:pt-12 pb-8 sm:pb-10">
          <div className="w-full max-w-[1500px] mx-auto px-6 sm:px-10 lg:px-16 xl:px-20 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#9A6007] block">
                  EXPLORE COMPARABLE OPPORTUNITIES
                </span>
                <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#142533]">
                  Similar Distressed Auction Assets
                </h3>
              </div>
              <button
                onClick={onBack}
                className="text-xs sm:text-sm font-semibold text-[#D89B30] hover:text-[#9A6007] flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <span>View All Inventory</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedProperties.map((rel) => {
                const relMarketEst = Number(rel.raw?.market_estimate || rel.raw?.market_value || 0);
                const relHasMarketEst = relMarketEst > rel.reservePrice;
                const relDiscount = relHasMarketEst ? calculateDiscount(rel.reservePrice, relMarketEst) : 0;
                const relImage = rel.images && rel.images.length > 0 ? rel.images[0] : getPropertyFallbackImage(rel.propertyType);
                const relBankInfo = resolveMatchedBank(rel, banks);
                const relBankKey = String(rel.id);
                const relBankLogoUrl =
                  relBankInfo.logoUrl && !failedRelatedBankLogos[relBankKey]
                    ? relBankInfo.logoUrl
                    : null;
                return (
                  <div
                    key={rel.id}
                    onClick={() => {
                      onSelectRelatedProperty(rel);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="bg-white rounded-2xl border border-[#E2DDD2] overflow-hidden hover:border-[#D89B30] hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between group shadow-2xs"
                  >
                    <div className="aspect-16/10 relative overflow-hidden bg-slate-100">
                      <img
                        src={relImage}
                        alt={rel.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          const fb = getPropertyFallbackImage(rel.propertyType);
                          if (target.src !== fb) target.src = fb;
                        }}
                      />
                      <PropertyWatermark variant="corner" position="top-right" size="sm" />
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        {relDiscount > 0 && (
                          <div>
                            <span className="px-2 py-0.5 rounded bg-[#D89B30] text-[#142533] font-bold text-[10px]">
                              Save ~{relDiscount}%
                            </span>
                          </div>
                        )}
                        {(relBankInfo.displayName || relBankLogoUrl) && (
                          <div
                            className={`flex items-center gap-2 rounded-lg bg-[#FAF8F5] border border-[#EAE3D2] text-[#142533] text-[11px] font-semibold w-fit max-w-full ${
                              relBankLogoUrl ? 'p-0 pr-2.5 overflow-hidden' : 'px-2.5 py-1'
                            }`}
                          >
                            {relBankLogoUrl ? (
                              <span className="h-8 w-14 sm:h-9 sm:w-16 p-0 bg-white border-r border-[#EAE3D2] flex items-center justify-center shrink-0 overflow-hidden">
                                <img
                                  src={relBankLogoUrl}
                                  alt={`${relBankInfo.displayName || 'Bank'} logo`}
                                  onError={() =>
                                    setFailedRelatedBankLogos((prev) => ({
                                      ...prev,
                                      [relBankKey]: true,
                                    }))
                                  }
                                  className="w-full h-full object-contain"
                                  loading="lazy"
                                  decoding="async"
                                />
                              </span>
                            ) : (
                              <Landmark className="w-4 h-4 text-[#D89B30] shrink-0" />
                            )}
                            {relBankInfo.displayName && (
                              <span className="truncate font-bold text-[#142533] py-1">
                                {relBankInfo.displayName}
                              </span>
                            )}
                          </div>
                        )}
                        <h4 className="font-serif font-bold text-sm text-[#142533] group-hover:text-[#9A6007] transition-colors line-clamp-2">
                          {rel.title}
                        </h4>
                        {rel.auctionDate && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 font-mono">
                            <Calendar className="w-3 h-3 text-[#D89B30] shrink-0" />
                            <span>Auction: {formatPostAuctionDate(rel.auctionDate)}</span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-[#9A6007] block font-mono">
                            {rel.postAuctionPrice ? 'Bank Sale Price' : 'Price'}
                          </span>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="font-serif font-extrabold text-base text-[#142533]">
                              {rel.postAuctionPrice ? formatINR(rel.postAuctionPrice) : (rel.reservePrice > 0 ? formatINR(rel.reservePrice) : 'On Request')}
                            </span>
                            {rel.postAuctionPrice && rel.reservePrice > 0 && (
                              <span className="text-xs text-slate-400 line-through decoration-red-400/80 font-mono">
                                {formatINR(rel.reservePrice)}
                              </span>
                            )}
                          </div>
                          {rel.emdAmount > 0 && (
                            <span className="text-[11px] font-mono font-semibold text-slate-600 block mt-0.5">
                              EMD: <strong className="text-[#142533]">{formatINR(rel.emdAmount)}</strong>
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-[#D89B30] flex items-center gap-1">
                          <span>View Details</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Bottom CTA Banner */}
      <AuctionCtaBanner onNavigate={onNavigate} />
    </div>
  );
};
