/**
 * Utility to rank similar/comparable listings strictly by priority:
 * 1. Budget (reserve / effective bank sale price proximity band)
 * 2. Location (locality / micro-location / address token match)
 * 3. City (normalized city match)
 */

export interface SimilarComparableMeta {
  id: string | number;
  price?: number | null;
  locality?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  category?: string | null;
}

const LOCATION_STOPWORDS = new Set([
  'plot',
  'flat',
  'house',
  'shop',
  'office',
  'unit',
  'floor',
  'ground',
  'first',
  'second',
  'third',
  'road',
  'marg',
  'street',
  'lane',
  'gali',
  'sector',
  'phase',
  'block',
  'pocket',
  'part',
  'ext',
  'extension',
  'near',
  'opp',
  'opposite',
  'behind',
  'beside',
  'front',
  'main',
  'india',
  'dist',
  'distt',
  'district',
  'tehsil',
  'taluka',
  'village',
  'gram',
  'ward',
  'area',
  'colony',
  'enclave',
  'nagar',
  'vihar',
  'puram',
  'park',
  'complex',
  'market',
  'tower',
  'building',
  'society',
  'apartments',
  'apartment',
  'residency',
  'industrial',
  'estate',
  'no',
  'nos',
  'survey',
  'khasra',
  'khata',
  'situated',
  'property',
  'bearing',
]);

function normalizeText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLocationTokens(
  locality?: string | null,
  address?: string | null,
  city?: string | null,
  state?: string | null
): Set<string> {
  const excluded = new Set<string>();
  for (const part of [city, state]) {
    const norm = normalizeText(part);
    if (norm) {
      for (const tok of norm.split(' ')) {
        if (tok) excluded.add(tok);
      }
    }
  }

  const combined = `${locality || ''} ${address || ''}`;
  const normCombined = normalizeText(combined);
  const tokens = new Set<string>();

  if (!normCombined) return tokens;

  for (const tok of normCombined.split(' ')) {
    if (
      tok.length >= 3 &&
      !/^\d+$/.test(tok) &&
      !LOCATION_STOPWORDS.has(tok) &&
      !excluded.has(tok)
    ) {
      tokens.add(tok);
    }
  }

  return tokens;
}

function getBudgetScore(
  currentPrice?: number | null,
  candidatePrice?: number | null
): { tier: number; ratioDiff: number } {
  const cur = typeof currentPrice === 'number' && !isNaN(currentPrice) && currentPrice > 0 ? currentPrice : 0;
  const cand = typeof candidatePrice === 'number' && !isNaN(candidatePrice) && candidatePrice > 0 ? candidatePrice : 0;

  if (cur <= 0 || cand <= 0) {
    return { tier: -1, ratioDiff: Number.POSITIVE_INFINITY };
  }

  const ratioDiff = Math.abs(cand - cur) / cur;

  if (ratioDiff <= 0.2) return { tier: 4, ratioDiff };
  if (ratioDiff <= 0.4) return { tier: 3, ratioDiff };
  if (ratioDiff <= 0.7) return { tier: 2, ratioDiff };
  if (ratioDiff <= 1.25) return { tier: 1, ratioDiff };
  return { tier: 0, ratioDiff };
}

function getLocationScore(
  current: SimilarComparableMeta,
  candidate: SimilarComparableMeta
): number {
  const curLoc = normalizeText(current.locality);
  const candLoc = normalizeText(candidate.locality);

  if (
    curLoc.length >= 3 &&
    candLoc.length >= 3 &&
    (curLoc === candLoc || curLoc.includes(candLoc) || candLoc.includes(curLoc))
  ) {
    return 2;
  }

  const curTokens = extractLocationTokens(
    current.locality,
    current.address,
    current.city,
    current.state
  );
  if (curTokens.size === 0) return 0;

  const candTokens = extractLocationTokens(
    candidate.locality,
    candidate.address,
    candidate.city,
    candidate.state
  );
  if (candTokens.size === 0) return 0;

  let overlapCount = 0;
  for (const tok of curTokens) {
    if (candTokens.has(tok)) {
      overlapCount += 1;
    }
  }

  if (overlapCount >= 2) return 2;
  if (overlapCount === 1) return 1;
  return 0;
}

function getCityScore(cityA?: string | null, cityB?: string | null): number {
  const a = normalizeText(cityA);
  const b = normalizeText(cityB);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) return 1;
  return 0;
}

function getStateScore(stateA?: string | null, stateB?: string | null): number {
  const a = normalizeText(stateA);
  const b = normalizeText(stateB);
  if (!a || !b) return 0;
  return a === b ? 1 : 0;
}

/**
 * Ranks candidate listings strictly by:
 * 1) Budget proximity tier
 * 2) Location / locality match
 * 3) City match
 * 4) Finer budget ratio difference & state fallback
 */
export function rankSimilarByBudgetLocationCity<T>(
  current: T,
  candidates: T[],
  extractMeta: (item: T) => SimilarComparableMeta,
  limit: number = 3
): T[] {
  const curMeta = extractMeta(current);
  const curId = String(curMeta.id);

  const seenIds = new Set<string>([curId]);
  const scored: Array<{
    item: T;
    budgetTier: number;
    locationScore: number;
    cityScore: number;
    ratioDiff: number;
    stateScore: number;
    sameCategory: number;
  }> = [];

  for (const cand of candidates) {
    const candMeta = extractMeta(cand);
    const candId = String(candMeta.id);
    if (seenIds.has(candId)) continue;
    seenIds.add(candId);

    const { tier, ratioDiff } = getBudgetScore(curMeta.price, candMeta.price);
    const locationScore = getLocationScore(curMeta, candMeta);
    const cityScore = getCityScore(curMeta.city, candMeta.city);
    const stateScore = getStateScore(curMeta.state, candMeta.state);
    const sameCategory =
      curMeta.category &&
      candMeta.category &&
      normalizeText(curMeta.category) === normalizeText(candMeta.category)
        ? 1
        : 0;

    scored.push({
      item: cand,
      budgetTier: tier,
      locationScore,
      cityScore,
      ratioDiff,
      stateScore,
      sameCategory,
    });
  }

  scored.sort((a, b) => {
    // 1. Priority 1: Budget tier
    if (b.budgetTier !== a.budgetTier) return b.budgetTier - a.budgetTier;
    // 2. Priority 2: Location match
    if (b.locationScore !== a.locationScore) return b.locationScore - a.locationScore;
    // 3. Priority 3: City match
    if (b.cityScore !== a.cityScore) return b.cityScore - a.cityScore;
    // 4. Closer actual price within the same tier/location/city
    if (a.ratioDiff !== b.ratioDiff) {
      if (!Number.isFinite(a.ratioDiff)) return 1;
      if (!Number.isFinite(b.ratioDiff)) return -1;
      return a.ratioDiff - b.ratioDiff;
    }
    // 5. Same state fallback
    if (b.stateScore !== a.stateScore) return b.stateScore - a.stateScore;
    // 6. Same category tie-breaker
    return b.sameCategory - a.sameCategory;
  });

  return scored.slice(0, limit).map((entry) => entry.item);
}
