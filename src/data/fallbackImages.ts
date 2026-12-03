/**
 * Curated Property-Related Placeholder Images
 * Local high-resolution real estate property exterior photographs used ONLY when a
 * property, authority property, or auction asset has no uploaded photographs.
 */

export const DEFAULT_PROPERTY_FALLBACK_IMAGE = '/placeholders/residential.jpg';

export const PROPERTY_TYPE_FALLBACK_IMAGES: Record<string, string> = {
  Residential: '/placeholders/residential.jpg',
  Commercial: '/placeholders/commercial.jpg',
  Industrial: '/placeholders/industrial.jpg',
  Land: '/placeholders/land.jpg',
  Hospitality: '/placeholders/commercial.jpg',
  'Mixed-Use': '/placeholders/residential.jpg',
  Agricultural: '/placeholders/land.jpg',
  Institutional: '/placeholders/commercial.jpg',
  'Special Purpose': '/placeholders/commercial.jpg',
};

/**
 * Returns a contextual property-related placeholder image based on property type or category.
 */
export const getPropertyFallbackImage = (propertyType?: string | null): string => {
  if (!propertyType || !propertyType.trim()) {
    return DEFAULT_PROPERTY_FALLBACK_IMAGE;
  }

  const trimmed = propertyType.trim();
  if (PROPERTY_TYPE_FALLBACK_IMAGES[trimmed]) {
    return PROPERTY_TYPE_FALLBACK_IMAGES[trimmed];
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('industrial') ||
    lower.includes('factory') ||
    lower.includes('warehouse') ||
    lower.includes('scrap') ||
    lower.includes('machinery') ||
    lower.includes('plant')
  ) {
    return PROPERTY_TYPE_FALLBACK_IMAGES.Industrial;
  }
  if (
    lower.includes('commercial') ||
    lower.includes('office') ||
    lower.includes('shop') ||
    lower.includes('retail') ||
    lower.includes('showroom') ||
    lower.includes('hospitality') ||
    lower.includes('hotel') ||
    lower.includes('resort') ||
    lower.includes('inst') ||
    lower.includes('authority') ||
    lower.includes('school') ||
    lower.includes('hospital') ||
    lower.includes('special')
  ) {
    return PROPERTY_TYPE_FALLBACK_IMAGES.Commercial;
  }
  if (
    lower.includes('land') ||
    lower.includes('plot') ||
    lower.includes('agri') ||
    lower.includes('farm')
  ) {
    return PROPERTY_TYPE_FALLBACK_IMAGES.Land;
  }
  if (
    lower.includes('residential') ||
    lower.includes('house') ||
    lower.includes('flat') ||
    lower.includes('villa') ||
    lower.includes('mixed')
  ) {
    return PROPERTY_TYPE_FALLBACK_IMAGES.Residential;
  }

  return DEFAULT_PROPERTY_FALLBACK_IMAGE;
};
