import React, { useState, useEffect, useMemo } from 'react';
import { Property } from '../types';
import { formatINR, calculateDiscount } from '../utils/storage';
import { useApi } from '../context/ApiContext';
import { resolveMatchedBank } from '../utils/bankUtils';
import {
  MapPin,
  Landmark,
  Bell,
  Share2,
  Calendar,
  ShieldCheck,
  Play,
  ArrowRight,
} from 'lucide-react';
import { PropertyWatermark } from './PropertyWatermark';
import { getPropertyFallbackImage } from '../data/fallbackImages';

interface PropertyCardProps {
  property: Property;
  onSelectProperty: (property: Property) => void;
  onExpressInterest: (property: Property) => void;
  onShareProperty?: (property: Property) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  onSelectProperty,
  onExpressInterest,
  onShareProperty,
}) => {
  const discountPercent = calculateDiscount(property.reservePrice, property.marketEstimate);

  const { banks, openShareModal } = useApi();
  const [imageError, setImageError] = useState(false);
  const [bankLogoFailed, setBankLogoFailed] = useState(false);
  const rawImage = property.images && property.images.length > 0 ? property.images[0] : null;
  const fallbackImage = getPropertyFallbackImage(property.propertyType);
  const displayImage = !imageError && rawImage ? rawImage : fallbackImage;

  const hasPostAuctionPrice = Boolean(
    property.postAuctionPrice &&
    typeof property.postAuctionPrice === 'number' &&
    !isNaN(property.postAuctionPrice) &&
    property.postAuctionPrice > 0
  );
  const postAuctionPrice = hasPostAuctionPrice ? property.postAuctionPrice! : 0;
  const postAuctionDate = property.postAuctionPriceDate;

  // Resolve official bank name and logo for auction property (strictly for content display, not on image)
  const matchedBankInfo = useMemo(
    () => resolveMatchedBank(property, banks),
    [property, banks]
  );

  useEffect(() => {
    setBankLogoFailed(false);
  }, [property.id, matchedBankInfo.logoUrl]);

  const bankName = matchedBankInfo.displayName;
  const bankLogoUrl = !bankLogoFailed ? matchedBankInfo.logoUrl : null;

  const formatOfferDate = (dateStr?: string) => {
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

  return (
    <article className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#D89B30]/60 hover:shadow-lg transition-all duration-300 flex flex-col overflow-hidden relative">
      {/* Top Image - Only company logo watermark on photo */}
      <div
        onClick={() => onSelectProperty(property)}
        className="relative aspect-16/10 w-full overflow-hidden bg-slate-100 flex items-center justify-center cursor-pointer"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSelectProperty(property);
        }}
        title="Click to view property details"
      >
        <img
          src={displayImage}
          alt={property.title}
          onError={() => setImageError(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          decoding="async"
        />

        {/* Brand Logo Watermark on Property Image */}
        <PropertyWatermark variant="corner" position="top-right" size="sm" />
      </div>

      {/* Content Area */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2.5">
          {(hasPostAuctionPrice || (property.videos && property.videos.length > 0)) && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {hasPostAuctionPrice ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#142533] text-[#D89B30] font-mono font-semibold text-[11px] border border-[#D89B30]/40 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D89B30] animate-pulse" />
                  <span>Bank Sale Offer · Direct Sale</span>
                </div>
              ) : (
                <span />
              )}

              {property.videos && property.videos.length > 0 && (
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white font-mono font-bold text-[10px] shadow-2xs">
                  <Play className="w-2.5 h-2.5 fill-white" />
                  <span>Video</span>
                </div>
              )}
            </div>
          )}

          {/* Official Bank Name & Logo (Zero padding around bank logo) */}
          {(bankName || bankLogoUrl) && (
            <div
              className={`flex items-center gap-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE3D2] text-[#142533] text-xs font-semibold w-fit max-w-full shadow-2xs ${
                bankLogoUrl ? 'p-0 pr-3 overflow-hidden' : 'px-3 py-1.5'
              }`}
            >
              {bankLogoUrl ? (
                <span className="h-9 sm:h-10 w-16 sm:w-20 p-0 bg-white border-r border-[#EAE3D2] flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={bankLogoUrl}
                    alt={`${bankName || 'Bank'} logo`}
                    onError={() => setBankLogoFailed(true)}
                    className="w-full h-full object-contain"
                    loading="lazy"
                    decoding="async"
                  />
                </span>
              ) : (
                <Landmark className="w-4 h-4 text-[#D89B30] shrink-0" />
              )}
              {bankName && (
                <span className="truncate py-1.5">
                  Bank: <strong className="font-extrabold text-[#142533]">{bankName}</strong>
                </span>
              )}
            </div>
          )}

          {/* Title */}
          <h3
            onClick={() => onSelectProperty(property)}
            className="font-serif-title text-base sm:text-lg font-bold text-[#142533] group-hover:text-[#D89B30] transition-colors cursor-pointer line-clamp-2 leading-snug"
          >
            {property.title}
          </h3>

          {/* Location */}
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <MapPin className="w-3.5 h-3.5 text-[#D89B30] flex-shrink-0" />
            <span className="truncate">
              {[property.location.locality, property.location.city, property.location.state].filter(Boolean).join(', ') || 'Pan India'}
            </span>
          </div>

          {/* Key Metric Blocks (Reserve / Post-Auction Price & EMD, without Bid Increment) */}
          <div className="pt-2 border-t border-[#F1EFEA] space-y-2.5">
            {hasPostAuctionPrice ? (
              <>
                {/* Post-Auction Discounted Price & Date Showcase */}
                <div className="rounded-xl p-3 sm:p-3.5 bg-gradient-to-br from-[#FAF8F5] via-[#FFFDF9] to-[#FAF1DE]/80 border-2 border-[#D89B30]/60 shadow-xs space-y-2">
                  {/* Header Row: Badge + Cut/Strikethrough Original Reserve Price */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#142533] text-[#D89B30] text-[10px] font-mono font-extrabold uppercase tracking-wide shadow-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D89B30] animate-pulse" />
                      <span>Bank Direct Sale</span>
                    </div>

                    {property.reservePrice > 0 && (
                      <div className="flex items-center gap-1.5 text-xs font-mono ml-auto">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Reserve:</span>
                        <span className="line-through text-slate-400 font-bold decoration-red-500/80 decoration-1 sm:decoration-2">
                          {formatINR(property.reservePrice)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Big Discounted Post-Auction Price + Savings Badge */}
                  <div className="flex items-baseline justify-between gap-2 flex-wrap pt-0.5">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-extrabold text-[#9A6007] block font-mono">
                        Post-Auction Price
                      </span>
                      <span className="font-serif text-xl sm:text-2xl font-black text-[#142533]">
                        {formatINR(postAuctionPrice)}
                      </span>
                    </div>

                    {property.reservePrice > postAuctionPrice && (
                      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-extrabold shadow-2xs">
                        <span>Save {formatINR(property.reservePrice - postAuctionPrice)}</span>
                        <span className="text-[10px] text-emerald-700 font-semibold">
                          (-{Math.round(((property.reservePrice - postAuctionPrice) / property.reservePrice) * 100)}%)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Date: Price Offered On / Updated On */}
                  {postAuctionDate && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D89B30]/30 text-xs font-mono">
                      <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-[#D89B30]" />
                        Price Offered On:
                      </span>
                      <span className="font-bold text-[#142533] text-xs">
                        {formatOfferDate(postAuctionDate)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Reserve Price Highlight */}
                <div className="bg-[#F8F9FA] rounded-xl p-3 border border-[#E2E8F0]/60 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#64748B] block">
                      Reserve Price
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-[#142533] font-sans">
                      {formatINR(property.reservePrice)}
                    </span>
                  </div>
                  <div className="text-right">
                    {property.marketEstimate ? (
                      <>
                        <span className="text-[11px] text-[#94A3B8] line-through block leading-tight">
                          Market: {formatINR(property.marketEstimate)}
                        </span>
                        {discountPercent > 0 && (
                          <span className="text-[11px] font-bold text-emerald-700 block">
                            Save ~{discountPercent}%
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-400 block leading-none">Govt Valuation</span>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* EMD Amount */}
            {property.emdAmount > 0 && (
              <div className="bg-[#FAF8F5] rounded-xl px-3 py-2 border border-[#EAE3D2] flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-500">EMD Amount:</span>
                <span className="font-extrabold text-[#142533] font-mono tabular-nums">
                  {formatINR(property.emdAmount)}
                </span>
              </div>
            )}

            {/* Title Clearance Tag */}
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 bg-emerald-50 rounded-lg px-2.5 py-1 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
              <span className="font-medium truncate">{property.titleClearanceStatus || 'Title Perfection'} · Verified</span>
            </div>

            {/* Auction Date */}
            {property.auctionDate && (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 bg-[#FAF8F5] px-3 py-2 rounded-xl border border-[#EAE3D2]">
                <span className="flex items-center gap-1.5 font-medium text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-[#D89B30] shrink-0" />
                  <span>Auction Date:</span>
                </span>
                <span className="font-bold text-[#142533] font-mono">
                  {formatOfferDate(property.auctionDate)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 border-t border-[#F1EFEA] flex items-center gap-2">
          {/* Property Enquiry Primary CTA (Form 1) */}
          <button
            id={`btn-enquire-${property.id}`}
            onClick={() => onExpressInterest(property)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#142533] hover:bg-[#203545] text-white text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#D89B30]" />
            <span>Enquire</span>
          </button>

          {/* Prominent Redirect Button (Real Property Button with Arrow) */}
          <button
            id={`btn-view-details-${property.id}`}
            onClick={() => onSelectProperty(property)}
            className="py-2.5 px-3.5 rounded-xl bg-[#FAF1DE] hover:bg-[#F3E2BD] border border-[#D89B30]/40 text-[#9A6007] hover:text-[#142533] text-xs sm:text-sm font-bold transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer group/view"
            title="Redirect to complete property listing & documents"
          >
            <span>View Property</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D89B30] group-hover/view:translate-x-0.5 transition-transform" />
          </button>

          {/* Quick Share Button */}
          <button
            id={`btn-share-${property.id}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onShareProperty) {
                onShareProperty(property);
              } else {
                openShareModal(property);
              }
            }}
            className="p-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#FAF1DE] border border-[#E8E2D5] text-[#9A6007] hover:text-[#142533] transition-colors cursor-pointer"
            title="Share Property"
            aria-label="Share Property"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
};
