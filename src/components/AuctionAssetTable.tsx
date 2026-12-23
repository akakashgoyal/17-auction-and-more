import React, { useMemo } from 'react';
import { AuctionAsset } from '../types';
import { formatINR } from '../utils/storage';
import { getPropertyFallbackImage } from '../data/fallbackImages';
import { useApi } from '../context/ApiContext';
import { resolveMatchedBankByFields } from '../utils/bankUtils';
import { MapPin, Bell, ArrowRight, Share2 } from 'lucide-react';

interface AuctionAssetTableProps {
  assets: AuctionAsset[];
  onViewDetails: (asset: AuctionAsset) => void;
  onEnquire?: (asset: AuctionAsset) => void;
  onShare?: (asset: AuctionAsset) => void;
}

function formatAssetTableDate(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return '';
  const d = new Date(dateStr.trim().replace(' ', 'T'));
  if (isNaN(d.getTime())) return dateStr.trim();
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getAssetTableStatus(status?: string | null): { label: string; textClass: string } {
  const lower = (status || '').toLowerCase().trim();
  if (lower === 'active' || lower === 'live') {
    return { label: status || 'Active', textClass: 'text-emerald-700' };
  }
  if (lower === 'upcoming') {
    return { label: status || 'Upcoming', textClass: 'text-amber-700' };
  }
  if (lower === 'closed') {
    return { label: status || 'Closed', textClass: 'text-slate-500' };
  }
  return { label: status || '', textClass: 'text-slate-700' };
}

export const AuctionAssetTable: React.FC<AuctionAssetTableProps> = ({
  assets,
  onViewDetails,
  onEnquire,
  onShare,
}) => {
  const { openAuctionAssetEnquiryModal, openShareModal, banks } = useApi();

  const bankNamesByAssetId = useMemo(() => {
    const map = new Map<number, string>();
    for (const asset of assets) {
      const matched = resolveMatchedBankByFields({ bankName: asset.bank_name }, banks);
      map.set(asset.id, asset.bank_name || matched.displayName || '');
    }
    return map;
  }, [assets, banks]);

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-2xs">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#FAF8F5] border-b border-[#E2E8F0] text-[#64748B] font-semibold uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Auction Lot</th>
              <th className="py-3.5 px-4">Bank / Institution</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Location &amp; Quantity</th>
              <th className="py-3.5 px-4 text-right">Reserve &amp; EMD</th>
              <th className="py-3.5 px-4">Auction Date</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assets.map((asset) => {
              const loc = [asset.city, asset.state].filter(Boolean).join(', ');
              const bankDisplayName = bankNamesByAssetId.get(asset.id) || '';
              const referenceId =
                (asset.reference_no && asset.reference_no.trim()) ||
                (asset.id ? `LOT-${asset.id}` : '');
              const reserveNum =
                asset.reserve_price !== null && asset.reserve_price !== undefined
                  ? Number(asset.reserve_price)
                  : NaN;
              const hasReserve = !isNaN(reserveNum) && reserveNum > 0;
              const emdNum =
                asset.emd_amount !== null && asset.emd_amount !== undefined
                  ? Number(asset.emd_amount)
                  : NaN;
              const hasEmd = !isNaN(emdNum) && emdNum > 0;
              const hasQty =
                asset.quantity !== null &&
                asset.quantity !== undefined &&
                String(asset.quantity).trim() !== '' &&
                Number(asset.quantity) > 0;
              const auctionDt = formatAssetTableDate(asset.auction_date);
              const emdDt = formatAssetTableDate(asset.emd_submission_at || asset.emd_submission_date);
              const st = getAssetTableStatus(asset.status);

              return (
                <tr key={asset.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 max-w-[270px]">
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          asset.asset_image ||
                          getPropertyFallbackImage(asset.category || 'Industrial')
                        }
                        alt={asset.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fb = getPropertyFallbackImage(asset.category || 'Industrial');
                          if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                        }}
                        className="w-12 h-10 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => onViewDetails(asset)}
                          className="font-bold text-[#142533] hover:text-[#D89B30] text-left line-clamp-1 cursor-pointer"
                          title={asset.title}
                        >
                          {asset.title}
                        </button>
                        {referenceId && (
                          <span className="block font-mono text-[11px] font-semibold text-slate-500">
                            Ref ID: {referenceId}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    {bankDisplayName ? (
                      <div className="font-semibold text-[#142533] max-w-[180px] truncate" title={bankDisplayName}>
                        {bankDisplayName}
                      </div>
                    ) : asset.seller_name ? (
                      <div className="font-semibold text-[#142533] max-w-[180px] truncate" title={asset.seller_name}>
                        {asset.seller_name}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="text-[#142533] font-medium whitespace-nowrap">
                      {asset.sub_type || asset.category || '—'}
                    </div>
                    {asset.sub_type && asset.category && (
                      <div className="text-[11px] text-slate-500 whitespace-nowrap">
                        {asset.category}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    {loc ? (
                      <div className="text-slate-700 flex items-center gap-1 whitespace-nowrap">
                        <MapPin className="w-3 h-3 text-[#D89B30] shrink-0" />
                        <span>{loc}</span>
                      </div>
                    ) : (
                      !hasQty && <span className="text-slate-400">—</span>
                    )}
                    {hasQty && (
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5 whitespace-nowrap">
                        Qty: {Number(asset.quantity).toLocaleString('en-IN', { maximumFractionDigits: 3 })}{' '}
                        {asset.unit || ''}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {hasReserve ? (
                      <div className="font-bold text-[#142533]">{formatINR(reserveNum)}</div>
                    ) : (
                      !hasEmd && <span className="text-slate-400">—</span>
                    )}
                    {hasEmd && (
                      <div className="text-[11px] text-[#9A6007] font-semibold mt-0.5">
                        EMD: {formatINR(emdNum)}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {auctionDt || emdDt ? (
                      <div className="space-y-0.5">
                        {auctionDt && (
                          <div>
                            Auction: <strong className="text-[#142533]">{auctionDt}</strong>
                          </div>
                        )}
                        {emdDt && (
                          <div>
                            EMD Last: <strong className="text-[#142533]">{emdDt}</strong>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {st.label ? (
                      <span className={`font-semibold ${st.textClass}`}>{st.label}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onEnquire ? onEnquire(asset) : openAuctionAssetEnquiryModal(asset)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D89B30] hover:bg-[#C58920] text-[#142533] font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Bell className="w-3 h-3" />
                        <span>Enquire</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewDetails(asset)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#142533] hover:bg-[#203545] text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>View Details</span>
                        <ArrowRight className="w-3 h-3 text-[#D89B30]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onShare
                            ? onShare(asset)
                            : openShareModal(null, false, undefined, null, asset)
                        }
                        className="p-1.5 rounded-lg border border-slate-200 hover:border-[#D89B30] hover:bg-[#FAF1DE] text-slate-600 hover:text-[#9A6007] transition-colors cursor-pointer"
                        title="Share Lot"
                        aria-label="Share Lot"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
