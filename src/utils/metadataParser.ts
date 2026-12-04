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

export interface FetchedLinkMetadata extends ParsedMetadata {
  normalizedUrl: string;
  title: string;
  description: string;
  author?: string;
  image?: string;
  fetchedFromRemote: boolean;
  notice?: string;
}

const GENERIC_BLOCKED_TITLES = [
  /^instagram$/i,
  /^log\s*in\s*[•·|-]\s*instagram$/i,
  /^login\s*[•·|-]\s*instagram$/i,
  /^tiktok\s*-\s*make your day$/i,
  /^just a moment\.{0,3}$/i,
  /^attention required/i,
  /^access denied$/i,
  /^403 forbidden$/i,
  /^404 not found$/i,
  /^page not found$/i,
  /^robot or human\??$/i,
  /^verify you are human/i,
  /^sign in to x$/i,
  /^x\.\s*it['’]s what['’]s happening/i,
];

export function isImageUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/")
  );
}

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }

  // Block private IPv4 ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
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
  if (/^https?:\/\//i.test(extracted)) return extracted;
  return `https://${extracted}`;
}

export function isFetchableUrl(rawInput: string): boolean {
  const candidate = normalizeUrl(rawInput);
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname;
    return host.includes(".") && !host.endsWith(".") && host.length >= 4;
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

export function decodeHtmlEntities(input: string): string {
  if (!input) return "";
  return input
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      if (code === 10 || code === 13) return "\n";
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      if (code === 10 || code === 13) return "\n";
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _;
    })
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "…")
    .replace(/&bull;/gi, "•");
}

export function stripTagsAndCollapse(text: string): string {
  return decodeHtmlEntities(text).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Strips raw social media platform wrappers such as Instagram's engagement metadata:
 * e.g. "90 likes, 5 comments - username pada November 12, 2026: \"Caption...\"."
 * or "1,200 likes, 40 comments - username: \"Caption...\""
 * or "username on Instagram: \"Caption...\""
 */
export function stripSocialPlatformWrappers(text: string): { cleaned: string; author?: string } {
  if (!text) return { cleaned: "" };
  let s = text.trim();
  let author: string | undefined;

  // Pattern 1: `90 likes, 5 comments - username on/pada date: "Caption..."`
  // Matches both Indonesian & English headers, allowing spaces and symbols in display names
  const engagementMatch = s.match(
    /^[\d.,KMkm]+\s*(?:likes?|suka)(?:\s*,\s*[\d.,KMkm]+\s*(?:comments?|komentar))?\s*-\s*([^:]+?)(?:\s+(?:on|pada|pada tanggal)\s+[^:]+?)?:\s*["“]?([\s\S]*)$/i
  );

  if (engagementMatch) {
    author = engagementMatch[1].trim();
    s = engagementMatch[2] || "";
  } else {
    // Pattern 2: `[Display Name] on/di [Platform]: "Caption..."`
    const creatorOnPlatform = s.match(
      /^([^"\n\r]+?)\s+(?:on|di)\s+(?:Instagram|Threads|TikTok|Facebook|Twitter|X):\s*["“]?([\s\S]*)$/i
    );
    if (creatorOnPlatform) {
      author = creatorOnPlatform[1].trim();
      s = creatorOnPlatform[2] || "";
    }
  }

  // Strip trailing quotation marks and trailing punctuation like `".`, `."`, `"`, `”`
  s = s.replace(/["”']\s*\.?\s*$/, "").trim();

  // Strip leading quotation marks if still present
  s = s.replace(/^["“']\s*/, "").trim();

  return { cleaned: s, author };
}

/**
 * Intelligently restores paragraph and line breaks for captions where social media platforms
 * (like Instagram meta tags or web scrapers) have squashed all newlines into single spaces.
 */
export function restorePostFormatting(rawText: string): string {
  if (!rawText) return "";
  let text = rawText.trim();

  // 1. Separate trailing hashtags into their own paragraph block at the end
  text = text.replace(
    /([^\n])(\s+#[a-zA-Z0-9_\u0080-\uffff]+(?:\s+#[a-zA-Z0-9_\u0080-\uffff]+)*\s*$)/g,
    "$1\n\n$2"
  );

  // 2. Break bullet points: each bullet symbol (•, ·, ⁃, ▪, ▫, ✦, ✧, ★) onto its own line
  text = text.replace(/([^\n])\s*([•·⁃▪▫✦✧★]\s*)/gu, "$1\n$2");
  // Dashed bullets: "- [Word]" when preceded by text
  text = text.replace(/([^\n])\s+(-\s+[A-Za-z0-9])/g, "$1\n$2");

  // 3. Section headers that precede bullet or numbered lists
  text = text.replace(
    /([^\n])\s*(Cara\s+daftar:|Syarat\s*(?:dan\s*ketentuan)?:|Benefit\s*(?:member)?:|Ketentuan:|Timeline:|Jadwal:|Hadiah:|Kategori:|Biaya\s*(?:pendaftaran)?:|HTM:|Persyaratan:|Kualifikasi:)\s*/gi,
    "$1\n\n$2\n"
  );

  // 3b. Key info sentences starting with phrases like "Terbuka untuk umum:"
  text = text.replace(/([.!?])\s*(Terbuka\s+untuk\s+umum:)\s*/gi, "$1\n\n$2 ");

  // 4. Numbered lists: "1. ", "2. ", etc.
  text = text.replace(/([^\n])\s+(\d+[\.\)]\s+)/g, "$1\n$2");

  // 5. Schedule date emojis (break into new paragraph if after list or paragraph)
  text = text.replace(/([^\n])\s*((?:🗓|📅)\uFE0F?\s*)/gu, "$1\n\n$2");

  // 5b. Detail emojis (guidebook, location, time, link, etc.) onto their own line
  text = text.replace(
    /([^\n])\s*((?:⏰|📍|📖|🔗|☎|📧|📌|💡|🚀|🏆|🎁|✨|⚠️|🚨)\uFE0F?\s*)/gu,
    "$1\n$2"
  );

  // 6. Contact persons (Narahubung / CP):
  text = text.replace(
    /([^\n])\s*(Narahubung:|Contact\s*Person:|CP:|Info\s*lebih\s*lanjut:)\s*/gi,
    "$1\n\n$2\n"
  );
  // Individual contacts: e.g. "085293841911 Indra: 082198482273" -> "085293841911\nIndra: 082198482273"
  text = text.replace(
    /([\d\s\-\+]{8,16})\s+([A-Za-z\s]{3,20}:\s*[\d\s\-\+]+)/g,
    "$1\n$2"
  );

  // 7. Footnotes with asterisk: e.g. "*Merch berbayar..."
  text = text.replace(/([^\n])\s*(\*[A-Za-z])/g, "$1\n\n$2");

  // 8. Break into new paragraphs before prominent section-starting emojis when preceded by punctuation (. ! ?)
  text = text.replace(
    /([.!?])\s+((?:⚡|🏆|🎁|🚀|📌|💡|🎬|🎟|🍕|🏨|✈|📸|⚠️|🚨|✨|🔥|👉|🔔|✅|❌|ℹ|📢|🎯|💎|🌟|💰|📱|💻|🎓|🙌|🤝)\uFE0F?\s*)/gu,
    "$1\n\n$2"
  );

  // 8b. Paragraph breaks before prominent benefit/gift emojis followed by capital letter
  text = text.replace(
    /([^\n])\s+([🎁🏆⚡📌💡]\s+[A-Z])/gu,
    "$1\n\n$2"
  );

  // 9. Hook question break: "kamu? 👀 ⚡️" -> "kamu? 👀\n\n⚡️"
  text = text.replace(
    /(\?\s*[\p{Extended_Pictographic}]*)\s+([⚡🏆🎁🚀📌💡🎬✨🔥👉])/gu,
    "$1\n\n$2"
  );

  // 10. Break before questions or CTAs like "Siap buktiin...", "Yuk...", "Daftar sekarang..."
  text = text.replace(
    /(!)\s+(Siap\b|Yuk\b|Jangan\b|Catat\b|Daftar\b|Klik\b|Cek\b|Info\b)/gi,
    "$1\n\n$2"
  );

  // 11. Break before registration links: "Daftar sekarang di bit.ly..."
  text = text.replace(
    /([^\n])\s+(Daftar sekarang di\b|Link pendaftaran:\b|Registrasi di\b)/gi,
    "$1\n$2"
  );

  // 12. Break after registration URLs with emoji: "bit.ly/gapbnov 🚀 Build AI..." -> "bit.ly/gapbnov 🚀\n\nBuild AI..."
  text = text.replace(
    /(https?:\/\/[^\s]+|bit\.ly\/[^\s]+)(\s*[\p{Extended_Pictographic}]*)\s+([A-Z])/gu,
    "$1$2\n\n$3"
  );

  // 13. Clean up multiple spaces and excessive newlines (max 2 consecutive newlines)
  text = text
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  return text.trim();
}

/**
 * Preserves the original formatting of descriptions (line breaks, paragraphs, bullet points, spacing)
 * as seen in the original social media post, while stripping HTML tags and decoding entities.
 */
export function preserveFormattingDescription(text: string): string {
  if (!text) return "";
  let result = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n");

  result = decodeHtmlEntities(result);
  result = result.replace(/<[^>]+>/g, "");
  result = result.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 1. Strip social media wrapper (e.g. "90 likes, 5 comments - username on date: "...")
  const stripped = stripSocialPlatformWrappers(result);
  result = stripped.cleaned;

  // 2. Restore natural line breaks & paragraphs if platform flattened them into one continuous block
  result = restorePostFormatting(result);

  // 3. Trim trailing spaces per line, keep non-empty newlines
  const lines = result.split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim());
  result = lines.join("\n");
  // Limit to at most 2 consecutive empty lines
  result = result.replace(/\n{3,}/g, "\n\n");
  return result.trim();
}

/**
 * Extracts hashtags from caption text.
 */
export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#([a-zA-Z0-9_\u0080-\uffff]+)/g);
  if (!matches) return [];
  const tags = matches
    .map((m) => m.slice(1).toLowerCase().trim())
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t));
  return Array.from(new Set(tags)).slice(0, 6);
}

/**
 * Accurately separates Title and Description:
 * - Title: Concise headline/hook (without trailing hashtags, ~70 chars max, cleanly cut).
 * - Description: Full post content with original formatting, line breaks, and emojis preserved.
 */
export function extractSmartTitleAndDescription(
  rawCaption: string,
  author?: string,
  platform?: SupportedPlatform
): { title: string; description: string; tags: string[] } {
  const fullDesc = preserveFormattingDescription(rawCaption);
  const tags = extractHashtags(rawCaption);

  if (!fullDesc) {
    return {
      title: author ? `Postingan dari ${author}` : "Simpanan Baru",
      description: "",
      tags,
    };
  }

  // Get the first non-empty line as candidate for title
  const lines = fullDesc.split("\n").map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] || "";

  // Strip trailing hashtags from first line so title remains clean
  const cleanFirstLine = firstLine
    .replace(/(\s*#[a-zA-Z0-9_\u0080-\uffff]+)+$/g, "")
    .trim();

  let title = cleanFirstLine || firstLine || (author ? `Postingan dari ${author}` : "Simpanan Baru");

  // If candidate is too long, cut gracefully at sentence punctuation or word boundary
  if (title.length > 75) {
    const sentenceMatch = title.match(/^(.{20,75}?[.!?])(?:\s|$)/);
    if (sentenceMatch) {
      title = sentenceMatch[1].trim();
    } else {
      const cut = title.slice(0, 72);
      const lastSpace = cut.lastIndexOf(" ");
      if (lastSpace > 25) {
        title = cut.slice(0, lastSpace).trim() + "...";
      } else {
        title = cut.trim() + "...";
      }
    }
  }

  return {
    title,
    description: fullDesc,
    tags,
  };
}

export function isGenericBlockedTitle(title?: string | null): boolean {
  if (!title) return true;
  const cleaned = title.trim();
  if (!cleaned) return true;
  return GENERIC_BLOCKED_TITLES.some((re) => re.test(cleaned));
}

export function resolveImageUrl(
  rawImg: string | undefined | null,
  baseUrl: string
): string | undefined {
  if (!rawImg) return undefined;
  const decoded = decodeHtmlEntities(rawImg).trim();
  if (!decoded || decoded.startsWith("data:")) return undefined;
  try {
    const resolved = new URL(decoded, baseUrl).toString();
    if (resolved.startsWith("https://") || resolved.startsWith("http://")) {
      return resolved;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function extractHtmlMetadata(
  html: string,
  baseUrl: string
): { title?: string; description?: string; image?: string; author?: string } {
  if (!html) return {};

  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  const metaMap = new Map<string, string>();

  for (const tag of metaTags) {
    const keyMatch = tag.match(/\b(?:property|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const valMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const key = (keyMatch?.[1] || keyMatch?.[2] || keyMatch?.[3] || "").toLowerCase().trim();
    const val = (valMatch?.[1] ?? valMatch?.[2] ?? "").trim();
    if (key && val && !metaMap.has(key)) {
      metaMap.set(key, val);
    }
  }

  let rawTitle =
    metaMap.get("og:title") ||
    metaMap.get("twitter:title") ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ||
    "";

  let rawDesc =
    metaMap.get("og:description") ||
    metaMap.get("twitter:description") ||
    metaMap.get("description") ||
    "";

  let rawAuthor =
    metaMap.get("author") ||
    metaMap.get("article:author") ||
    metaMap.get("twitter:creator") ||
    "";

  // Check schema.org JSON-LD (Instagram, news, blogs, articles)
  const ldJsonMatches = html.match(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  if (ldJsonMatches) {
    for (const match of ldJsonMatches) {
      const scriptContent = match.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)?.[1];
      if (scriptContent) {
        try {
          const json = JSON.parse(scriptContent);
          const candidates = Array.isArray(json) ? json : [json];
          for (const item of candidates) {
            if (item?.articleBody && typeof item.articleBody === "string") {
              rawDesc = item.articleBody;
            }
            if (item?.headline && typeof item.headline === "string" && !rawTitle) {
              rawTitle = item.headline;
            }
            if (item?.author?.name && typeof item.author.name === "string" && !rawAuthor) {
              rawAuthor = item.author.name;
            }
          }
        } catch {
          // ignore JSON parse error
        }
      }
    }
  }

  let rawImage =
    metaMap.get("og:image:secure_url") ||
    metaMap.get("og:image") ||
    metaMap.get("og:image:url") ||
    metaMap.get("twitter:image:src") ||
    metaMap.get("twitter:image") ||
    "";

  if (!rawImage) {
    const linkImg = html.match(
      /<link\b[^>]*\brel\s*=\s*["']image_src["'][^>]*\bhref\s*=\s*["']([^"']+)["']/i
    );
    if (linkImg?.[1]) rawImage = linkImg[1];
  }

  const title = stripTagsAndCollapse(rawTitle);
  const description = preserveFormattingDescription(rawDesc);
  const image = resolveImageUrl(rawImage, baseUrl);
  const author = rawAuthor ? stripTagsAndCollapse(rawAuthor) : undefined;

  return {
    title: !isGenericBlockedTitle(title) ? title : undefined,
    description: description || undefined,
    image,
    author,
  };
}

export function cleanPlatformMetadata(
  platform: SupportedPlatform,
  raw: { title?: string; description?: string; image?: string; author?: string; tags?: string[] }
): { title?: string; description?: string; image?: string; author?: string; tags?: string[] } {
  let title = raw.title?.trim();
  const rawDescStripped = raw.description ? stripSocialPlatformWrappers(raw.description) : undefined;
  let description = raw.description ? preserveFormattingDescription(raw.description) : undefined;
  const image = raw.image?.trim();
  let author = raw.author?.trim() || rawDescStripped?.author;
  let tags = raw.tags ? [...raw.tags] : [];

  if (platform === "Instagram") {
    // 1. Process description (strip Instagram engagement wrapper & format)
    if (description) {
      const stripped = stripSocialPlatformWrappers(description);
      if (stripped.author && !author) {
        author = stripped.author;
      }
      const smart = extractSmartTitleAndDescription(stripped.cleaned, author, "Instagram");
      description = smart.description;
      if (!title || isGenericBlockedTitle(title) || title === "Instagram Reel / Post") {
        title = smart.title;
      }
      if (smart.tags.length > 0) {
        tags = Array.from(new Set([...tags, ...smart.tags]));
      }
    }

    // 2. Process title if title was contaminated with Instagram wrapper
    if (title) {
      const strippedTitle = stripSocialPlatformWrappers(title);
      if (strippedTitle.author && !author) {
        author = strippedTitle.author;
      }
      if (strippedTitle.cleaned !== title) {
        const smart = extractSmartTitleAndDescription(strippedTitle.cleaned, author, "Instagram");
        title = smart.title;
        if (!description || description.length < smart.description.length) {
          description = smart.description;
        }
      }
    }
  }

  if (platform === "TikTok" && description) {
    const smart = extractSmartTitleAndDescription(description, author, "TikTok");
    if (!title || isGenericBlockedTitle(title) || title === "Video TikTok") {
      title = smart.title;
    }
    description = smart.description;
    if (smart.tags.length > 0) {
      tags = Array.from(new Set([...tags, ...smart.tags]));
    }
  }

  return {
    title: title && !isGenericBlockedTitle(title) ? title : undefined,
    description: description || undefined,
    image,
    author,
    tags: tags.length > 0 ? tags : undefined,
  };
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(normalizeUrl(url));
    const host = parsed.hostname.toLowerCase();
    if (host.includes("youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id || null;
    }
    if (host.includes("youtube.com")) {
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
    if (!host.includes("x.com") && !host.includes("twitter.com")) return null;
    const match = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
    if (!match) return null;
    return { user: match[1], id: match[2] };
  } catch {
    return null;
  }
}

function cleanInstagramUrlForFetch(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("instagram.com")) {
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

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 7000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 8000
): Promise<{ text: string; finalUrl: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers,
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    return { text: text.slice(0, 1_500_000), finalUrl: res.url || url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPlatformSpecificMetadata(
  targetUrl: string,
  platform: SupportedPlatform
): Promise<{
  title?: string;
  description?: string;
  image?: string;
  author?: string;
  tags?: string[];
  finalUrl?: string;
}> {
  if (platform === "YouTube") {
    const videoId = extractYouTubeVideoId(targetUrl);
    const oembed = await fetchJsonWithTimeout<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(`https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`);

    return {
      title: oembed?.title?.trim() || undefined,
      description: oembed?.author_name
        ? `Video YouTube oleh ${oembed.author_name}`
        : undefined,
      author: oembed?.author_name,
      image:
        oembed?.thumbnail_url ||
        (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined),
    };
  }

  if (platform === "X") {
    const parts = extractXStatusParts(targetUrl);
    if (parts) {
      const fx = await fetchJsonWithTimeout<{
        tweet?: {
          text?: string;
          author?: { name?: string; screen_name?: string; avatar_url?: string };
          media?: {
            photos?: { url?: string }[];
            videos?: { thumbnail_url?: string }[];
          };
        };
      }>(`https://api.fxtwitter.com/${parts.user}/status/${parts.id}`);

      if (fx?.tweet) {
        const text = fx.tweet.text?.trim() || "";
        const authorName = fx.tweet.author?.name
          ? `${fx.tweet.author.name} (@${fx.tweet.author.screen_name || parts.user})`
          : `@${parts.user}`;
        const smart = extractSmartTitleAndDescription(text, authorName, "X");
        const image =
          fx.tweet.media?.photos?.[0]?.url ||
          fx.tweet.media?.videos?.[0]?.thumbnail_url ||
          fx.tweet.author?.avatar_url;

        return {
          title: smart.title,
          description: smart.description,
          author: authorName,
          image,
          tags: smart.tags,
        };
      }
    }
  }

  if (platform === "TikTok") {
    const oembed = await fetchJsonWithTimeout<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(`https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`);

    if (oembed && (oembed.title || oembed.thumbnail_url || oembed.author_name)) {
      const smart = extractSmartTitleAndDescription(
        oembed.title || "",
        oembed.author_name,
        "TikTok"
      );
      return {
        title: smart.title,
        description: smart.description,
        author: oembed.author_name,
        image: oembed.thumbnail_url,
        tags: smart.tags,
      };
    }
  }

  return {};
}

async function fetchMicrolinkMetadata(
  targetUrl: string
): Promise<{ title?: string; description?: string; image?: string; author?: string }> {
  const json = await fetchJsonWithTimeout<{
    status?: string;
    data?: {
      title?: string;
      description?: string;
      author?: string;
      image?: { url?: string } | null;
      logo?: { url?: string } | null;
    };
  }>(`https://api.microlink.io?url=${encodeURIComponent(targetUrl)}`, 8000);

  if (json?.status !== "success" || !json.data) return {};
  const title = json.data.title?.trim();
  return {
    title: title && !isGenericBlockedTitle(title) ? title : undefined,
    description: json.data.description ? preserveFormattingDescription(json.data.description) : undefined,
    author: json.data.author?.trim(),
    image: json.data.image?.url || json.data.logo?.url || undefined,
  };
}

/**
 * Direct server/native HTML & platform extraction (no CORS restrictions).
 * Used by both `app/api/metadata+api.ts` on web and native React Native clients.
 */
export async function extractDirectMetadata(
  rawUrl: string
): Promise<{
  normalizedUrl: string;
  platform: SupportedPlatform;
  title?: string;
  description?: string;
  author?: string;
  image?: string;
  tags?: string[];
}> {
  const normalizedUrl = cleanInstagramUrlForFetch(normalizeUrl(rawUrl));
  const base = parseUrlMetadata(normalizedUrl);

  const platformResult = await fetchPlatformSpecificMetadata(
    normalizedUrl,
    base.platform
  );

  // If platform oEmbed/API already provided title, description, and image, return immediately
  if (platformResult.title && platformResult.description && platformResult.image) {
    return {
      normalizedUrl,
      platform: base.platform,
      ...cleanPlatformMetadata(base.platform, platformResult),
    };
  }

  const uaList =
    base.platform === "Instagram"
      ? [
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          "WhatsApp/2.23.20.0",
        ]
      : [
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        ];

  let htmlMeta: { title?: string; description?: string; image?: string; author?: string } = {};
  let resolvedUrl = normalizedUrl;

  for (const ua of uaList) {
    const res = await fetchTextWithTimeout(normalizedUrl, {
      "User-Agent": ua,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    });
    if (!res) continue;
    resolvedUrl = res.finalUrl || resolvedUrl;
    const parsed = extractHtmlMetadata(res.text, resolvedUrl);
    htmlMeta = {
      title: htmlMeta.title || parsed.title,
      description: htmlMeta.description || parsed.description,
      image: htmlMeta.image || parsed.image,
      author: htmlMeta.author || parsed.author,
    };

    // For short links (e.g. vt.tiktok.com, pin.it), retry platform oEmbed with resolved URL
    if (
      resolvedUrl !== normalizedUrl &&
      base.platform === "TikTok" &&
      (!platformResult.title || !platformResult.image)
    ) {
      const resolvedTikTok = await fetchPlatformSpecificMetadata(resolvedUrl, "TikTok");
      if (resolvedTikTok.title) platformResult.title = resolvedTikTok.title;
      if (resolvedTikTok.description) platformResult.description = resolvedTikTok.description;
      if (resolvedTikTok.image) platformResult.image = resolvedTikTok.image;
      if (resolvedTikTok.author) platformResult.author = resolvedTikTok.author;
      if (resolvedTikTok.tags) platformResult.tags = resolvedTikTok.tags;
    }

    if (htmlMeta.title && htmlMeta.image) break;
  }

  const merged = cleanPlatformMetadata(base.platform, {
    title: platformResult.title || htmlMeta.title,
    description: platformResult.description || htmlMeta.description,
    image: platformResult.image || htmlMeta.image,
    author: platformResult.author || htmlMeta.author,
    tags: platformResult.tags,
  });

  if (!merged.title && !merged.image && !merged.description) {
    const microlink = await fetchMicrolinkMetadata(resolvedUrl);
    const cleanedMicrolink = cleanPlatformMetadata(base.platform, microlink);
    return {
      normalizedUrl: resolvedUrl,
      platform: base.platform,
      ...cleanedMicrolink,
    };
  }

  return {
    normalizedUrl: resolvedUrl,
    platform: base.platform,
    ...merged,
  };
}

/**
 * Client-side automatic metadata & thumbnail fetcher.
 * Works across Expo Web (via local `/api/metadata` + CORS-enabled oEmbed/Microlink)
 * and Expo Native (direct fetch + oEmbed + Microlink).
 */
export async function fetchUrlMetadata(rawUrl: string): Promise<FetchedLinkMetadata> {
  const normalizedUrl = normalizeUrl(rawUrl);
  const fallback = parseUrlMetadata(normalizedUrl);
  const isBrowser = typeof document !== "undefined";

  let remote: {
    title?: string;
    description?: string;
    author?: string;
    image?: string;
    tags?: string[];
    normalizedUrl?: string;
  } = {};

  if (isBrowser) {
    // 1. Try CORS-safe direct platform APIs first (fast & works even without server)
    const directPlatform = await fetchPlatformSpecificMetadata(
      normalizedUrl,
      fallback.platform
    );
    remote = { ...directPlatform };

    // 2. If missing image/title/description, query Expo Router API route `/api/metadata`
    if (!remote.title || !remote.description || !remote.image) {
      const apiRes = await fetchJsonWithTimeout<{
        title?: string;
        description?: string;
        author?: string;
        image?: string;
        tags?: string[];
        normalizedUrl?: string;
      }>(`/api/metadata?url=${encodeURIComponent(normalizedUrl)}`, 9000);

      if (apiRes) {
        remote = {
          normalizedUrl: apiRes.normalizedUrl || remote.normalizedUrl,
          title: remote.title || apiRes.title,
          description: remote.description || apiRes.description,
          author: remote.author || apiRes.author,
          image: remote.image || apiRes.image,
          tags: remote.tags || apiRes.tags,
        };
      }
    }

    // 3. Final web fallback: Microlink (CORS-enabled)
    if (!remote.title || !remote.image) {
      const microlink = await fetchMicrolinkMetadata(normalizedUrl);
      remote = {
        ...remote,
        title: remote.title || microlink.title,
        description: remote.description || microlink.description,
        author: remote.author || microlink.author,
        image: remote.image || microlink.image,
      };
    }
  } else {
    // Native (Android/iOS): no CORS restrictions, run direct extraction
    remote = await extractDirectMetadata(normalizedUrl);
  }

  const cleaned = cleanPlatformMetadata(fallback.platform, remote);
  const fetchedFromRemote = Boolean(
    cleaned.title || cleaned.description || cleaned.image
  );

  let notice: string | undefined;
  if (!fetchedFromRemote && fallback.platform === "Instagram") {
    notice =
      "Instagram membatasi pratinjau otomatis tanpa login untuk link ini. Kamu tetap bisa edit judul, deskripsi, atau URL thumbnail di bawah.";
  } else if (!fetchedFromRemote) {
    notice =
      "Pratinjau otomatis tidak tersedia dari situs tujuan. Judul dan deskripsi bawaan digunakan.";
  }

  const mergedTags = Array.from(
    new Set([...(cleaned.tags || []), ...fallback.suggestedTags])
  );

  return {
    ...fallback,
    normalizedUrl: remote.normalizedUrl || normalizedUrl,
    title: cleaned.title || fallback.inferredTitle,
    description: cleaned.description || fallback.inferredDescription,
    author: cleaned.author,
    image: isImageUrl(cleaned.image) ? cleaned.image : undefined,
    suggestedTags: mergedTags,
    fetchedFromRemote,
    notice,
  };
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
