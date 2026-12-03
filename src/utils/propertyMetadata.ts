import { Property, AuthorityProperty, AuthorityInfo, AuctionAsset } from '../types';
import { BlogPost } from '../data/blogData';
import { formatINR } from './storage';
import { getPropertyFallbackImage, DEFAULT_PROPERTY_FALLBACK_IMAGE } from '../data/fallbackImages';
import { OFFICIAL_SITE_URL, buildEntitySlug, parsePathname } from './routes';

export const DEFAULT_SITE_FAVICON =
  'https://admin.auctionsandmore.in/storage/website/01M36TM28PPRMSB8PHC081NX7G.png';

export interface GeneratedMetadata {
  title: string;
  ogTitle: string;
  description: string;
  keywords: string;
  includeSocialDescription?: boolean;
  imageUrl: string;
  imageType?: string;
  url: string;
  type: string;
  siteName: string;
  faviconUrl?: string;
  propertyId?: string;
  referenceNo?: string;
  lotNo?: string;
  priceFormatted?: string;
  locationText?: string;
  jsonLd: Record<string, any>;
}

export function inferImageMimeType(url?: string | null): string {
  if (!url) return 'image/jpeg';
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  return 'image/jpeg';
}

export function buildKeywords(parts: Array<string | undefined | null>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const part of parts) {
    if (!part || typeof part !== 'string') continue;
    const chunks = part.split(',');
    for (const chunk of chunks) {
      const val = chunk.replace(/\s+/g, ' ').trim();
      if (!val || val.length < 2) continue;
      const key = val.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        cleaned.push(val);
      }
    }
  }
  return cleaned.slice(0, 18).join(', ');
}

export function applyFavicon(faviconUrl?: string | null): void {
  if (typeof document === 'undefined') return;
  const resolvedHref =
    faviconUrl && typeof faviconUrl === 'string' && faviconUrl.trim()
      ? faviconUrl.trim()
      : DEFAULT_SITE_FAVICON;
  const mimeType = inferImageMimeType(resolvedHref);

  const upsertLink = (relValue: string, includeType: boolean) => {
    let el = document.querySelector(`link[rel="${relValue}"]`) as HTMLLinkElement | null;
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', relValue);
      document.head.appendChild(el);
    }
    if (includeType) {
      el.setAttribute('type', mimeType === 'image/jpeg' ? 'image/png' : mimeType);
    }
    el.setAttribute('href', resolvedHref);
  };

  upsertLink('icon', true);
  upsertLink('shortcut icon', true);
  upsertLink('apple-touch-icon', false);
}

export function sanitizeText(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ensures an image URL is an absolute HTTPS/HTTP URL for social media scrapers
 */
export function ensureAbsoluteImageUrl(
  url?: string | null,
  baseUrl: string = OFFICIAL_SITE_URL,
  fallbackPath: string = DEFAULT_PROPERTY_FALLBACK_IMAGE
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const raw = url && typeof url === 'string' && url.trim() ? url.trim() : fallbackPath;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  const cleanPath = raw.replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}`;
}

/**
 * Generate complete Open Graph, Twitter, and Schema.org metadata for a Bank Auction Property
 */
export function formatTitleWithAddress(rawTitle: string, rawAddress?: string | null, maxLen: number = 195): string {
  const cleanTitle = sanitizeText(rawTitle);
  const cleanAddr = sanitizeText(rawAddress).replace(/,\s*,+/g, ',').replace(/^,+\s*|\s*,+$/g, '');
  if (!cleanAddr) return cleanTitle;
  if (cleanTitle.toLowerCase().includes(cleanAddr.toLowerCase())) {
    return cleanTitle;
  }
  const combined = `${cleanTitle} — ${cleanAddr}`;
  if (combined.length <= maxLen) return combined;
  return `${combined.slice(0, maxLen - 3).trimEnd()}...`;
}

export function generatePropertyMetadata(
  property: Partial<Property>,
  baseUrl: string = OFFICIAL_SITE_URL,
  preferredSlugOrId?: string
): GeneratedMetadata {
  const propId = String(property.id || '');
  const refNo = property.propertyReferenceNo || property.auctionReferenceNo || '';
  const rawTitle = sanitizeText(property.title) || 'Verified Bank Auction Property';
  const propType = property.propertyType || property.category || 'Residential';
  const bankName =
    (property.bank_name && property.bank_name.trim()) ||
    (property.bankName && property.bankName.trim()) ||
    property.authority ||
    'Verified Bank Mandate';

  // Format Location & Registered Address
  const locParts = [
    property.location?.locality,
    property.location?.city || property.cityName,
    property.location?.state || property.stateName,
  ].filter(Boolean) as string[];
  const uniqueLocParts = Array.from(new Set(locParts.map((p) => p.trim()))).filter(Boolean);
  const locationText = uniqueLocParts.join(', ') || 'India';

  const registeredAddress =
    sanitizeText(property.location?.address) ||
    sanitizeText((property as any).address) ||
    sanitizeText((property as any).property_address) ||
    sanitizeText((property as any).registered_address) ||
    locationText;

  // Price formatting
  const reservePrice = Number(property.reservePrice || 0);
  const priceFormatted = reservePrice > 0 ? formatINR(reservePrice) : 'Reserve Price on Request';

  // Canonical Property URL matching property slug cleanly
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const canonicalSegment =
    (property.slug && property.slug.trim()) ||
    (preferredSlugOrId && preferredSlugOrId.trim()) ||
    propId;
  const encodedSegment = encodeURIComponent(canonicalSegment.replace(/^\/+/, '')).replace(/%2F/gi, '/');
  const propertyUrl = canonicalSegment ? `${cleanBase}/${encodedSegment}` : `${cleanBase}/`;

  // Title + Registered Address for LinkedIn & all social share previews
  const ogTitle = formatTitleWithAddress(rawTitle, registeredAddress);
  const pageTitle = refNo
    ? `${ogTitle} (Ref: ${refNo}) | ${bankName} Auction | Auctions & More`
    : `${ogTitle} | ${bankName} Auction | Auctions & More`;

  // Dynamic keywords & SEO description tailored for this specific auction property
  const cityName = property.location?.city || property.cityName;
  const stateName = property.location?.state || property.stateName;
  const localityName = property.location?.locality;
  const keywords = buildKeywords([
    rawTitle,
    `${propType} auction`,
    property.propertySubType,
    `${bankName} auction property`,
    property.auctionCategory,
    cityName ? `bank auction property in ${cityName}` : undefined,
    localityName && cityName ? `${localityName} ${cityName} auction` : undefined,
    stateName ? `${stateName} bank auction` : undefined,
    refNo ? `Ref ${refNo}` : undefined,
    'SARFAESI property auction',
    'e-auction property India',
    'Auctions & More',
  ]);

  const description = registeredAddress
    ? `${registeredAddress} | Reserve Price: ${priceFormatted} | ${propertyUrl}`
    : `${rawTitle} — ${bankName} ${propType} Auction (${priceFormatted}) | ${propertyUrl}`;

  // Image resolution: Must be absolute and never empty
  const rawPropImg =
    property.images && property.images.length > 0 && property.images[0]
      ? property.images[0]
      : getPropertyFallbackImage(propType);
  const imageUrl = ensureAbsoluteImageUrl(rawPropImg, baseUrl);
  const imageType = inferImageMimeType(imageUrl);

  // Structured Data (RealEstateListing)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: ogTitle,
    description: description,
    keywords,
    url: propertyUrl,
    image: imageUrl,
    identifier: `${propId}`,
    datePosted: property.auctionDate || undefined,
    category: propType,
    offers: {
      '@type': 'Offer',
      price: reservePrice > 0 ? reservePrice : undefined,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      validFrom: property.auctionDate || undefined,
      description: `Reserve Price: ${priceFormatted}`,
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: cityName || undefined,
      addressRegion: stateName || undefined,
      addressCountry: 'IN',
      streetAddress: registeredAddress || locationText,
    },
  };

  return {
    title: pageTitle,
    ogTitle,
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl,
    imageType,
    url: propertyUrl,
    type: 'article',
    siteName: 'Auctions & More',
    propertyId: propId,
    referenceNo: refNo || undefined,
    priceFormatted,
    locationText: registeredAddress || locationText,
    jsonLd,
  };
}

/**
 * Generate metadata for Authority Properties (DDA, YEIDA, HUDA, UPSIDA, etc.)
 */
export function generateAuthorityPropertyMetadata(
  prop: Partial<AuthorityProperty>,
  baseUrl: string = OFFICIAL_SITE_URL
): GeneratedMetadata {
  const propId = String(prop.id || '');
  const refNo = prop.property_code || prop.reference_no || `AUTH-${propId}`;
  const lotNo = prop.lot_no || 'Lot 1';
  const authorityName = prop.authority?.name || 'Development Authority';
  const rawTitle = sanitizeText(prop.title) || `${authorityName} Property`;
  const locationText = [prop.city_name, prop.state_name].filter(Boolean).join(', ') || 'India';
  const registeredAddress =
    sanitizeText(prop.address) ||
    [prop.scheme_name, prop.city_name, prop.state_name].filter(Boolean).join(', ') ||
    locationText;

  const reservePrice = Number(prop.reserve_price || 0);
  const priceFormatted = reservePrice > 0 ? formatINR(reservePrice) : 'Reserve Price on Request';

  let rawImg = prop.primary_image || (prop.images && prop.images[0] ? prop.images[0].image_url : null);
  const imageUrl = ensureAbsoluteImageUrl(
    rawImg,
    baseUrl,
    getPropertyFallbackImage(prop.property_type || 'Institutional')
  );
  const propSlug = buildEntitySlug(prop.title, prop.id);
  const propertyUrl = `${baseUrl.replace(/\/+$/, '')}/authority-properties/${propSlug || propId}`;

  const ogTitle = formatTitleWithAddress(rawTitle, registeredAddress);
  const pageTitle = `${ogTitle} (Listing ID: ${propId}, Lot: ${lotNo}) | ${authorityName} | Auctions & More`;
  const description = registeredAddress
    ? `${authorityName} Auction: ${registeredAddress} | Reserve Price: ${priceFormatted} | ${propertyUrl}`
    : `${authorityName} Property Listing | Reserve Price: ${priceFormatted} | ${propertyUrl}`;

  const keywords = buildKeywords([
    rawTitle,
    authorityName,
    prop.authority?.short_name,
    prop.scheme_name,
    prop.property_type,
    prop.city_name ? `${authorityName} ${prop.city_name} auction` : undefined,
    prop.state_name,
    refNo,
    'government authority property',
    'development authority auction',
    'Auctions & More',
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: ogTitle,
    description: description,
    keywords,
    url: propertyUrl,
    image: imageUrl,
    identifier: `${propId}`,
    offers: {
      '@type': 'Offer',
      price: reservePrice > 0 ? reservePrice : undefined,
      priceCurrency: 'INR',
    },
  };

  return {
    title: pageTitle,
    ogTitle,
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl,
    url: propertyUrl,
    type: 'article',
    siteName: 'Auctions & More',
    propertyId: propId,
    referenceNo: refNo,
    lotNo,
    priceFormatted,
    locationText: registeredAddress || locationText,
    jsonLd,
  };
}

/**
 * Generate metadata for Industrial Plant, Machinery, and Scrap Assets
 */
export function generateAuctionAssetMetadata(
  asset: Partial<AuctionAsset>,
  baseUrl: string = OFFICIAL_SITE_URL
): GeneratedMetadata {
  const assetId = String(asset.id || '');
  const refNo = asset.reference_no || `ASSET-${assetId}`;
  const lotNo = asset.lot_no || (asset.quantity ? `${asset.quantity} ${asset.unit || ''}`.trim() : 'Lot 1');
  const category = asset.category || 'Industrial Asset';
  const rawTitle = sanitizeText(asset.title) || `${category} Auction`;
  const locationText = [asset.city, asset.state].filter(Boolean).join(', ') || 'India';
  const registeredAddress =
    sanitizeText(asset.complete_address) ||
    sanitizeText(asset.detail_address) ||
    sanitizeText(asset.plant_address) ||
    locationText;

  const reservePrice = Number(asset.reserve_price || 0);
  const priceFormatted = reservePrice > 0 ? formatINR(reservePrice) : 'Price on Request';

  const imageUrl = ensureAbsoluteImageUrl(
    asset.asset_image,
    baseUrl,
    getPropertyFallbackImage(asset.category || 'Industrial')
  );
  const assetSlug = buildEntitySlug(asset.title, asset.id);
  const assetUrl = `${baseUrl.replace(/\/+$/, '')}/auction-asset/${assetSlug || assetId}`;

  const ogTitle = formatTitleWithAddress(rawTitle, registeredAddress);
  const pageTitle = `${ogTitle} (Listing ID: ${assetId}) | ${category} Auction | Auctions & More`;
  const description = registeredAddress
    ? `${category} Auction: ${registeredAddress} | Reserve Price: ${priceFormatted} | ${assetUrl}`
    : `${category} Auction Asset (${priceFormatted}) | ${assetUrl}`;

  const keywords = buildKeywords([
    rawTitle,
    `${category} auction`,
    asset.sub_type,
    asset.bank_name,
    asset.seller_name,
    asset.city ? `${category} auction in ${asset.city}` : undefined,
    asset.state,
    refNo,
    'industrial scrap auction',
    'plant and machinery liquidation',
    'Auctions & More',
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: ogTitle,
    description,
    keywords,
    url: assetUrl,
    image: imageUrl,
    identifier: `${assetId}`,
    category,
    offers: {
      '@type': 'Offer',
      price: reservePrice > 0 ? reservePrice : undefined,
      priceCurrency: 'INR',
    },
  };

  return {
    title: pageTitle,
    ogTitle,
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl,
    url: assetUrl,
    type: 'product',
    siteName: 'Auctions & More',
    propertyId: assetId,
    referenceNo: refNo,
    lotNo,
    priceFormatted,
    locationText: registeredAddress || locationText,
    jsonLd,
  };
}

/**
 * Generate metadata for Blog articles
 */
export function generateBlogMetadata(
  blog: Partial<BlogPost>,
  baseUrl: string = OFFICIAL_SITE_URL
): GeneratedMetadata {
  const blogId = String(blog.slug || blog.id || '');
  const rawTitle = sanitizeText(blog.title) || 'Bank Auction Insights & Guide';
  const pageTitle = blog.seo_title || `${rawTitle} | Auctions & More Advisory`;
  const ogTitle = rawTitle;
  const description = sanitizeText(blog.seo_description || blog.excerpt || blog.content?.slice(0, 160)) ||
    'Read expert advisory insights, SARFAESI procedures, and bank auction intelligence on Auctions & More.';
  const keywords =
    sanitizeText(blog.seo_keywords) ||
    buildKeywords([
      rawTitle,
      blog.category,
      blog.author_name,
      'SARFAESI auction guide',
      'bank auction advisory India',
      'IBC NCLT bidding',
      'Auctions & More',
    ]);

  const imageUrl = ensureAbsoluteImageUrl(blog.cover_image || (typeof blog.image === 'string' ? blog.image : null), baseUrl);
  const blogUrl = `${baseUrl.replace(/\/+$/, '')}/blog/${blogId}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: rawTitle,
    description,
    keywords,
    image: imageUrl,
    url: blogUrl,
    datePublished: blog.published_at,
    author: {
      '@type': 'Organization',
      name: blog.author_name || 'Auctions & More Advisory Counsel',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Auctions & More',
    },
  };

  return {
    title: pageTitle,
    ogTitle,
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl,
    url: blogUrl,
    type: 'article',
    siteName: 'Auctions & More',
    jsonLd,
  };
}

/**
 * Generate dynamic metadata for Authority-Wise Directory pages (/authority-properties/authority/:id)
 */
export function generateAuthorityWiseMetadata(
  authority: Partial<AuthorityInfo> | null,
  baseUrl: string = OFFICIAL_SITE_URL,
  authorityId?: number | string | null
): GeneratedMetadata {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const idPart = authority?.id || authorityId;
  const pageUrl = idPart
    ? `${cleanBase}/authority-properties/authority/${idPart}`
    : `${cleanBase}/authority-properties/authority`;

  const authName = sanitizeText(authority?.name) || 'Government Development Authorities';
  const shortName = sanitizeText(authority?.short_name);
  const locText = [authority?.city, authority?.state].filter(Boolean).join(', ');
  const displayTitle = shortName
    ? `${authName} (${shortName}) Auction Properties | Auctions & More`
    : `${authName} Auction Properties | Auctions & More`;
  const description =
    sanitizeText(authority?.description) ||
    `Browse verified government allotment and auction properties by ${authName}${locText ? ` in ${locText}` : ''} on Auctions & More.`;
  const keywords = buildKeywords([
    authName,
    shortName,
    locText ? `${authName} ${locText}` : undefined,
    authority?.city,
    authority?.state,
    'authority auction properties',
    'development authority plots',
    'government e-auction India',
    'Auctions & More',
  ]);

  return {
    title: displayTitle,
    ogTitle: displayTitle,
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl: ensureAbsoluteImageUrl(authority?.logo || DEFAULT_PROPERTY_FALLBACK_IMAGE, baseUrl),
    url: pageUrl,
    type: 'website',
    siteName: 'Auctions & More',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: displayTitle,
      description,
      keywords,
      url: pageUrl,
    },
  };
}

/**
 * Generate default website metadata
 */
export function generateDefaultMetadata(baseUrl: string = OFFICIAL_SITE_URL): GeneratedMetadata {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const description =
    "India's premier distressed asset and bank auction platform at auctionsandmore.in. Explore SARFAESI, IBC and DRT properties with live bidding updates, deadline alerts, and tailored investor matching.";
  const keywords =
    'bank auction properties India, SARFAESI auction properties, IBC NCLT liquidation assets, DRT e-auction, distressed real estate India, residential bank auction, commercial auction properties, industrial land auction, Auctions and More';

  return {
    title: "Auctions & More — India's Premier Distressed Asset Platform",
    ogTitle: "Auctions & More — India's Premier Distressed Asset Platform",
    description,
    keywords,
    includeSocialDescription: true,
    imageUrl: ensureAbsoluteImageUrl(DEFAULT_PROPERTY_FALLBACK_IMAGE, baseUrl),
    url: `${cleanBase}/`,
    type: 'website',
    siteName: 'Auctions & More',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Auctions & More',
      alternateName: 'Auctions & More Pvt Ltd',
      description,
      keywords,
      url: cleanBase,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${cleanBase}/properties?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  };
}

/**
 * Generate dedicated single-page Open Graph, Twitter, Keywords & Schema.org metadata for any website route
 */
export function generatePageMetadata(
  pathnameOrUrl: string = '/',
  baseUrl: string = OFFICIAL_SITE_URL
): GeneratedMetadata {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  let normalizedPath = '/';
  let queryString = '';
  const rawInput = (pathnameOrUrl || '/').trim();
  if (/^https?:\/\//i.test(rawInput)) {
    try {
      const parsedUrl = new URL(rawInput);
      normalizedPath = parsedUrl.pathname || '/';
      queryString = parsedUrl.search || '';
    } catch {
      normalizedPath = '/';
    }
  } else {
    const [pathOnly, rawSearch = ''] = rawInput.split('?');
    const noHash = pathOnly.split('#')[0].trim();
    normalizedPath = noHash.startsWith('/') ? noHash : `/${noHash}`;
    queryString = rawSearch ? `?${rawSearch.split('#')[0]}` : '';
  }
  if (normalizedPath.length > 1) {
    normalizedPath = normalizedPath.replace(/\/+$/, '');
  }

  const route = parsePathname(normalizedPath);
  const canonicalPath =
    route.page === 'home'
      ? '/'
      : route.page === 'not-found'
      ? '/404'
      : normalizedPath || '/';
  const pageUrl = canonicalPath === '/' ? `${cleanBase}/` : `${cleanBase}${canonicalPath}`;

  const PAGE_META_MAP: Record<
    string,
    { title: string; description: string; keywords: string; imageUrl?: string }
  > = {
    home: {
      title: "Auctions & More — India's Premier Distressed Asset Platform",
      description:
        "India's premier distressed asset and bank auction platform at auctionsandmore.in. Explore SARFAESI, IBC and DRT properties across India.",
      keywords:
        'bank auction properties India, SARFAESI auction properties, IBC NCLT liquidation assets, DRT e-auction, distressed real estate India, Auctions and More',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    about: {
      title: 'About Auctions & More — Mandate Advisory & Distressed Asset Specialists',
      description:
        'Learn about Auctions & More Pvt Ltd, our institutional mandate expertise, legal due diligence, and distressed asset advisory across India.',
      keywords:
        'About Auctions and More, Eagle Capital Services, distressed asset advisory India, SARFAESI due diligence team, bank mandate specialists, NCLT investment consultants',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    property: {
      title: 'Verified Bank Auction Properties Across India | Auctions & More',
      description:
        'Browse verified SARFAESI, IBC, and DRT bank auction properties across residential, commercial, and industrial categories.',
      keywords:
        'bank auction properties list, verified SARFAESI properties, residential bank auction flats, commercial auction shops, industrial bank auction land, DRT e-auction properties',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    'authority-properties': {
      title: 'Government & Development Authority Properties | Auctions & More',
      description:
        'Explore DDA, YEIDA, HUDA, UPSIDA and statutory development authority auction properties.',
      keywords:
        'government authority properties, DDA auction plots, YEIDA e-auction, HUDA HSVP plots, UPSIDA industrial plots, development authority auction India',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    'authority-wise-properties': {
      title: 'Authority-Wise Property Directory | Auctions & More',
      description:
        'Filter and browse verified government authority properties organized by statutory development authority.',
      keywords:
        'authority wise properties, statutory development authorities India, DDA YEIDA UPSIDA HSVP directory, government allotment auction',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    'scrap-auctions': {
      title: 'Industrial Scrap Auctions & Material Lots | Auctions & More',
      description:
        'Verified ferrous, non-ferrous, e-waste, and industrial scrap auction lots across India.',
      keywords:
        'industrial scrap auction India, ferrous non-ferrous scrap tender, e-waste auction lots, metal scrap disposal auction, bank scrap sale',
      imageUrl: getPropertyFallbackImage('Industrial'),
    },
    'plant-machinery-auctions': {
      title: 'Plant & Machinery Auctions | Auctions & More',
      description:
        'Verified industrial plant, manufacturing machinery, and equipment liquidation auctions.',
      keywords:
        'plant and machinery auction India, industrial equipment liquidation, IBC machinery auction, bank factory machinery sale, CNC boiler generator auction',
      imageUrl: getPropertyFallbackImage('Industrial'),
    },
    'auction-management': {
      title: 'Industrial Auction Asset Management Desk | Auctions & More',
      description:
        'Manage institutional scrap and plant & machinery auction assets on Auctions & More.',
      keywords:
        'auction asset management desk, industrial auction catalog, scrap and machinery asset directory, institutional auction management',
      imageUrl: getPropertyFallbackImage('Industrial'),
    },
    blogs: {
      title: 'Bank Auction Insights, SARFAESI Guides & Advisory | Auctions & More',
      description:
        'Read legal guides, SARFAESI Act insights, bidding strategies, and auction market updates.',
      keywords:
        'SARFAESI Act guide, bank auction legal insights, EMD deposit rules, NCLT IBC liquidation articles, distressed property investment blog',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    faq: {
      title: 'Frequently Asked Questions — Bank Auction Guide | Auctions & More',
      description:
        'Answers to common questions about EMD deposits, e-auction bidding, possession, and title clearance.',
      keywords:
        'bank auction FAQ, SARFAESI bidding process, EMD refund rules, physical vs symbolic possession, DRT auction questions',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    contact: {
      title: 'Contact Auctions & More — Investor Advisory & Helpdesk',
      description:
        'Reach out to our auction advisory desk for site inspections, EMD support, and mandate inquiries.',
      keywords:
        'contact Auctions and More, bank auction helpdesk New Delhi, site inspection request, EMD bidding assistance, distressed asset consultation',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    privacy: {
      title: 'Privacy Policy | Auctions & More',
      description: 'Privacy Policy and data protection practices at Auctions & More.',
      keywords: 'Auctions and More privacy policy, investor data security, confidentiality terms',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    terms: {
      title: 'Terms & Conditions | Auctions & More',
      description: 'Terms and Conditions governing platform access and auction advisory services.',
      keywords: 'Auctions and More terms and conditions, SARFAESI auction disclaimer, e-auction advisory terms',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
    'not-found': {
      title: 'Page Not Found | Auctions & More',
      description: 'The requested page could not be found on Auctions & More.',
      keywords: 'Auctions and More, bank auction properties India',
      imageUrl: DEFAULT_PROPERTY_FALLBACK_IMAGE,
    },
  };

  if (route.page === 'home' && !normalizedPath.startsWith('/home') && normalizedPath === '/' && !queryString) {
    return generateDefaultMetadata(baseUrl);
  }

  if (route.page === 'authority-wise-properties') {
    return generateAuthorityWiseMetadata(null, baseUrl, route.authorityId);
  }

  const baseConfig =
    PAGE_META_MAP[route.page] ||
    (route.page === 'property-detail' ? PAGE_META_MAP['not-found'] : PAGE_META_MAP.home);

  let dynamicTitle = baseConfig.title;
  let dynamicDescription = baseConfig.description;
  let dynamicKeywords = baseConfig.keywords;

  // Dynamic filter enrichment for /properties?... URLs
  if (route.page === 'property' && queryString) {
    const params = new URLSearchParams(queryString);
    const propTypeFilter = sanitizeText(params.get('property_type') || params.get('category'));
    const cityFilter = sanitizeText(params.get('city'));
    const stateFilter = sanitizeText(params.get('state'));
    const searchFilter = sanitizeText(params.get('search') || params.get('q'));
    const categoryFilter = sanitizeText(params.get('auction_category'));

    const focusParts = [
      searchFilter ? `"${searchFilter}"` : undefined,
      propTypeFilter,
      categoryFilter,
      cityFilter,
      stateFilter,
    ].filter(Boolean) as string[];

    if (focusParts.length > 0) {
      const focusLabel = focusParts.join(' • ');
      dynamicTitle = `${focusLabel} — Bank Auction Properties | Auctions & More`;
      dynamicDescription = `Explore verified ${focusParts.join(', ')} bank auction properties across SARFAESI, IBC, and DRT mandates on Auctions & More.`;
      dynamicKeywords = buildKeywords([
        ...focusParts,
        propTypeFilter && cityFilter ? `${propTypeFilter} bank auction in ${cityFilter}` : undefined,
        baseConfig.keywords,
      ]);
    }
  }

  return {
    title: dynamicTitle,
    ogTitle: dynamicTitle,
    description: dynamicDescription,
    keywords: dynamicKeywords,
    includeSocialDescription: true,
    imageUrl: ensureAbsoluteImageUrl(baseConfig.imageUrl || DEFAULT_PROPERTY_FALLBACK_IMAGE, baseUrl),
    url: pageUrl,
    type: 'website',
    siteName: 'Auctions & More',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: dynamicTitle,
      description: dynamicDescription,
      keywords: dynamicKeywords,
      url: pageUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Auctions & More',
        url: cleanBase,
      },
    },
  };
}

/**
 * Update document head tags client-side (for SPA page transitions)
 */
export function updateClientPageMetadata(meta: GeneratedMetadata): void {
  if (typeof document === 'undefined') return;

  // 1. Page Title
  document.title = meta.title;

  // 2. Ensure Favicon persists across routes if supplied
  if (meta.faviconUrl) {
    applyFavicon(meta.faviconUrl);
  }

  // Helper to set or create a meta tag
  const setMeta = (attributeName: string, attributeValue: string, content: string) => {
    let el = document.querySelector(`meta[${attributeName}="${attributeValue}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attributeName, attributeValue);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  // 3. SEO Description & Keywords (present on every page, static and dynamic)
  if (meta.description) {
    setMeta('name', 'description', meta.description);
    setMeta('property', 'og:description', meta.description);
    setMeta('name', 'twitter:description', meta.description);
  }

  if (meta.keywords) {
    setMeta('name', 'keywords', meta.keywords);
  }

  // 4. Open Graph Tags
  setMeta('property', 'og:title', meta.ogTitle);
  setMeta('property', 'og:image', meta.imageUrl);
  setMeta('property', 'og:image:secure_url', meta.imageUrl);
  setMeta('property', 'og:image:type', meta.imageType || inferImageMimeType(meta.imageUrl));
  setMeta('property', 'og:image:width', '1200');
  setMeta('property', 'og:image:height', '630');
  setMeta('property', 'og:image:alt', meta.ogTitle);
  setMeta('property', 'og:url', meta.url);
  setMeta('property', 'og:type', meta.type);
  setMeta('property', 'og:site_name', meta.siteName);

  // 5. Twitter Card Tags
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', meta.ogTitle);
  setMeta('name', 'twitter:image', meta.imageUrl);
  setMeta('name', 'twitter:url', meta.url);

  // 6. Canonical Link
  let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', meta.url);

  // 7. Schema.org JSON-LD
  let scriptEl = document.querySelector('script[data-dynamic-seo="true"]') as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.setAttribute('type', 'application/ld+json');
    scriptEl.setAttribute('data-dynamic-seo', 'true');
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(meta.jsonLd);
}

/**
 * Format complete HTML meta tags block for server-side HTML injection
 */
export function renderHtmlHeadTags(meta: GeneratedMetadata): string {
  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const favicon = escapeHtml(meta.faviconUrl || DEFAULT_SITE_FAVICON);

  return `
    <link rel="icon" type="image/png" href="${favicon}" />
    <link rel="shortcut icon" type="image/png" href="${favicon}" />
    <link rel="apple-touch-icon" href="${favicon}" />
    <title>${escapeHtml(meta.title)}</title>
    ${meta.description ? `<meta name="description" content="${escapeHtml(meta.description)}" />` : ''}
    ${meta.keywords ? `<meta name="keywords" content="${escapeHtml(meta.keywords)}" />` : ''}
    <link rel="canonical" href="${escapeHtml(meta.url)}" />

    <!-- Open Graph / LinkedIn / Facebook / WhatsApp -->
    <meta property="og:type" content="${escapeHtml(meta.type)}" />
    <meta property="og:site_name" content="${escapeHtml(meta.siteName)}" />
    <meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />
    ${meta.description ? `<meta property="og:description" content="${escapeHtml(meta.description)}" />` : ''}
    <meta property="og:url" content="${escapeHtml(meta.url)}" />
    <meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(meta.imageUrl)}" />
    <meta property="og:image:type" content="${escapeHtml(meta.imageType || inferImageMimeType(meta.imageUrl))}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(meta.ogTitle)}" />

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.ogTitle)}" />
    ${meta.description ? `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />` : ''}
    <meta name="twitter:image" content="${escapeHtml(meta.imageUrl)}" />
    <meta name="twitter:url" content="${escapeHtml(meta.url)}" />

    <!-- Dynamic Schema.org JSON-LD -->
    <script type="application/ld+json" data-dynamic-seo="true">
${JSON.stringify(meta.jsonLd, null, 2)}
    </script>
  `;
}
