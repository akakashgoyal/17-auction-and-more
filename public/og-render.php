<?php
/**
 * Dynamic Open Graph, Twitter Card & Schema.org SSR Metadata Renderer
 * Serves accurate property / page meta tags to LinkedInBot, WhatsApp, Facebook,
 * TelegramBot, Twitterbot, Slackbot, Googlebot, etc. on Hostinger / Apache / LiteSpeed.
 *
 * Normal browser visitors continue receiving the Vite SPA directly via index.html.
 */

declare(strict_types=1);

@ini_set('display_errors', '0');

define('AM_BACKEND_URL', 'https://admin.auctionsandmore.in');
define('AM_API_BASE', AM_BACKEND_URL . '/api/v1');
define('AM_SITE_NAME', 'Auctions & More');
define('AM_OFFICIAL_URL', 'https://auctionsandmore.in');
define('AM_CACHE_TTL', 300); // 5 minutes
define('AM_DEFAULT_IMAGE', AM_OFFICIAL_URL . '/placeholders/residential.jpg');
define('AM_INDUSTRIAL_IMAGE', AM_OFFICIAL_URL . '/placeholders/industrial.jpg');
define('AM_DEFAULT_FAVICON', AM_BACKEND_URL . '/storage/website/01M36TM28PPRMSB8PHC081NX7G.png');

function am_to_slug(string $text): string {
    $lower = strtolower($text);
    $slug = preg_replace('/[^a-z0-9]+/', '-', $lower);
    return trim((string)$slug, '-');
}

function am_sanitize_text(?string $text): string {
    if ($text === null || $text === '') {
        return '';
    }
    $stripped = strip_tags($text);
    $collapsed = preg_replace('/\s+/', ' ', $stripped);
    return trim((string)$collapsed);
}

function am_escape_html(string $str): string {
    return htmlspecialchars($str, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function am_infer_mime_type(?string $url): string {
    if (!$url) {
        return 'image/jpeg';
    }
    $pathOnly = strtolower((string)parse_url($url, PHP_URL_PATH));
    if (substr($pathOnly, -4) === '.png') {
        return 'image/png';
    }
    if (substr($pathOnly, -5) === '.webp') {
        return 'image/webp';
    }
    if (substr($pathOnly, -4) === '.gif') {
        return 'image/gif';
    }
    if (substr($pathOnly, -4) === '.ico') {
        return 'image/x-icon';
    }
    if (substr($pathOnly, -4) === '.svg') {
        return 'image/svg+xml';
    }
    return 'image/jpeg';
}

function am_build_keywords(array $parts): string {
    $seen = [];
    $cleaned = [];
    foreach ($parts as $part) {
        if (!is_string($part) || $part === '') {
            continue;
        }
        foreach (explode(',', $part) as $chunk) {
            $val = trim((string)preg_replace('/\s+/', ' ', $chunk));
            if ($val === '' || strlen($val) < 2) {
                continue;
            }
            $key = strtolower($val);
            if (!isset($seen[$key])) {
                $seen[$key] = true;
                $cleaned[] = $val;
            }
        }
    }
    return implode(', ', array_slice($cleaned, 0, 18));
}

function am_get_fallback_image(?string $propertyType): string {
    $map = [
        'Residential'     => AM_OFFICIAL_URL . '/placeholders/residential.jpg',
        'Commercial'      => AM_OFFICIAL_URL . '/placeholders/commercial.jpg',
        'Industrial'      => AM_OFFICIAL_URL . '/placeholders/industrial.jpg',
        'Land'            => AM_OFFICIAL_URL . '/placeholders/land.jpg',
        'Hospitality'     => AM_OFFICIAL_URL . '/placeholders/commercial.jpg',
        'Mixed-Use'       => AM_OFFICIAL_URL . '/placeholders/residential.jpg',
        'Agricultural'    => AM_OFFICIAL_URL . '/placeholders/land.jpg',
        'Institutional'   => AM_OFFICIAL_URL . '/placeholders/commercial.jpg',
        'Special Purpose' => AM_OFFICIAL_URL . '/placeholders/commercial.jpg',
    ];
    if ($propertyType && isset($map[$propertyType])) {
        return $map[$propertyType];
    }
    if ($propertyType) {
        $lower = strtolower($propertyType);
        foreach ($map as $key => $url) {
            if (strpos($lower, strtolower($key)) !== false) {
                return $url;
            }
        }
    }
    return AM_DEFAULT_IMAGE;
}

function am_resolve_media_url($rawImg, string $fallback = AM_DEFAULT_IMAGE): string {
    if (empty($rawImg)) {
        return $fallback;
    }

    $candidate = '';
    if (is_string($rawImg)) {
        $candidate = trim($rawImg);
    } elseif (is_array($rawImg)) {
        foreach (['image_url', 'url', 'image_path', 'path', 'file_path'] as $key) {
            if (!empty($rawImg[$key]) && is_string($rawImg[$key])) {
                $candidate = trim($rawImg[$key]);
                break;
            }
        }
    }

    if ($candidate === '' || stripos($candidate, 'data:') === 0) {
        return $fallback;
    }

    if (preg_match('#^https?://#i', $candidate)) {
        if (stripos($candidate, 'http://admin.auctionsandmore.in') === 0) {
            return 'https://' . substr($candidate, 7);
        }
        return $candidate;
    }

    $clean = ltrim($candidate, '/');
    if (strpos($clean, 'storage/') === 0) {
        return AM_BACKEND_URL . '/' . $clean;
    }
    return AM_BACKEND_URL . '/storage/' . $clean;
}

function am_format_inr($amount): string {
    $num = (float)$amount;
    if ($num <= 0) {
        return 'Reserve Price on Request';
    }
    if ($num >= 10000000) {
        return 'Rs. ' . number_format($num / 10000000, 2) . ' Cr';
    }
    if ($num >= 100000) {
        return 'Rs. ' . number_format($num / 100000, 2) . ' Lakh';
    }
    return 'Rs. ' . number_format($num, 0);
}

function am_cache_dir(): ?string {
    $dir = rtrim(sys_get_temp_dir(), '/\\') . '/am_og_cache';
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    return is_dir($dir) && is_writable($dir) ? $dir : null;
}

function am_cache_get(string $key): ?array {
    $dir = am_cache_dir();
    if (!$dir) {
        return null;
    }
    $file = $dir . '/' . md5($key) . '.json';
    if (!is_file($file)) {
        return null;
    }
    if ((time() - (int)@filemtime($file)) > AM_CACHE_TTL) {
        @unlink($file);
        return null;
    }
    $raw = @file_get_contents($file);
    if ($raw === false) {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function am_cache_set(string $key, array $data): void {
    $dir = am_cache_dir();
    if (!$dir) {
        return;
    }
    $file = $dir . '/' . md5($key) . '.json';
    @file_put_contents($file, json_encode($data), LOCK_EX);
}

function am_http_get_json(string $url, bool $useCache = true): ?array {
    if ($useCache) {
        $cached = am_cache_get($url);
        if ($cached !== null) {
            return $cached;
        }
    }

    $body = false;
    $statusCode = 0;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS      => 3,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_TIMEOUT        => 6,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_HTTPHEADER     => [
                    'Accept: application/json',
                    'User-Agent: AuctionsAndMore-OGRender/1.0',
                ],
            ]);
            if (defined('CURL_IPRESOLVE_V4')) {
                curl_setopt($ch, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4);
            }
            $body = curl_exec($ch);
            $statusCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
        }
    } elseif (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create([
            'http' => [
                'method'  => 'GET',
                'timeout' => 6,
                'header'  => "Accept: application/json\r\nUser-Agent: AuctionsAndMore-OGRender/1.0\r\n",
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        $statusCode = $body !== false ? 200 : 0;
    }

    if ($body === false || !is_string($body) || ($statusCode > 0 && $statusCode >= 400)) {
        return null;
    }

    $decoded = json_decode($body, true);
    if (!is_array($decoded)) {
        return null;
    }

    if ($useCache) {
        am_cache_set($url, $decoded);
    }
    return $decoded;
}

function am_get_site_favicon(): string {
    $json = am_http_get_json(AM_API_BASE . '/website-settings');
    $data = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : (is_array($json) ? $json : []);
    $comp = (isset($data['company']) && is_array($data['company'])) ? $data['company'] : [];
    $web  = (isset($data['website']) && is_array($data['website'])) ? $data['website'] : [];
    $rawFavicon = $comp['favicon'] ?? $data['favicon'] ?? $web['favicon'] ?? null;
    if (is_string($rawFavicon) && trim($rawFavicon) !== '') {
        return am_resolve_media_url($rawFavicon, AM_DEFAULT_FAVICON);
    }
    return AM_DEFAULT_FAVICON;
}

function am_extract_entity_id(?string $slugOrId): string {
    if ($slugOrId === null) {
        return '';
    }
    $clean = trim($slugOrId);
    if ($clean === '') {
        return '';
    }
    if (preg_match('/^\d+$/', $clean)) {
        return $clean;
    }
    if (preg_match('/-(\d+)$/', $clean, $m)) {
        return $m[1];
    }
    if (preg_match('/^(\d+)-/', $clean, $m)) {
        return $m[1];
    }
    return '';
}

function am_matches_property_identifier(array $item, string $clean): bool {
    $lowerClean = strtolower($clean);
    if (isset($item['id']) && (string)$item['id'] === $clean) {
        return true;
    }
    if (!empty($item['slug']) && strtolower(trim((string)$item['slug'])) === $lowerClean) {
        return true;
    }
    $title = (string)($item['property_title'] ?? $item['title'] ?? $item['name'] ?? '');
    if ($title !== '') {
        $titleSlug = am_to_slug($title);
        $id = (string)($item['id'] ?? '');
        if ($titleSlug !== '' && ($titleSlug === $lowerClean || ($id !== '' && $titleSlug . '-' . $id === $lowerClean))) {
            return true;
        }
    }
    return false;
}

function am_fetch_property_catalog(): array {
    $cacheKey = 'property_catalog_all_v1';
    $cached = am_cache_get($cacheKey);
    if ($cached !== null) {
        return $cached;
    }

    $allItems = [];
    $page = 1;
    $lastPage = 1;

    do {
        $json = am_http_get_json(AM_API_BASE . '/properties?per_page=100&page=' . $page, false);
        $pageList = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : [];
        if (empty($pageList)) {
            break;
        }
        foreach ($pageList as $row) {
            if (is_array($row)) {
                $allItems[] = $row;
            }
        }
        $lastPage = (int)($json['pagination']['last_page'] ?? 1);
        $page++;
    } while ($page <= min($lastPage, 10));

    if (!empty($allItems)) {
        am_cache_set($cacheKey, $allItems);
    }
    return $allItems;
}

function am_fetch_property(string $idOrSlug): ?array {
    $clean = trim($idOrSlug);
    if ($clean === '') {
        return null;
    }

    $numericId = am_extract_entity_id($clean);
    if ($numericId !== '') {
        $json = am_http_get_json(AM_API_BASE . '/properties/' . urlencode($numericId));
        $data = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : $json;
        if (is_array($data) && (!empty($data['id']) || !empty($data['property_title']) || !empty($data['title']))) {
            return $data;
        }
    }

    // Resolve slug across cached paginated catalog
    $catalog = am_fetch_property_catalog();
    foreach ($catalog as $item) {
        if (am_matches_property_identifier($item, $clean)) {
            if (!empty($item['id'])) {
                $detailJson = am_http_get_json(AM_API_BASE . '/properties/' . urlencode((string)$item['id']));
                $detailData = (isset($detailJson['data']) && is_array($detailJson['data'])) ? $detailJson['data'] : $detailJson;
                if (is_array($detailData) && (!empty($detailData['id']) || !empty($detailData['property_title']) || !empty($detailData['title']))) {
                    return $detailData;
                }
            }
            return $item;
        }
    }

    // Fallback: live search query for newly published items not in catalog cache
    $searchQuery = trim(str_replace('-', ' ', $clean));
    if ($searchQuery !== '') {
        $searchJson = am_http_get_json(AM_API_BASE . '/properties?per_page=50&search=' . rawurlencode($searchQuery), false);
        $searchList = (isset($searchJson['data']) && is_array($searchJson['data'])) ? $searchJson['data'] : [];
        foreach ($searchList as $item) {
            if (is_array($item) && am_matches_property_identifier($item, $clean)) {
                if (!empty($item['id'])) {
                    $detailJson = am_http_get_json(AM_API_BASE . '/properties/' . urlencode((string)$item['id']));
                    $detailData = (isset($detailJson['data']) && is_array($detailJson['data'])) ? $detailJson['data'] : $detailJson;
                    if (is_array($detailData) && (!empty($detailData['id']) || !empty($detailData['property_title']) || !empty($detailData['title']))) {
                        return $detailData;
                    }
                }
                return $item;
            }
        }
    }

    return null;
}

function am_format_title_with_address(string $rawTitle, ?string $rawAddress, int $maxLen = 195): string {
    $cleanTitle = am_sanitize_text($rawTitle);
    $cleanAddr = am_sanitize_text($rawAddress ?? '');
    $cleanAddr = (string)preg_replace('/,\s*,+/', ',', $cleanAddr);
    $cleanAddr = trim($cleanAddr, " \t\n\r\0\x0B,");
    if ($cleanAddr === '') {
        return $cleanTitle;
    }
    if (stripos($cleanTitle, $cleanAddr) !== false) {
        return $cleanTitle;
    }
    $combined = "{$cleanTitle} — {$cleanAddr}";
    if (strlen($combined) <= $maxLen) {
        return $combined;
    }
    return rtrim(substr($combined, 0, $maxLen - 3)) . '...';
}

function am_build_property_meta(array $raw, string $baseUrl, string $preferredSlug): array {
    $id = (string)($raw['id'] ?? $raw['property_id'] ?? $preferredSlug);
    $rawTitle = am_sanitize_text((string)($raw['property_title'] ?? $raw['title'] ?? $raw['name'] ?? 'Verified Bank Auction Property'));
    if ($rawTitle === '') {
        $rawTitle = 'Verified Bank Auction Property';
    }

    $propType = (string)($raw['property_type'] ?? $raw['category'] ?? 'Residential');
    $refNo = trim((string)($raw['property_reference_no'] ?? $raw['auction_reference_no'] ?? $raw['reference_no'] ?? ''));

    $bankName = trim((string)($raw['bank_name'] ?? ''));
    if ($bankName === '' && !empty($raw['bank']['name'])) {
        $bankName = trim((string)$raw['bank']['name']);
    }
    if ($bankName === '') {
        $bankName = trim((string)($raw['authority'] ?? 'Verified Bank Mandate'));
    }

    $city = is_array($raw['city'] ?? null) ? (string)($raw['city']['name'] ?? $raw['city']['title'] ?? '') : (string)($raw['city'] ?? '');
    $state = is_array($raw['state'] ?? null) ? (string)($raw['state']['name'] ?? $raw['state']['title'] ?? '') : (string)($raw['state'] ?? '');
    $locality = (string)($raw['area_name'] ?? $raw['locality'] ?? $raw['area'] ?? '');
    $locParts = array_values(array_unique(array_filter(array_map('trim', [$locality, $city, $state]))));
    $locationText = !empty($locParts) ? implode(', ', $locParts) : 'India';

    // Registered Address from API
    $registeredAddress = am_sanitize_text((string)($raw['address'] ?? $raw['property_address'] ?? $raw['registered_address'] ?? ''));
    if ($registeredAddress === '') {
        $registeredAddress = $locationText;
    }

    // Canonical URL WITHOUT /property/ prefix
    $slug = trim((string)($raw['slug'] ?? ''));
    if ($slug === '') {
        $titleSlug = am_to_slug($rawTitle);
        $slug = $preferredSlug !== '' ? $preferredSlug : ($titleSlug !== '' ? "{$titleSlug}-{$id}" : $id);
    }
    $cleanSlug = ltrim($slug, '/');
    $propertyUrl = rtrim($baseUrl, '/') . '/' . str_replace('%2F', '/', rawurlencode($cleanSlug));

    // Title + Registered Address for LinkedIn & all social platforms
    $ogTitle = am_format_title_with_address($rawTitle, $registeredAddress);
    $pageTitle = $refNo !== ''
        ? "{$ogTitle} (Ref: {$refNo}) | {$bankName} Auction | Auctions & More"
        : "{$ogTitle} | {$bankName} Auction | Auctions & More";

    $reserveRaw = (float)($raw['reserve_price'] ?? $raw['reservePrice'] ?? 0);
    $priceFormatted = am_format_inr($reserveRaw);
    $description = $registeredAddress !== ''
        ? "{$registeredAddress} | Reserve Price: {$priceFormatted} | {$propertyUrl}"
        : "{$rawTitle} — {$bankName} {$propType} Auction ({$priceFormatted}) | {$propertyUrl}";

    $subType = trim((string)($raw['property_sub_type'] ?? $raw['sub_type'] ?? ''));
    $auctionCategory = trim((string)($raw['auction_category'] ?? ''));
    $keywords = am_build_keywords([
        $rawTitle,
        "{$propType} auction",
        $subType,
        "{$bankName} auction property",
        $auctionCategory,
        $city !== '' ? "bank auction property in {$city}" : '',
        ($locality !== '' && $city !== '') ? "{$locality} {$city} auction" : '',
        $state !== '' ? "{$state} bank auction" : '',
        $refNo !== '' ? "Ref {$refNo}" : '',
        'SARFAESI property auction',
        'e-auction property India',
        'Auctions & More',
    ]);

    // Image resolution: Sort images[] by sort_order ascending, fallback to category 1200x630 JPEG
    $fallbackImg = am_get_fallback_image($propType);
    $imageUrl = $fallbackImg;

    if (!empty($raw['images']) && is_array($raw['images'])) {
        $imgs = $raw['images'];
        usort($imgs, static function ($a, $b): int {
            $sa = (int)(is_array($a) ? ($a['sort_order'] ?? 0) : 0);
            $sb = (int)(is_array($b) ? ($b['sort_order'] ?? 0) : 0);
            return $sa <=> $sb;
        });
        foreach ($imgs as $imgItem) {
            $resolved = am_resolve_media_url($imgItem, '');
            if ($resolved !== '') {
                $imageUrl = $resolved;
                break;
            }
        }
    } else {
        $singleRaw = $raw['image_url'] ?? $raw['cover_image'] ?? $raw['image'] ?? null;
        $resolved = am_resolve_media_url($singleRaw, '');
        if ($resolved !== '') {
            $imageUrl = $resolved;
        }
    }

    return [
        'title'                    => $pageTitle,
        'ogTitle'                  => $ogTitle,
        'description'              => $description,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $imageUrl,
        'imageType'                => am_infer_mime_type($imageUrl),
        'url'                      => $propertyUrl,
        'type'                     => 'article',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'   => 'https://schema.org',
            '@type'      => 'RealEstateListing',
            'name'       => $ogTitle,
            'description'=> $description,
            'keywords'   => $keywords,
            'url'        => $propertyUrl,
            'image'      => $imageUrl,
            'identifier' => $id,
        ],
    ];
}

function am_build_authority_property_meta(array $raw, string $baseUrl, string $param): array {
    $id = (string)($raw['id'] ?? $param);
    $authorityName = trim((string)($raw['authority']['name'] ?? 'Development Authority'));
    $rawTitle = am_sanitize_text((string)($raw['title'] ?? "{$authorityName} Property"));
    if ($rawTitle === '') {
        $rawTitle = "{$authorityName} Property";
    }

    $locationText = implode(', ', array_filter([
        trim((string)($raw['city_name'] ?? '')),
        trim((string)($raw['state_name'] ?? '')),
    ])) ?: 'India';
    $registeredAddress = am_sanitize_text((string)($raw['address'] ?? ''));
    if ($registeredAddress === '') {
        $registeredAddress = implode(', ', array_filter([
            trim((string)($raw['scheme_name'] ?? '')),
            trim((string)($raw['sector'] ?? '')),
            trim((string)($raw['locality'] ?? '')),
            trim((string)($raw['city_name'] ?? '')),
            trim((string)($raw['state_name'] ?? '')),
        ])) ?: $locationText;
    }

    $imageUrl = AM_DEFAULT_IMAGE;
    if (!empty($raw['primary_image'])) {
        $imageUrl = am_resolve_media_url($raw['primary_image'], AM_DEFAULT_IMAGE);
    } elseif (!empty($raw['images'][0])) {
        $imageUrl = am_resolve_media_url($raw['images'][0], AM_DEFAULT_IMAGE);
    }

    $titleSlug = am_to_slug($rawTitle);
    $slug = $titleSlug !== '' ? "{$titleSlug}-{$id}" : $id;
    $pageUrl = rtrim($baseUrl, '/') . '/authority-properties/' . rawurlencode($slug);

    $ogTitle = am_format_title_with_address($rawTitle, $registeredAddress);
    $priceFormatted = am_format_inr($raw['reserve_price'] ?? 0);
    $description = $registeredAddress !== ''
        ? "{$authorityName} Auction: {$registeredAddress} | Reserve Price: {$priceFormatted} | {$pageUrl}"
        : "{$authorityName} Property Listing | Reserve Price: {$priceFormatted} | {$pageUrl}";

    $keywords = am_build_keywords([
        $rawTitle,
        $authorityName,
        (string)($raw['authority']['short_name'] ?? ''),
        (string)($raw['scheme_name'] ?? ''),
        (string)($raw['property_type'] ?? ''),
        !empty($raw['city_name']) ? "{$authorityName} {$raw['city_name']} auction" : '',
        (string)($raw['state_name'] ?? ''),
        (string)($raw['property_code'] ?? $raw['reference_no'] ?? ''),
        'government authority property',
        'development authority auction',
        'Auctions & More',
    ]);

    return [
        'title'                    => "{$ogTitle} | {$authorityName} | Auctions & More",
        'ogTitle'                  => $ogTitle,
        'description'              => $description,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $imageUrl,
        'imageType'                => am_infer_mime_type($imageUrl),
        'url'                      => $pageUrl,
        'type'                     => 'article',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'    => 'https://schema.org',
            '@type'       => 'RealEstateListing',
            'name'        => $ogTitle,
            'description' => $description,
            'keywords'    => $keywords,
            'url'         => $pageUrl,
            'image'       => $imageUrl,
        ],
    ];
}

function am_build_auction_asset_meta(array $raw, string $baseUrl, string $param): array {
    $id = (string)($raw['id'] ?? $param);
    $category = trim((string)($raw['category'] ?? 'Industrial Asset'));
    $rawTitle = am_sanitize_text((string)($raw['title'] ?? "{$category} Auction"));
    if ($rawTitle === '') {
        $rawTitle = "{$category} Auction";
    }

    $city = trim((string)($raw['city'] ?? ''));
    $state = trim((string)($raw['state'] ?? ''));
    $locationText = implode(', ', array_filter([$city, $state])) ?: 'India';
    $registeredAddress = am_sanitize_text((string)($raw['complete_address'] ?? $raw['detail_address'] ?? $raw['plant_address'] ?? ''));
    if ($registeredAddress === '') {
        $registeredAddress = $locationText;
    }

    $rawImg = $raw['image_path'] ?? $raw['image_url'] ?? $raw['image'] ?? null;
    $imageUrl = am_resolve_media_url($rawImg, AM_INDUSTRIAL_IMAGE);

    $titleSlug = am_to_slug($rawTitle);
    $slug = $titleSlug !== '' ? "{$titleSlug}-{$id}" : $id;
    $pageUrl = rtrim($baseUrl, '/') . '/auction-asset/' . rawurlencode($slug);

    $ogTitle = am_format_title_with_address($rawTitle, $registeredAddress);
    $priceFormatted = am_format_inr($raw['reserve_price'] ?? 0);
    $description = $registeredAddress !== ''
        ? "{$category} Auction: {$registeredAddress} | Reserve Price: {$priceFormatted} | {$pageUrl}"
        : "{$category} Auction Asset ({$priceFormatted}) | {$pageUrl}";

    $keywords = am_build_keywords([
        $rawTitle,
        "{$category} auction",
        (string)($raw['sub_type'] ?? ''),
        (string)($raw['bank_name'] ?? ''),
        (string)($raw['seller_name'] ?? ''),
        $city !== '' ? "{$category} auction in {$city}" : '',
        $state,
        (string)($raw['reference_no'] ?? ''),
        'industrial scrap auction',
        'plant and machinery liquidation',
        'Auctions & More',
    ]);

    return [
        'title'                    => "{$ogTitle} | {$category} Auction | Auctions & More",
        'ogTitle'                  => $ogTitle,
        'description'              => $description,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $imageUrl,
        'imageType'                => am_infer_mime_type($imageUrl),
        'url'                      => $pageUrl,
        'type'                     => 'product',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'    => 'https://schema.org',
            '@type'       => 'Product',
            'name'        => $ogTitle,
            'description' => $description,
            'keywords'    => $keywords,
            'url'         => $pageUrl,
            'image'       => $imageUrl,
        ],
    ];
}

function am_build_blog_meta(array $raw, string $baseUrl, string $param): array {
    $slug = trim((string)($raw['slug'] ?? $raw['id'] ?? $param));
    $rawTitle = am_sanitize_text((string)($raw['title'] ?? 'Bank Auction Insights & Guide'));
    if ($rawTitle === '') {
        $rawTitle = 'Bank Auction Insights & Guide';
    }
    $pageTitle = trim((string)($raw['seo_title'] ?? '')) ?: "{$rawTitle} | Auctions & More Advisory";
    $description = am_sanitize_text((string)($raw['seo_description'] ?? $raw['excerpt'] ?? '')) ?:
        'Read expert advisory insights, SARFAESI procedures, and bank auction intelligence on Auctions & More.';

    $rawKeywords = am_sanitize_text((string)($raw['seo_keywords'] ?? $raw['meta_keywords'] ?? $raw['keywords'] ?? ''));
    $categoryName = is_array($raw['category'] ?? null)
        ? (string)($raw['category']['name'] ?? '')
        : (string)($raw['category'] ?? '');
    $authorName = (string)($raw['author_name'] ?? $raw['author'] ?? '');
    $keywords = $rawKeywords !== '' ? $rawKeywords : am_build_keywords([
        $rawTitle,
        $categoryName,
        $authorName,
        'SARFAESI auction guide',
        'bank auction advisory India',
        'IBC NCLT bidding',
        'Auctions & More',
    ]);

    $rawImg = $raw['cover_image'] ?? (is_string($raw['image'] ?? null) ? $raw['image'] : null);
    $imageUrl = am_resolve_media_url($rawImg, AM_DEFAULT_IMAGE);
    $pageUrl = rtrim($baseUrl, '/') . '/blog/' . rawurlencode($slug);

    return [
        'title'                    => $pageTitle,
        'ogTitle'                  => $rawTitle,
        'description'              => $description,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $imageUrl,
        'imageType'                => am_infer_mime_type($imageUrl),
        'url'                      => $pageUrl,
        'type'                     => 'article',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'    => 'https://schema.org',
            '@type'       => 'Article',
            'headline'    => $rawTitle,
            'description' => $description,
            'keywords'    => $keywords,
            'url'         => $pageUrl,
            'image'       => $imageUrl,
        ],
    ];
}

function am_build_authority_wise_meta(?array $authority, string $canonicalPath, string $baseUrl): array {
    $cleanBase = rtrim($baseUrl, '/');
    $pageUrl = "{$cleanBase}{$canonicalPath}";
    $authName = am_sanitize_text((string)($authority['name'] ?? '')) ?: 'Government Development Authorities';
    $shortName = am_sanitize_text((string)($authority['short_name'] ?? ''));
    $locParts = array_filter([
        trim((string)($authority['city'] ?? '')),
        trim((string)($authority['state'] ?? '')),
    ]);
    $locText = implode(', ', $locParts);

    $title = $shortName !== ''
        ? "{$authName} ({$shortName}) Auction Properties | Auctions & More"
        : "{$authName} Auction Properties | Auctions & More";
    $description = am_sanitize_text((string)($authority['description'] ?? '')) ?:
        "Browse verified government allotment and auction properties by {$authName}" . ($locText !== '' ? " in {$locText}" : '') . ' on Auctions & More.';
    $keywords = am_build_keywords([
        $authName,
        $shortName,
        $locText !== '' ? "{$authName} {$locText}" : '',
        (string)($authority['city'] ?? ''),
        (string)($authority['state'] ?? ''),
        'authority auction properties',
        'development authority plots',
        'government e-auction India',
        'Auctions & More',
    ]);
    $imageUrl = !empty($authority['logo'])
        ? am_resolve_media_url($authority['logo'], AM_DEFAULT_IMAGE)
        : AM_DEFAULT_IMAGE;

    return [
        'title'                    => $title,
        'ogTitle'                  => $title,
        'description'              => $description,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $imageUrl,
        'imageType'                => am_infer_mime_type($imageUrl),
        'url'                      => $pageUrl,
        'type'                     => 'website',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'    => 'https://schema.org',
            '@type'       => 'CollectionPage',
            'name'        => $title,
            'description' => $description,
            'keywords'    => $keywords,
            'url'         => $pageUrl,
        ],
    ];
}

function am_build_static_page_meta(string $routeKey, string $canonicalPath, string $baseUrl, array $queryParams = []): array {
    $cleanBase = rtrim($baseUrl, '/');
    $pageUrl = $canonicalPath === '/' ? "{$cleanBase}/" : "{$cleanBase}{$canonicalPath}";

    $pages = [
        'home' => [
            'title'    => "Auctions & More — India's Premier Distressed Asset Platform",
            'desc'     => "India's premier distressed asset and bank auction platform at auctionsandmore.in. Explore SARFAESI, IBC and DRT properties with live bidding updates, deadline alerts, and tailored investor matching.",
            'keywords' => 'bank auction properties India, SARFAESI auction properties, IBC NCLT liquidation assets, DRT e-auction, distressed real estate India, residential bank auction, commercial auction properties, industrial land auction, Auctions and More',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'about' => [
            'title'    => 'About Auctions & More — Mandate Advisory & Distressed Asset Specialists',
            'desc'     => 'Learn about Auctions & More Pvt Ltd, our institutional mandate expertise, legal due diligence, and distressed asset advisory across India.',
            'keywords' => 'About Auctions and More, Eagle Capital Services, distressed asset advisory India, SARFAESI due diligence team, bank mandate specialists, NCLT investment consultants',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'property' => [
            'title'    => 'Verified Bank Auction Properties Across India | Auctions & More',
            'desc'     => 'Browse verified SARFAESI, IBC, and DRT bank auction properties across residential, commercial, and industrial categories.',
            'keywords' => 'bank auction properties list, verified SARFAESI properties, residential bank auction flats, commercial auction shops, industrial bank auction land, DRT e-auction properties',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'authority-properties' => [
            'title'    => 'Government & Development Authority Properties | Auctions & More',
            'desc'     => 'Explore DDA, YEIDA, HUDA, UPSIDA and statutory development authority auction properties.',
            'keywords' => 'government authority properties, DDA auction plots, YEIDA e-auction, HUDA HSVP plots, UPSIDA industrial plots, development authority auction India',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'authority-wise-properties' => [
            'title'    => 'Authority-Wise Property Directory | Auctions & More',
            'desc'     => 'Filter and browse verified government authority properties organized by statutory development authority.',
            'keywords' => 'authority wise properties, statutory development authorities India, DDA YEIDA UPSIDA HSVP directory, government allotment auction',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'scrap-auctions' => [
            'title'    => 'Industrial Scrap Auctions & Material Lots | Auctions & More',
            'desc'     => 'Verified ferrous, non-ferrous, e-waste, and industrial scrap auction lots across India.',
            'keywords' => 'industrial scrap auction India, ferrous non-ferrous scrap tender, e-waste auction lots, metal scrap disposal auction, bank scrap sale',
            'img'      => AM_INDUSTRIAL_IMAGE,
        ],
        'plant-machinery-auctions' => [
            'title'    => 'Plant & Machinery Auctions | Auctions & More',
            'desc'     => 'Verified industrial plant, manufacturing machinery, and equipment liquidation auctions.',
            'keywords' => 'plant and machinery auction India, industrial equipment liquidation, IBC machinery auction, bank factory machinery sale, CNC boiler generator auction',
            'img'      => AM_INDUSTRIAL_IMAGE,
        ],
        'auction-management' => [
            'title'    => 'Industrial Auction Asset Management Desk | Auctions & More',
            'desc'     => 'Manage institutional scrap and plant & machinery auction assets on Auctions & More.',
            'keywords' => 'auction asset management desk, industrial auction catalog, scrap and machinery asset directory, institutional auction management',
            'img'      => AM_INDUSTRIAL_IMAGE,
        ],
        'blogs' => [
            'title'    => 'Bank Auction Insights, SARFAESI Guides & Advisory | Auctions & More',
            'desc'     => 'Read legal guides, SARFAESI Act insights, bidding strategies, and auction market updates.',
            'keywords' => 'SARFAESI Act guide, bank auction legal insights, EMD deposit rules, NCLT IBC liquidation articles, distressed property investment blog',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'faq' => [
            'title'    => 'Frequently Asked Questions — Bank Auction Guide | Auctions & More',
            'desc'     => 'Answers to common questions about EMD deposits, e-auction bidding, possession, and title clearance.',
            'keywords' => 'bank auction FAQ, SARFAESI bidding process, EMD refund rules, physical vs symbolic possession, DRT auction questions',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'contact' => [
            'title'    => 'Contact Auctions & More — Investor Advisory & Helpdesk',
            'desc'     => 'Reach out to our auction advisory desk for site inspections, EMD support, and mandate inquiries.',
            'keywords' => 'contact Auctions and More, bank auction helpdesk New Delhi, site inspection request, EMD bidding assistance, distressed asset consultation',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'privacy' => [
            'title'    => 'Privacy Policy | Auctions & More',
            'desc'     => 'Privacy Policy and data protection practices at Auctions & More.',
            'keywords' => 'Auctions and More privacy policy, investor data security, confidentiality terms',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'terms' => [
            'title'    => 'Terms & Conditions | Auctions & More',
            'desc'     => 'Terms and Conditions governing platform access and auction advisory services.',
            'keywords' => 'Auctions and More terms and conditions, SARFAESI auction disclaimer, e-auction advisory terms',
            'img'      => AM_DEFAULT_IMAGE,
        ],
        'not-found' => [
            'title'    => 'Page Not Found | Auctions & More',
            'desc'     => 'The requested page could not be found on Auctions & More.',
            'keywords' => 'Auctions and More, bank auction properties India',
            'img'      => AM_DEFAULT_IMAGE,
        ],
    ];

    $cfg = $pages[$routeKey] ?? $pages['home'];
    $title = $cfg['title'];
    $desc  = $cfg['desc'];
    $keywords = $cfg['keywords'];

    if ($routeKey === 'property' && !empty($queryParams)) {
        $propTypeFilter = am_sanitize_text((string)($queryParams['property_type'] ?? $queryParams['category'] ?? ''));
        $cityFilter     = am_sanitize_text((string)($queryParams['city'] ?? ''));
        $stateFilter    = am_sanitize_text((string)($queryParams['state'] ?? ''));
        $searchFilter   = am_sanitize_text((string)($queryParams['search'] ?? $queryParams['q'] ?? ''));
        $catFilter      = am_sanitize_text((string)($queryParams['auction_category'] ?? ''));
        $focusParts = array_values(array_filter([
            $searchFilter !== '' ? "\"{$searchFilter}\"" : '',
            $propTypeFilter,
            $catFilter,
            $cityFilter,
            $stateFilter,
        ]));
        if (!empty($focusParts)) {
            $title = implode(' • ', $focusParts) . ' — Bank Auction Properties | Auctions & More';
            $desc = 'Explore verified ' . implode(', ', $focusParts) . ' bank auction properties across SARFAESI, IBC, and DRT mandates on Auctions & More.';
            $keywords = am_build_keywords(array_merge(
                $focusParts,
                [$propTypeFilter !== '' && $cityFilter !== '' ? "{$propTypeFilter} bank auction in {$cityFilter}" : '', $keywords]
            ));
        }
    }

    return [
        'title'                    => $title,
        'ogTitle'                  => $title,
        'description'              => $desc,
        'keywords'                 => $keywords,
        'includeSocialDescription' => true,
        'imageUrl'                 => $cfg['img'],
        'imageType'                => am_infer_mime_type($cfg['img']),
        'url'                      => $pageUrl,
        'type'                     => 'website',
        'siteName'                 => AM_SITE_NAME,
        'jsonLd'                   => [
            '@context'    => 'https://schema.org',
            '@type'       => ($routeKey === 'home' ? 'WebSite' : 'WebPage'),
            'name'        => $title,
            'description' => $desc,
            'keywords'    => $keywords,
            'url'         => $pageUrl,
        ],
    ];
}

function am_resolve_metadata(string $rawPath, string $baseUrl): array {
    $parts = explode('?', $rawPath, 2);
    $pathOnly = $parts[0];
    $queryParams = [];
    if (isset($parts[1])) {
        $queryPart = explode('#', $parts[1], 2)[0];
        parse_str($queryPart, $queryParams);
    }
    $noHash = explode('#', $pathOnly, 2)[0];
    $decoded = rawurldecode($noHash);
    $cleanPath = strlen($decoded) > 1 ? rtrim($decoded, '/') : ($decoded ?: '/');
    if ($cleanPath === '') {
        $cleanPath = '/';
    }
    $lowerPath = strtolower($cleanPath);

    // Homepage / Root
    if ($cleanPath === '/' || $lowerPath === '/home') {
        return am_build_static_page_meta('home', '/', $baseUrl);
    }

    // Known dedicated pages
    $staticRouteMap = [
        '/about'                        => 'about',
        '/about-us'                     => 'about',
        '/properties'                   => 'property',
        '/property'                     => 'property',
        '/auctions'                     => 'property',
        '/authority-properties'         => 'authority-properties',
        '/authority-properties/authority'=> 'authority-wise-properties',
        '/scrap-auctions'               => 'scrap-auctions',
        '/scrap-auction'                => 'scrap-auctions',
        '/scrap'                        => 'scrap-auctions',
        '/plant-machinery-auctions'     => 'plant-machinery-auctions',
        '/plant-and-machinery-auctions' => 'plant-machinery-auctions',
        '/plant-machinery'              => 'plant-machinery-auctions',
        '/machinery-auctions'           => 'plant-machinery-auctions',
        '/auction-management'           => 'auction-management',
        '/manage-auctions'              => 'auction-management',
        '/blogs'                        => 'blogs',
        '/blog'                         => 'blogs',
        '/insights'                     => 'blogs',
        '/faq'                          => 'faq',
        '/faqs'                         => 'faq',
        '/contact'                      => 'contact',
        '/contact-us'                   => 'contact',
        '/privacy'                      => 'privacy',
        '/privacy-policy'               => 'privacy',
        '/terms'                        => 'terms',
        '/terms-conditions'             => 'terms',
        '/terms-and-conditions'         => 'terms',
        '/404'                          => 'not-found',
    ];

    if (isset($staticRouteMap[$lowerPath])) {
        $routeKey = $staticRouteMap[$lowerPath];
        return am_build_static_page_meta($routeKey, $cleanPath, $baseUrl, $queryParams);
    }

    if (strpos($lowerPath, '/authority-properties/authority/') === 0) {
        $authId = trim(substr($cleanPath, 32), '/');
        if ($authId !== '') {
            $json = am_http_get_json(AM_API_BASE . '/authority-properties/authority/' . rawurlencode($authId));
            $authData = null;
            if (is_array($json)) {
                if (!empty($json['authority']) && is_array($json['authority'])) {
                    $authData = $json['authority'];
                } elseif (!empty($json['data']['authority']) && is_array($json['data']['authority'])) {
                    $authData = $json['data']['authority'];
                }
            }
            if (is_array($authData)) {
                return am_build_authority_wise_meta($authData, $cleanPath, $baseUrl);
            }
        }
        return am_build_static_page_meta('authority-wise-properties', $cleanPath, $baseUrl);
    }

    // Legacy /property/:slug or /properties/:slug
    if (strpos($lowerPath, '/property/') === 0 || strpos($lowerPath, '/properties/') === 0) {
        $prefixLen = strpos($lowerPath, '/property/') === 0 ? 10 : 12;
        $param = trim(substr($cleanPath, $prefixLen), '/');
        if ($param !== '') {
            $rawProp = am_fetch_property($param);
            if ($rawProp !== null) {
                return am_build_property_meta($rawProp, $baseUrl, $param);
            }
            return am_build_property_meta(['id' => $param, 'title' => "Auction Property #{$param}"], $baseUrl, $param);
        }
    }

    // Authority Property Detail: /authority-properties/:slugOrId
    if (strpos($lowerPath, '/authority-properties/') === 0) {
        $param = trim(substr($cleanPath, 22), '/');
        if ($param !== '') {
            $numericId = am_extract_entity_id($param) ?: $param;
            $json = am_http_get_json(AM_API_BASE . '/authority-properties/' . rawurlencode($numericId));
            $data = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : $json;
            if (is_array($data) && (!empty($data['id']) || !empty($data['title']))) {
                return am_build_authority_property_meta($data, $baseUrl, $param);
            }
            return am_build_authority_property_meta(['id' => $numericId, 'title' => "Authority Property #{$param}"], $baseUrl, $param);
        }
    }

    // Auction Asset Detail: /auction-asset/:id or /auction/:id
    if (strpos($lowerPath, '/auction-asset/') === 0 || strpos($lowerPath, '/auction/') === 0) {
        $prefixLen = strpos($lowerPath, '/auction-asset/') === 0 ? 15 : 9;
        $param = trim(substr($cleanPath, $prefixLen), '/');
        if ($param !== '') {
            $numericId = am_extract_entity_id($param) ?: $param;
            $json = am_http_get_json(AM_API_BASE . '/auction-assets/' . rawurlencode($numericId));
            $data = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : $json;
            if (is_array($data) && (!empty($data['id']) || !empty($data['title']))) {
                return am_build_auction_asset_meta($data, $baseUrl, $param);
            }
            return am_build_auction_asset_meta(['id' => $numericId, 'title' => "Auction Asset #{$param}"], $baseUrl, $param);
        }
    }

    // Blog Detail: /blog/:slug
    if (strpos($lowerPath, '/blog/') === 0) {
        $param = trim(substr($cleanPath, 6), '/');
        if ($param !== '') {
            $json = am_http_get_json(AM_API_BASE . '/blogs/' . rawurlencode($param));
            $data = (isset($json['data']) && is_array($json['data'])) ? $json['data'] : $json;
            if (is_array($data) && (!empty($data['id']) || !empty($data['title']))) {
                return am_build_blog_meta($data, $baseUrl, $param);
            }
        }
    }

    // Root-level Bank Auction Property Slug Route: /:slug (without /property/ prefix)
    $rootSlug = ltrim($cleanPath, '/');
    if ($rootSlug !== '' && strpos($rootSlug, '/') === false && strpos($rootSlug, '.') === false && strtolower($rootSlug) !== 'api') {
        $rawProp = am_fetch_property($rootSlug);
        if ($rawProp !== null) {
            return am_build_property_meta($rawProp, $baseUrl, $rootSlug);
        }
        return am_build_static_page_meta('not-found', '/404', $baseUrl);
    }

    return am_build_static_page_meta('home', '/', $baseUrl);
}

function am_render_head_tags(array $meta, string $faviconUrl = AM_DEFAULT_FAVICON): string {
    $title     = am_escape_html((string)$meta['title']);
    $ogTitle   = am_escape_html((string)$meta['ogTitle']);
    $url       = am_escape_html((string)$meta['url']);
    $imageUrl  = am_escape_html((string)$meta['imageUrl']);
    $imageType = am_escape_html((string)$meta['imageType']);
    $type      = am_escape_html((string)$meta['type']);
    $siteName  = am_escape_html((string)$meta['siteName']);
    $faviconEsc  = am_escape_html($faviconUrl);
    $faviconMime = am_escape_html(am_infer_mime_type($faviconUrl) === 'image/jpeg' ? 'image/png' : am_infer_mime_type($faviconUrl));
    $descStr     = trim((string)($meta['description'] ?? ''));
    $descEsc     = $descStr !== '' ? am_escape_html($descStr) : '';
    $keywordsStr = trim((string)($meta['keywords'] ?? ''));
    $keywordsEsc = $keywordsStr !== '' ? am_escape_html($keywordsStr) : '';
    $metaDescTag     = $descEsc !== '' ? "    <meta name=\"description\" content=\"{$descEsc}\" />\n" : '';
    $metaKeywordsTag = $keywordsEsc !== '' ? "    <meta name=\"keywords\" content=\"{$keywordsEsc}\" />\n" : '';
    $ogDescTag       = $descEsc !== '' ? "    <meta property=\"og:description\" content=\"{$descEsc}\" />\n" : '';
    $twitterDescTag  = $descEsc !== '' ? "    <meta name=\"twitter:description\" content=\"{$descEsc}\" />\n" : '';
    $jsonLd    = json_encode($meta['jsonLd'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

    return <<<HTML
    <link rel="icon" type="{$faviconMime}" href="{$faviconEsc}" />
    <link rel="shortcut icon" type="{$faviconMime}" href="{$faviconEsc}" />
    <link rel="apple-touch-icon" href="{$faviconEsc}" />
    <title>{$title}</title>
{$metaDescTag}{$metaKeywordsTag}    <link rel="canonical" href="{$url}" />

    <!-- Open Graph / LinkedIn / Facebook / WhatsApp -->
    <meta property="og:type" content="{$type}" />
    <meta property="og:site_name" content="{$siteName}" />
    <meta property="og:title" content="{$ogTitle}" />
{$ogDescTag}    <meta property="og:url" content="{$url}" />
    <meta property="og:image" content="{$imageUrl}" />
    <meta property="og:image:secure_url" content="{$imageUrl}" />
    <meta property="og:image:type" content="{$imageType}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="{$ogTitle}" />

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{$ogTitle}" />
{$twitterDescTag}    <meta name="twitter:image" content="{$imageUrl}" />
    <meta name="twitter:url" content="{$url}" />

    <!-- Dynamic Schema.org JSON-LD -->
    <script type="application/ld+json" data-dynamic-seo="true">
{$jsonLd}
    </script>
HTML;
}

function am_inject_head_tags(string $html, string $headTags): string {
    $cleaned = preg_replace([
        '#<link\s+rel=["\'](?:shortcut\s+icon|icon|apple-touch-icon)["\'][^>]*>#is',
        '#<title>.*?</title>#is',
        '#<meta\s+name=["\']description["\'][^>]*>#is',
        '#<meta\s+name=["\']keywords["\'][^>]*>#is',
        '#<link\s+rel=["\']canonical["\'][^>]*>#is',
        '#<meta\s+property=["\']og:[^"\']+["\'][^>]*>#is',
        '#<meta\s+name=["\']twitter:[^"\']+["\'][^>]*>#is',
        '#<script\s+type=["\']application/ld\+json["\'][^>]*>.*?</script>#is',
    ], '', $html);

    if (!is_string($cleaned)) {
        $cleaned = $html;
    }

    if (stripos($cleaned, '<head>') !== false) {
        return preg_replace('/<head>/i', "<head>\n" . $headTags, $cleaned, 1) ?? ($headTags . "\n" . $cleaned);
    }

    return $headTags . "\n" . $cleaned;
}

// -----------------------------------------------------------------------------
// Main Entrypoint
// -----------------------------------------------------------------------------
$indexPath = __DIR__ . '/index.html';
$rawHtml = is_file($indexPath) ? @file_get_contents($indexPath) : false;

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');
header('Pragma: no-cache');
header('Expires: 0');
header('Vary: User-Agent');

if ($rawHtml === false) {
    $rawHtml = "<!doctype html><html lang=\"en\"><head><meta charset=\"UTF-8\" /></head><body></body></html>";
}

try {
    $rawHost = (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'auctionsandmore.in');
    $host = trim(explode(',', $rawHost)[0]);
    if ((stripos($host, 'auctionsandmore.in') !== false || stripos($host, 'auctionandmore.in') !== false) && stripos($host, 'admin.') !== 0) {
        $baseUrl = AM_OFFICIAL_URL;
    } else {
        $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        $baseUrl = $host !== '' ? "{$proto}://{$host}" : AM_OFFICIAL_URL;
    }

    $requestUri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $faviconUrl = am_get_site_favicon();
    $meta = am_resolve_metadata($requestUri, $baseUrl);
    $headTags = am_render_head_tags($meta, $faviconUrl);
    echo am_inject_head_tags($rawHtml, $headTags);
} catch (\Throwable $e) {
    echo $rawHtml;
}
