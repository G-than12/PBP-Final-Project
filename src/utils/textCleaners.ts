import type { SupportedPlatform } from "./urlUtils";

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
export function stripSocialPlatformWrappers(
  text: string
): { cleaned: string; author?: string } {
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
  _platform?: SupportedPlatform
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

  let title =
    cleanFirstLine ||
    firstLine ||
    (author ? `Postingan dari ${author}` : "Simpanan Baru");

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
