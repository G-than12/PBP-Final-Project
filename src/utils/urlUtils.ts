export type SupportedPlatform =
  | "Instagram"
  | "Threads"
  | "TikTok"
  | "Pinterest"
  | "X"
  | "YouTube"
  | "GitHub"
  | "Facebook"
  | "LinkedIn"
  | "Reddit"
  | "Medium"
  | "Figma"
  | "Notion"
  | "Spotify"
  | "Dribbble"
  | "Behance"
  | "Shopee"
  | "Tokopedia"
  | "Google Drive"
  | "Canva"
  | "Telegram"
  | "Discord"
  | "Substack"
  | "Wikipedia"
  | "Web";

export interface ParsedMetadata {
  platform: SupportedPlatform;
  domain: string;
  inferredTitle: string;
  inferredDescription: string;
  badgeColor: string;
  suggestedTags: string[];
}

const SAFE_RASTER_DATA_IMAGE_REGEX =
  /^data:image\/(png|jpe?g|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon);/i;

function isAllowedHttpPort(parsed: URL): boolean {
  if (!parsed.port) return true;
  return (
    (parsed.protocol === "http:" && parsed.port === "80") ||
    (parsed.protocol === "https:" && parsed.port === "443")
  );
}

function hasUrlCredentials(parsed: URL): boolean {
  return Boolean(parsed.username || parsed.password);
}

export function isHostnameMatch(hostname: string, domain: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const cleanDomain = domain.trim().toLowerCase().replace(/\.$/, "");
  return host === cleanDomain || host.endsWith(`.${cleanDomain}`);
}

export function isImageUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (SAFE_RASTER_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed.length <= 2_000_000;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return isSafeRemoteHttpUrl(trimmed);
  }
  return false;
}

function isPrivateIPv4Octets(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const raw = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!raw) return true;
  const host = raw.split("%")[0];

  if (
    host === "localhost" ||
    host === "ip6-localhost" ||
    host === "ip6-loopback" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }

  // Standard dotted IPv4 (plus octal/hex segments like 0177.0.0.1 or 0x7f.0.0.1)
  const parts = host.split(".");
  if (
    parts.length === 4 &&
    parts.every((p) => /^(0x[0-9a-f]+|0[0-7]*|[1-9]\d*)$/i.test(p))
  ) {
    const nums = parts.map((p) =>
      p.startsWith("0x")
        ? parseInt(p, 16)
        : p.length > 1 && p.startsWith("0")
        ? parseInt(p, 8)
        : Number(p)
    );
    if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
      return true;
    }
    if (isPrivateIPv4Octets(nums[0], nums[1])) {
      return true;
    }
  }

  // Single 32-bit decimal or hex integer IP (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    const packed = host.startsWith("0x") ? parseInt(host, 16) : Number(host);
    if (Number.isFinite(packed) && packed >= 0 && packed <= 0xffffffff) {
      const a = (packed >>> 24) & 255;
      const b = (packed >>> 16) & 255;
      if (isPrivateIPv4Octets(a, b)) {
        return true;
      }
    }
  }

  // IPv6 loopback, unspecified, link-local, unique-local, and IPv4-mapped IPv6
  if (host.includes(":")) {
    if (host === "::" || host === "::1" || /^0+(:0+)*:0*1$/.test(host)) {
      return true;
    }
    if (/^::ffff:/i.test(host)) {
      const mapped = host.slice("::ffff:".length);
      if (mapped.includes(".")) {
        return isPrivateOrBlockedHost(mapped);
      }
      const hexPair = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexPair) {
        const hi = parseInt(hexPair[1], 16);
        return isPrivateIPv4Octets((hi >>> 8) & 255, hi & 255);
      }
      return true;
    }
    if (/^(f[cd][0-9a-f]{0,2}|fe[89ab][0-9a-f]?|fe[c-f][0-9a-f]?):/i.test(host)) {
      return true;
    }
  }

  return false;
}

export function extractFirstUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (urlMatch) {
    return urlMatch[0].replace(/[),.;!?]+$/, "");
  }

  return trimmed.split(/\s+/)[0] || trimmed;
}

export function normalizeUrl(rawInput: string): string {
  const extracted = extractFirstUrl(rawInput);
  if (!extracted) return "";
  if (/^https?:\/\//i.test(extracted)) {
    return extracted.replace(/^https?:\/\//i, (scheme) => scheme.toLowerCase());
  }
  return `https://${extracted}`;
}

export function isFetchableUrl(rawInput: string): boolean {
  const candidate = normalizeUrl(rawInput);
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (hasUrlCredentials(parsed) || !isAllowedHttpPort(parsed)) return false;
    const host = parsed.hostname;
    return host.includes(".") && !host.endsWith(".") && host.length >= 4;
  } catch {
    return false;
  }
}

export function isSafeRemoteHttpUrl(rawInput: string): boolean {
  const candidate = normalizeUrl(rawInput);
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (hasUrlCredentials(parsed) || !isAllowedHttpPort(parsed)) return false;
    const host = parsed.hostname;
    if (!host.includes(".") || host.endsWith(".") || host.length < 4) {
      return false;
    }
    return !isPrivateOrBlockedHost(host);
  } catch {
    return false;
  }
}

const TRACKING_QUERY_PARAM_KEYS = new Set([
  "igsh",
  "igshid",
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "si",
  "is_from_webapp",
  "sender_device",
  "tt_from",
  "_t",
  "_r",
  "ref_src",
  "ref_url",
]);

function isTrackingQueryParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_QUERY_PARAM_KEYS.has(lower);
}

/**
 * Canonicalizes a URL for duplicate detection:
 * - Returns "" unless the URL has a valid host
 * - Unifies http/https, lowercases host, strips leading "www."
 * - Normalizes common aliases (youtu.be -> youtube.com/watch, m.youtube.com -> youtube.com, twitter.com -> x.com)
 * - Strips known share/tracking query params (utm_*, igsh, fbclid, si, etc.) and sorts remaining params
 * - Trims trailing slashes and ignores empty or text-fragment hashes
 */
export function canonicalizeUrlForComparison(rawInput: string): string {
  const candidate = normalizeUrl(rawInput);
  if (!candidate || !isFetchableUrl(candidate)) return "";

  try {
    const parsed = new URL(candidate);
    let host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let pathname = parsed.pathname.replace(/\/+$/, "");
    const params = new URLSearchParams(parsed.search);

    if (
      host === "youtu.be" &&
      pathname.length > 1 &&
      !pathname.slice(1).includes("/")
    ) {
      const videoId = pathname.slice(1);
      host = "youtube.com";
      pathname = "/watch";
      if (!params.has("v")) {
        params.set("v", videoId);
      }
    } else if (host === "m.youtube.com") {
      host = "youtube.com";
    } else if (host === "twitter.com" || host === "mobile.twitter.com") {
      host = "x.com";
    }

    const keptEntries: [string, string][] = [];
    params.forEach((value, key) => {
      if (!isTrackingQueryParam(key)) {
        keptEntries.push([key, value]);
      }
    });
    keptEntries.sort((a, b) => {
      if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
      return a[1].localeCompare(b[1]);
    });

    const cleanedParams = new URLSearchParams();
    for (const [k, v] of keptEntries) {
      cleanedParams.append(k, v);
    }
    const queryString = cleanedParams.toString();

    const port =
      parsed.port && parsed.port !== "80" && parsed.port !== "443"
        ? `:${parsed.port}`
        : "";

    const rawHash = parsed.hash || "";
    const hash =
      rawHash && rawHash !== "#" && !rawHash.startsWith("#:~:") ? rawHash : "";

    return `https://${host}${port}${pathname}${queryString ? `?${queryString}` : ""}${hash}`;
  } catch {
    return candidate.trim().replace(/\/+$/, "").toLowerCase();
  }
}

/**
 * Finds the first existing saved item matching `candidateUrl` canonically.
 */
export function findDuplicateItemByUrl<T extends { url: string }>(
  items: readonly T[],
  candidateUrl: string
): T | null {
  if (!isFetchableUrl(candidateUrl)) return null;
  const canonicalCandidate = canonicalizeUrlForComparison(candidateUrl);
  const normalizedCandidate = normalizeUrl(candidateUrl).trim().toLowerCase();

  for (const item of items) {
    if (
      canonicalCandidate &&
      canonicalizeUrlForComparison(item.url) === canonicalCandidate
    ) {
      return item;
    }
    const normalizedItem = normalizeUrl(item.url).trim().toLowerCase();
    if (
      normalizedCandidate &&
      normalizedItem &&
      normalizedItem === normalizedCandidate
    ) {
      return item;
    }
  }
  return null;
}

export function extractDomain(url: string): string {
  try {
    const clean = normalizeUrl(url);
    if (!clean) return "link";
    const parsed = new URL(clean);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || "link";
  }
}

interface PlatformRule {
  platform: SupportedPlatform;
  domains: string[];
  canonicalDomain: string;
  inferredTitle: string;
  inferredDescription: string;
  badgeColor: string;
  suggestedTags: string[];
}

const PLATFORM_RULES: PlatformRule[] = [
  {
    platform: "Threads",
    domains: ["threads.net", "threads.com"],
    canonicalDomain: "threads.net",
    inferredTitle: "Postingan Threads",
    inferredDescription: "Utas, opini, atau diskusi menarik dari Threads.",
    badgeColor: "#000000",
    suggestedTags: ["threads", "utas", "diskusi"],
  },
  {
    platform: "Instagram",
    domains: ["instagram.com", "instagr.am"],
    canonicalDomain: "instagram.com",
    inferredTitle: "Instagram Reel / Post",
    inferredDescription: "Postingan visual atau inspirasi dari Instagram.",
    badgeColor: "#E1306C",
    suggestedTags: ["instagram", "reels", "inspirasi"],
  },
  {
    platform: "TikTok",
    domains: ["tiktok.com"],
    canonicalDomain: "tiktok.com",
    inferredTitle: "Video TikTok",
    inferredDescription: "Video pendek menarik dari kreator TikTok.",
    badgeColor: "#000000",
    suggestedTags: ["tiktok", "video", "tren"],
  },
  {
    platform: "Pinterest",
    domains: ["pinterest.", "pin.it"],
    canonicalDomain: "pinterest.com",
    inferredTitle: "Ide Pinterest",
    inferredDescription: "Inspirasi desain, estetika, dan proyek DIY.",
    badgeColor: "#BD081C",
    suggestedTags: ["pinterest", "desain", "ide"],
  },
  {
    platform: "X",
    domains: ["twitter.com", "x.com", "t.co"],
    canonicalDomain: "x.com",
    inferredTitle: "Thread di X",
    inferredDescription: "Wawasan, diskusi, atau utas opini dari X.",
    badgeColor: "#14171A",
    suggestedTags: ["x", "utas", "wawasan"],
  },
  {
    platform: "YouTube",
    domains: ["youtube.com", "youtu.be"],
    canonicalDomain: "youtube.com",
    inferredTitle: "Video YouTube",
    inferredDescription: "Video edukasi, tutorial, atau dokumenter.",
    badgeColor: "#FF0000",
    suggestedTags: ["youtube", "tutorial", "video"],
  },
  {
    platform: "GitHub",
    domains: ["github.com", "github.io"],
    canonicalDomain: "github.com",
    inferredTitle: "Repositori GitHub",
    inferredDescription: "Kode sumber, repositori, atau dokumentasi proyek di GitHub.",
    badgeColor: "#181717",
    suggestedTags: ["github", "kode", "referensi"],
  },
  {
    platform: "Facebook",
    domains: ["facebook.com", "fb.watch", "fb.com"],
    canonicalDomain: "facebook.com",
    inferredTitle: "Postingan Facebook",
    inferredDescription: "Postingan, video, atau artikel dari Facebook.",
    badgeColor: "#1877F2",
    suggestedTags: ["facebook", "sosial"],
  },
  {
    platform: "LinkedIn",
    domains: ["linkedin.com", "lnkd.in"],
    canonicalDomain: "linkedin.com",
    inferredTitle: "Postingan LinkedIn",
    inferredDescription: "Wawasan karier, industri, atau artikel profesional dari LinkedIn.",
    badgeColor: "#0A66C2",
    suggestedTags: ["linkedin", "karier", "artikel"],
  },
  {
    platform: "Reddit",
    domains: ["reddit.com", "redd.it"],
    canonicalDomain: "reddit.com",
    inferredTitle: "Diskusi Reddit",
    inferredDescription: "Utas diskusi dan tanya jawab komunitas di Reddit.",
    badgeColor: "#FF4500",
    suggestedTags: ["reddit", "diskusi"],
  },
  {
    platform: "Medium",
    domains: ["medium.com"],
    canonicalDomain: "medium.com",
    inferredTitle: "Artikel Medium",
    inferredDescription: "Artikel mendalam dan tulisan dari kreator di Medium.",
    badgeColor: "#000000",
    suggestedTags: ["medium", "artikel", "bacaan"],
  },
  {
    platform: "Figma",
    domains: ["figma.com"],
    canonicalDomain: "figma.com",
    inferredTitle: "Desain Figma",
    inferredDescription: "File desain UI/UX atau prototipe di Figma.",
    badgeColor: "#1E1E1E",
    suggestedTags: ["figma", "desain", "uiux"],
  },
  {
    platform: "Notion",
    domains: ["notion.so", "notion.site"],
    canonicalDomain: "notion.so",
    inferredTitle: "Halaman Notion",
    inferredDescription: "Catatan, template, atau dokumen di Notion.",
    badgeColor: "#000000",
    suggestedTags: ["notion", "catatan", "referensi"],
  },
  {
    platform: "Spotify",
    domains: ["spotify.com", "spotify.link"],
    canonicalDomain: "spotify.com",
    inferredTitle: "Audio Spotify",
    inferredDescription: "Lagu, playlist, atau podcast di Spotify.",
    badgeColor: "#1DB954",
    suggestedTags: ["spotify", "musik", "podcast"],
  },
  {
    platform: "Dribbble",
    domains: ["dribbble.com"],
    canonicalDomain: "dribbble.com",
    inferredTitle: "Inspirasi Dribbble",
    inferredDescription: "Karya desain visual dan UI/UX dari Dribbble.",
    badgeColor: "#EA4C89",
    suggestedTags: ["dribbble", "desain", "inspirasi"],
  },
  {
    platform: "Behance",
    domains: ["behance.net"],
    canonicalDomain: "behance.net",
    inferredTitle: "Portofolio Behance",
    inferredDescription: "Studi kasus dan portofolio kreatif di Behance.",
    badgeColor: "#1769FF",
    suggestedTags: ["behance", "desain", "portofolio"],
  },
  {
    platform: "Shopee",
    domains: ["shopee.", "shp.ee"],
    canonicalDomain: "shopee.co.id",
    inferredTitle: "Produk Shopee",
    inferredDescription: "Produk atau daftar belanja yang disimpan dari Shopee.",
    badgeColor: "#EE4D2D",
    suggestedTags: ["shopee", "belanja"],
  },
  {
    platform: "Tokopedia",
    domains: ["tokopedia.com", "tokopedia.link"],
    canonicalDomain: "tokopedia.com",
    inferredTitle: "Produk Tokopedia",
    inferredDescription: "Produk atau daftar belanja yang disimpan dari Tokopedia.",
    badgeColor: "#42B549",
    suggestedTags: ["tokopedia", "belanja"],
  },
  {
    platform: "Google Drive",
    domains: ["drive.google.com", "docs.google.com"],
    canonicalDomain: "drive.google.com",
    inferredTitle: "Dokumen Google Drive",
    inferredDescription: "Berkas atau dokumen yang disimpan dari Google Drive.",
    badgeColor: "#4285F4",
    suggestedTags: ["gdrive", "dokumen"],
  },
  {
    platform: "Canva",
    domains: ["canva.com"],
    canonicalDomain: "canva.com",
    inferredTitle: "Desain Canva",
    inferredDescription: "Template atau desain grafis dari Canva.",
    badgeColor: "#00C4CC",
    suggestedTags: ["canva", "desain"],
  },
  {
    platform: "Telegram",
    domains: ["t.me", "telegram.me"],
    canonicalDomain: "t.me",
    inferredTitle: "Postingan Telegram",
    inferredDescription: "Pesan, kanal, atau tautan dari Telegram.",
    badgeColor: "#26A5E4",
    suggestedTags: ["telegram", "diskusi"],
  },
  {
    platform: "Discord",
    domains: ["discord.com", "discord.gg"],
    canonicalDomain: "discord.com",
    inferredTitle: "Tautan Discord",
    inferredDescription: "Komunitas atau pesan dari Discord.",
    badgeColor: "#5865F2",
    suggestedTags: ["discord", "komunitas"],
  },
  {
    platform: "Substack",
    domains: ["substack.com"],
    canonicalDomain: "substack.com",
    inferredTitle: "Newsletter Substack",
    inferredDescription: "Artikel dan buletin bacaan dari Substack.",
    badgeColor: "#FF6719",
    suggestedTags: ["substack", "bacaan"],
  },
  {
    platform: "Wikipedia",
    domains: ["wikipedia.org"],
    canonicalDomain: "wikipedia.org",
    inferredTitle: "Artikel Wikipedia",
    inferredDescription: "Referensi ensiklopedia dari Wikipedia.",
    badgeColor: "#000000",
    suggestedTags: ["wikipedia", "referensi"],
  },
];

function matchesDomainPattern(domain: string, pattern: string): boolean {
  if (pattern.endsWith(".")) {
    // Prefix/country-TLD domain like "pinterest." or "shopee."
    return domain.startsWith(pattern) || domain.includes(`.${pattern}`);
  }
  return domain === pattern || domain.endsWith(`.${pattern}`);
}

export function parseUrlMetadata(url: string): ParsedMetadata {
  const normalized = normalizeUrl(url);
  const domain = extractDomain(normalized).toLowerCase();

  const matchedRule = PLATFORM_RULES.find((rule) =>
    rule.domains.some((pattern) => matchesDomainPattern(domain, pattern))
  );

  if (matchedRule) {
    return {
      platform: matchedRule.platform,
      domain: matchedRule.canonicalDomain,
      inferredTitle: matchedRule.inferredTitle,
      inferredDescription: matchedRule.inferredDescription,
      badgeColor: matchedRule.badgeColor,
      suggestedTags: matchedRule.suggestedTags,
    };
  }

  let title = domain;
  try {
    const parsed = new URL(normalized);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length > 0) {
      const last = parts[parts.length - 1]
        .replace(/[-_]/g, " ")
        .replace(/\.[a-zA-Z0-9]+$/, "")
        .trim();
      if (last.length > 2) {
        title = last.charAt(0).toUpperCase() + last.slice(1);
      }
    }
  } catch {
    // ignore URL fallback parsing failure
  }

  return {
    platform: "Web",
    domain,
    inferredTitle: title,
    inferredDescription: `Tautan artikel dan referensi dari ${domain}`,
    badgeColor: "#2563EB",
    suggestedTags: ["referensi", "bacaan"],
  };
}

export function resolveItemPlatform(source?: string, url?: string): string {
  if (source && source.trim() && source.trim() !== "Web") {
    return source.trim();
  }
  if (url && url.trim()) {
    return parseUrlMetadata(url).platform;
  }
  return "Web";
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(normalizeUrl(url));
    const host = parsed.hostname.toLowerCase();
    if (isHostnameMatch(host, "youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id || null;
    }
    if (
      isHostnameMatch(host, "youtube.com") ||
      isHostnameMatch(host, "youtube-nocookie.com")
    ) {
      const v = parsed.searchParams.get("v");
      if (v) return v;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0])) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function extractXStatusParts(
  url: string
): { user: string; id: string } | null {
  try {
    const parsed = new URL(normalizeUrl(url));
    const host = parsed.hostname.toLowerCase();
    if (!isHostnameMatch(host, "x.com") && !isHostnameMatch(host, "twitter.com")) {
      return null;
    }
    const match = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
    if (!match) return null;
    return { user: match[1], id: match[2] };
  } catch {
    return null;
  }
}

export function cleanInstagramUrlForFetch(url: string): string {
  try {
    const parsed = new URL(url);
    if (isHostnameMatch(parsed.hostname, "instagram.com")) {
      parsed.searchParams.delete("igsh");
      parsed.searchParams.delete("igshid");
      parsed.searchParams.delete("utm_source");
      parsed.searchParams.delete("utm_medium");
      parsed.searchParams.delete("utm_campaign");
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export function formatDateRelative(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffDay > 30) {
    const d = new Date(timestamp);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
  if (diffDay > 0) return `${diffDay} hari lalu`;
  if (diffHour > 0) return `${diffHour} jam lalu`;
  if (diffMin > 0) return `${diffMin} menit lalu`;
  return "Baru saja";
}

/**
 * Formats a timestamp into Indonesian date & time matching the design reference, e.g.:
 * "09 Nov 2026, 12.08"
 */
export function formatItemDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const day = String(date.getDate()).padStart(2, "0");
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hours}.${minutes}`;
}

/**
 * Strips http/https and www for clean button URL label matching reference, e.g.:
 * "vt.tiktok.com/ZSpAvdyTJ"
 */
export function formatDisplayUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  try {
    const clean = rawUrl
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "");
    if (clean.length > 34) {
      return clean.slice(0, 31) + "...";
    }
    return clean;
  } catch {
    return rawUrl;
  }
}
