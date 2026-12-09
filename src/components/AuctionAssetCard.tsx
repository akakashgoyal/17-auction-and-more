import React, { useState, useMemo, useEffect } from 'react';
import { AuctionAsset } from '../types';
import { formatINR } from '../utils/storage';
import { PropertyWatermark } from './PropertyWatermark';
import { getPropertyFallbackImage } from '../data/fallbackImages';
import { useApi } from '../context/ApiContext';
import { resolveMatchedBankByFields } from '../utils/bankUtils';
import {
  MapPin,
  Building2,
  Share2,
  ArrowRight,
  Scale,
  Bell,
  Calendar,
} from 'lucide-react';

interface AuctionAssetCardProps {
  asset: AuctionAsset;
  onViewDetails: (asset: AuctionAsset) => void;
  onEnquire?: (asset: AuctionAsset) => void;
  onShare?: (asset: AuctionAsset) => void;
}

export const AuctionAssetCard: React.FC<AuctionAssetCardProps> = ({
  asset,
  onViewDetails,
  onEnquire,
  onShare,
}) => {
  const { openAuctionAssetEnquiryModal, banks } = useApi();
  const [imageError, setImageError] = useState(false);
  const [bankLogoFailed, setBankLogoFailed] = useState(false);

  const matchedBankInfo = useMemo(
    () => resolveMatchedBankByFields({ bankName: asset.bank_name }, banks),
    [asset.bank_name, banks]
  );

  useEffect(() => {
    setBankLogoFailed(false);
  }, [asset.id, matchedBankInfo.logoUrl]);

  const bankLogoUrl = !bankLogoFailed ? matchedBankInfo.logoUrl : null;

  const normalizedStatus = (asset.status || '').toLowerCase().trim();
  const statusConfig =
    normalizedStatus === 'active' || normalizedStatus === 'live'
      ? {
          label: asset.status || 'Active',
          badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
          dotClass: 'bg-emerald-500 animate-pulse',
        }
      : normalizedStatus === 'upcoming'
      ? {
          label: asset.status || 'Upcoming',
          badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
          dotClass: 'bg-amber-500',
        }
      : {
          label: asset.status || '',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
          dotClass: 'bg-slate-400',
        };

  const hasValidImage = Boolean(!imageError && asset.asset_image);

  const locationText = [asset.city, asset.state].filter(Boolean).join(', ');
  const reserveNum = asset.reserve_price !== null && asset.reserve_price !== undefined ? Number(asset.reserve_price) : NaN;
  const hasReserve = !isNaN(reserveNum) && reserveNum > 0;
  const emdNum = asset.emd_amount !== null && asset.emd_amount !== undefined ? Number(asset.emd_amount) : NaN;
  const hasEmd = !isNaN(emdNum) && emdNum > 0;
  const hasQuantity = asset.quantity !== null && asset.quantity !== undefined && String(asset.quantity).trim() !== '' && Number(asset.quantity) > 0;
  const formattedDate = (() => {
    if (!asset.auction_date || !asset.auction_date.trim()) return '';
    const d = new Date(asset.auction_date.trim().replace(' ', 'T'));
    if (isNaN(d.getTime())) return asset.auction_date.trim();
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  })();

  return (
    <div className="group bg-white rounded-2xl border border-slate-200/80 hover:border-[#D89B30]/60 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col overflow-hidden">
      {/* Top Image - Only company logo watermark */}
      <div
        onClick={() => onViewDetails(asset)}
        className="relative aspect-[16/10] bg-[#142533] overflow-hidden cursor-pointer flex items-center justify-center"
      >
        <img
          src={
            hasValidImage
              ? asset.asset_image!
              : getPropertyFallbackImage(asset.category || 'Industrial')
          }
          alt={asset.title}
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />
        <PropertyWatermark variant="corner" position="top-right" size="sm" />
      </div>

      {/* Content Section */}
      <div className="p-4 sm:p-5 flex flex-col flex-1">
        {/* Status Row */}
        {statusConfig.label && (
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${statusConfig.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dotClass}`} />
              <span>{statusConfig.label}</span>
            </span>
          </div>
        )}

        {/* Official Bank Name & Logo (Zero padding around logo, strictly in card body) */}
        {(asset.bank_name || bankLogoUrl) && (
          <div
            className={`flex items-center gap-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE3D2] text-[#142533] text-xs font-semibold w-fit max-w-full mb-2.5 shadow-2xs ${
              bankLogoUrl ? 'p-0 pr-3 overflow-hidden' : 'px-3 py-1.5'
            }`}
          >
            {bankLogoUrl ? (
              <span className="h-9 sm:h-10 w-16 sm:w-20 p-0 bg-white border-r border-[#EAE3D2] flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={bankLogoUrl}
                  alt={`${asset.bank_name || 'Bank'} logo`}
                  onError={() => setBankLogoFailed(true)}
                  className="w-full h-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </span>
            ) : (
              <Building2 className="w-4 h-4 text-[#D89B30] shrink-0" />
            )}
            {asset.bank_name && (
              <span className="truncate font-bold text-[#142533] py-1.5">{asset.bank_name}</span>
            )}
          </div>
        )}

        {asset.title && (
          <h3
            onClick={() => onViewDetails(asset)}
            className="text-base font-bold text-[#142533] group-hover:text-[#D89B30] transition-colors line-clamp-2 cursor-pointer leading-snug mb-2"
            title={asset.title}
          >
            {asset.title}
          </h3>
        )}

        {/* Location & Quantity Row */}
        {(locationText || hasQuantity) && (
          <div className="flex items-center justify-between text-xs text-slate-600 gap-2 mb-3">
            {locationText ? (
              <div className="flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#D89B30] shrink-0" />
                <span className="truncate">{locationText}</span>
              </div>
            ) : (
              <span />
            )}

            {hasQuantity && (
              <div className="flex items-center gap-1 font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                <Scale className="w-3 h-3 text-slate-400" />
                <span>
                  {Number(asset.quantity).toLocaleString('en-IN', { maximumFractionDigits: 3 })} {asset.unit || ''}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Reserve Price & EMD (only when present) */}
        {(hasReserve || hasEmd) && (
          <div
            className={`mt-auto pt-3 border-t border-slate-100 bg-[#FAF8F5] p-3 rounded-xl mb-4 grid gap-3 ${
              hasReserve && hasEmd ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {hasReserve && (
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Reserve Price
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[#142533] font-mono mt-0.5 truncate">
                  {formatINR(reserveNum)}
                </div>
              </div>
            )}
            {hasEmd && (
              <div className={`min-w-0 ${hasReserve ? 'border-l border-slate-200/80 pl-3' : ''}`}>
                <div className="text-[10px] uppercase font-bold tracking-wider text-[#9A6007]">
                  EMD Amount
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[#142533] font-mono mt-0.5 truncate">
                  {formatINR(emdNum)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Auction Date & Card Actions */}
        <div className="space-y-3 mt-auto">
          {formattedDate && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-[#D89B30] shrink-0" />
              <span className="font-medium text-slate-700 font-mono">
                Auction: {formattedDate}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onEnquire ? onEnquire(asset) : openAuctionAssetEnquiryModal(asset)
              }
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#142533] hover:bg-[#203545] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#D89B30]" />
              <span>Enquire</span>
            </button>

            <button
              type="button"
              onClick={() => onViewDetails(asset)}
              className="py-2.5 px-3 rounded-xl bg-[#FAF1DE] hover:bg-[#F3E2BD] border border-[#D89B30]/40 text-[#9A6007] hover:text-[#142533] text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer group/view"
            >
              <span>View Details</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D89B30] group-hover/view:translate-x-0.5 transition-transform" />
            </button>

            {onShare && (
              <button
                type="button"
                onClick={() => onShare(asset)}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-[#D89B30]/50 hover:bg-[#FAF1DE]/50 text-slate-600 hover:text-[#9A6007] transition-colors cursor-pointer shrink-0"
                title="Share this auction"
                aria-label="Share auction"
              >
                <Share2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

