import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isImageUrl,
  isPrivateOrBlockedHost,
  extractFirstUrl,
  normalizeUrl,
  isFetchableUrl,
  canonicalizeUrlForComparison,
  findDuplicateItemByUrl,
  extractDomain,
  parseUrlMetadata,
  resolveItemPlatform,
  decodeHtmlEntities,
  stripTagsAndCollapse,
  stripSocialPlatformWrappers,
  extractHashtags,
  extractSmartTitleAndDescription,
  isGenericBlockedTitle,
  resolveImageUrl,
  extractHtmlMetadata,
  cleanPlatformMetadata,
  extractYouTubeVideoId,
  extractXStatusParts,
  formatDateRelative,
  formatItemDateTime,
  formatDisplayUrl,
} from "../metadataParser";

describe("metadataParser", () => {
  describe("URL helpers", () => {
    it("extracts first URL from noisy share text", () => {
      const raw = "Cek resep ini ya! https://www.instagram.com/reel/abc123/?igsh=xyz! keren banget";
      assert.equal(extractFirstUrl(raw), "https://www.instagram.com/reel/abc123/?igsh=xyz");
    });

    it("normalizes URLs missing scheme", () => {
      assert.equal(normalizeUrl("instagram.com/reel/abc"), "https://instagram.com/reel/abc");
      assert.equal(normalizeUrl("http://example.com/a"), "http://example.com/a");
      assert.equal(normalizeUrl("   "), "");
    });

    it("validates fetchable HTTP/HTTPS URLs", () => {
      assert.equal(isFetchableUrl("https://reactnative.dev/docs"), true);
      assert.equal(isFetchableUrl("example.com/path"), true);
      assert.equal(isFetchableUrl("ftp://example.com/file"), false);
      assert.equal(isFetchableUrl("not a url"), false);
      assert.equal(isFetchableUrl("localhost"), false);
    });

    it("extracts domain without www prefix", () => {
      assert.equal(extractDomain("https://www.instagram.com/p/123"), "instagram.com");
      assert.equal(extractDomain("https://vt.tiktok.com/ZSpAvdyTJ"), "vt.tiktok.com");
    });

    it("validates image URL schemes and rejects SVG/private URLs", () => {
      assert.equal(isImageUrl("https://cdn.example.com/img.jpg"), true);
      assert.equal(isImageUrl("data:image/png;base64,AAA"), true);
      assert.equal(isImageUrl("data:image/svg+xml,<svg/>"), false);
      assert.equal(isImageUrl("http://127.0.0.1/a.png"), false);
      assert.equal(isImageUrl("javascript:alert(1)"), false);
      assert.equal(isImageUrl(null), false);
    });

    it("rejects credentials, non-standard ports, and lookalike social domains", () => {
      assert.equal(normalizeUrl("HTTPS://Example.COM/Path"), "https://Example.COM/Path");
      assert.equal(isFetchableUrl("https://user:pass@example.com/a"), false);
      assert.equal(isFetchableUrl("https://example.com:8443/a"), false);
      assert.equal(extractXStatusParts("https://evilx.com/user/status/123"), null);
      assert.equal(extractYouTubeVideoId("https://notyoutube.com/watch?v=abc"), null);
    });

    it("formats display URL cleanly with ellipsis when long", () => {
      assert.equal(formatDisplayUrl("https://www.tiktok.com/@user/video/1"), "tiktok.com/@user/video/1");
      assert.equal(
        formatDisplayUrl("https://www.example.com/very/long/path/that/exceeds/thirty-four-chars"),
        "example.com/very/long/path/that..."
      );
    });
  });

  describe("Platform detection", () => {
    it("recognizes major social and productivity platforms", () => {
      assert.equal(parseUrlMetadata("https://www.instagram.com/reel/xyz").platform, "Instagram");
      assert.equal(parseUrlMetadata("https://vt.tiktok.com/ZSpAvdyTJ").platform, "TikTok");
      assert.equal(parseUrlMetadata("https://www.threads.net/@user/post/1").platform, "Threads");
      assert.equal(parseUrlMetadata("https://x.com/dev/status/123").platform, "X");
      assert.equal(parseUrlMetadata("https://youtu.be/dQw4w9WgXcQ").platform, "YouTube");
      assert.equal(parseUrlMetadata("https://github.com/expo/expo").platform, "GitHub");
    });

    it("infers readable Web title from path slug for unknown domains", () => {
      const meta = parseUrlMetadata("https://blog.example.com/tips-belajar-typescript.html");
      assert.equal(meta.platform, "Web");
      assert.equal(meta.domain, "blog.example.com");
      assert.equal(meta.inferredTitle, "Tips belajar typescript");
    });

    it("resolves platform from explicit source or fallback URL", () => {
      assert.equal(resolveItemPlatform("Instagram", "https://example.com"), "Instagram");
      assert.equal(resolveItemPlatform("Web", "https://github.com/foo/bar"), "GitHub");
      assert.equal(resolveItemPlatform(undefined, undefined), "Web");
    });
  });

  describe("Text decoding & social wrapper cleaning", () => {
    it("decodes named, decimal, and hex HTML entities", () => {
      assert.equal(
        decodeHtmlEntities("Tom &amp; Jerry &#39;26&#39; &#x27;OK&#x27; &ndash; test"),
        "Tom & Jerry '26' 'OK' – test"
      );
    });

    it("strips HTML tags and collapses whitespace", () => {
      assert.equal(stripTagsAndCollapse("  <div>Halo   <b>Dunia</b></div>  "), "Halo Dunia");
    });

    it("strips Instagram engagement wrappers and extracts author", () => {
      const raw = '1,200 likes, 40 comments - masak.praktis pada November 12, 2026: "Resep tumis kilat 15 menit".';
      const res = stripSocialPlatformWrappers(raw);
      assert.equal(res.author, "masak.praktis");
      assert.equal(res.cleaned, "Resep tumis kilat 15 menit");
    });

    it("strips '[Author] on Platform:' wrappers", () => {
      const res = stripSocialPlatformWrappers('Budi on Threads: "Tips produktif pagi hari"');
      assert.equal(res.author, "Budi");
      assert.equal(res.cleaned, "Tips produktif pagi hari");
    });

    it("extracts unique non-numeric hashtags up to 6 items", () => {
      const tags = extractHashtags("Halo #Masakan #123 #resep #masakan #sehat #cepat #hemat #harian #enak");
      assert.deepEqual(tags, ["masakan", "resep", "sehat", "cepat", "hemat", "harian"]);
    });

    it("splits smart title & description and trims long titles gracefully", () => {
      const longCaption =
        "Panduan lengkap membangun aplikasi mobile modern dengan React Native dan Expo Router untuk pemula #coding #reactnative\n\nLangkah 1: Install Expo";
      const res = extractSmartTitleAndDescription(longCaption, "dev_id");
      assert.ok(res.title.length <= 75);
      assert.ok(res.title.endsWith("..."));
      assert.ok(res.description.includes("Langkah 1: Install Expo"));
      assert.deepEqual(res.tags, ["coding", "reactnative"]);
    });
  });

  describe("HTML & JSON-LD metadata extraction", () => {
    it("filters blocked generic titles", () => {
      assert.equal(isGenericBlockedTitle("Instagram"), true);
      assert.equal(isGenericBlockedTitle("Log in • Instagram"), true);
      assert.equal(isGenericBlockedTitle("Just a moment..."), true);
      assert.equal(isGenericBlockedTitle("Resep Nasi Goreng Kampung"), false);
    });

    it("resolves relative image URLs safely and rejects data URLs", () => {
      assert.equal(resolveImageUrl("/images/cover.jpg", "https://example.com/post"), "https://example.com/images/cover.jpg");
      assert.equal(resolveImageUrl("data:image/png;base64,ABC", "https://example.com"), undefined);
    });

    it("extracts OpenGraph and JSON-LD metadata from HTML", () => {
      const html = `
        <html>
          <head>
            <meta property="og:title" content="Artikel Desain &amp; UI" />
            <meta property="og:description" content="Ringkasan singkat artikel." />
            <meta property="og:image" content="/assets/hero.png" />
            <script type="application/ld+json">
              {"headline": "Judul LD", "articleBody": "Isi lengkap dari JSON-LD.", "author": {"name": "Sari"}}
            </script>
          </head>
        </html>
      `;
      const meta = extractHtmlMetadata(html, "https://design.example.com/post-1");
      assert.equal(meta.title, "Artikel Desain & UI");
      assert.equal(meta.description, "Isi lengkap dari JSON-LD.");
      assert.equal(meta.image, "https://design.example.com/assets/hero.png");
      assert.equal(meta.author, "Sari");
    });

    it("cleans Instagram metadata wrapper and populates title/tags", () => {
      const cleaned = cleanPlatformMetadata("Instagram", {
        title: "Instagram",
        description: '90 likes, 5 comments - chef.rumahan on Nov 10, 2026: "Sup ayam jahe hangat #sup #masakan".',
      });
      assert.equal(cleaned.author, "chef.rumahan");
      assert.equal(cleaned.title, "Sup ayam jahe hangat");
      assert.ok(cleaned.tags?.includes("sup"));
      assert.ok(cleaned.tags?.includes("masakan"));
    });
  });

  describe("Video & Status ID extractors", () => {
    it("extracts YouTube video IDs from watch, short, embed, and youtu.be URLs", () => {
      assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=abc123XYZ"), "abc123XYZ");
      assert.equal(extractYouTubeVideoId("https://youtu.be/xyz987"), "xyz987");
      assert.equal(extractYouTubeVideoId("https://www.youtube.com/shorts/shortId1"), "shortId1");
      assert.equal(extractYouTubeVideoId("https://example.com/watch?v=1"), null);
    });

    it("extracts X / Twitter status user and ID", () => {
      assert.deepEqual(extractXStatusParts("https://x.com/expo/status/1234567890"), {
        user: "expo",
        id: "1234567890",
      });
      assert.deepEqual(extractXStatusParts("https://twitter.com/reactjs/status/999"), {
        user: "reactjs",
        id: "999",
      });
      assert.equal(extractXStatusParts("https://x.com/expo"), null);
    });
  });

  describe("Date formatting", () => {
    it("formats item datetime in Indonesian short month format", () => {
      const ts = new Date(2026, 10, 9, 12, 8, 0).getTime(); // 09 Nov 2026, 12.08
      assert.equal(formatItemDateTime(ts), "09 Nov 2026, 12.08");
    });

    it("formats relative timestamps cleanly", (t) => {
      const base = new Date(2027, 4, 10, 12, 0, 0).getTime();
      t.mock.timers.enable({ apis: ["Date"], now: base });

      assert.equal(formatDateRelative(base - 15 * 1000), "Baru saja");
      assert.equal(formatDateRelative(base - 5 * 60 * 1000), "5 menit lalu");
      assert.equal(formatDateRelative(base - 2 * 3600 * 1000), "2 jam lalu");
      assert.equal(formatDateRelative(base - 3 * 24 * 3600 * 1000), "3 hari lalu");
      assert.equal(formatDateRelative(new Date(2027, 0, 15, 12, 0, 0).getTime()), "15/1/2027");
    });
  });

  describe("Duplicate URL canonicalization", () => {
    it("treats scheme, www, trailing slash, host case, and tracking params as equivalent", () => {
      const a = canonicalizeUrlForComparison(
        "http://WWW.Instagram.com/reel/C9xYz123/?igsh=abc123&utm_source=ig_web_copy_link"
      );
      const b = canonicalizeUrlForComparison("https://instagram.com/reel/C9xYz123/");
      assert.equal(a, "https://instagram.com/reel/C9xYz123");
      assert.equal(a, b);
    });

    it("normalizes youtu.be short links and preserves non-tracking query params regardless of order", () => {
      const shortLink = canonicalizeUrlForComparison("https://youtu.be/dQw4w9WgXcQ?si=track123&t=42");
      const fullLink = canonicalizeUrlForComparison("https://www.youtube.com/watch?t=42&v=dQw4w9WgXcQ");
      assert.equal(shortLink, fullLink);
      assert.equal(shortLink, "https://youtube.com/watch?t=42&v=dQw4w9WgXcQ");
    });

    it("ignores non-URL text or partial hostnames without a dot", () => {
      assert.equal(canonicalizeUrlForComparison("instagram"), "");
      assert.equal(canonicalizeUrlForComparison("https://"), "");
      assert.equal(
        findDuplicateItemByUrl([{ id: "1", url: "https://example.com/a" }], "example"),
        null
      );
    });

    it("finds duplicates accurately without colliding on distinct paths or case-sensitive IDs", () => {
      const items = [
        { id: "ig-1", url: "https://www.instagram.com/p/AbCdEf/" },
        { id: "yt-1", url: "https://www.youtube.com/watch?v=VideoOne11" },
      ];

      assert.equal(
        findDuplicateItemByUrl(items, "https://instagram.com/p/AbCdEf?utm_medium=copy_link")?.id,
        "ig-1"
      );
      assert.equal(
        findDuplicateItemByUrl(items, "https://youtu.be/VideoOne11?si=share999")?.id,
        "yt-1"
      );
      // Distinct post / video IDs must not collide
      assert.equal(findDuplicateItemByUrl(items, "https://instagram.com/p/abcdef/"), null);
      assert.equal(findDuplicateItemByUrl(items, "https://youtu.be/VideoTwo22"), null);
    });
  });

  describe("isPrivateOrBlockedHost (SSRF protection)", () => {
    it("blocks localhost, private IPv4, cloud metadata, numeric/hex IP, and private IPv6 hosts", () => {
      assert.equal(isPrivateOrBlockedHost("localhost"), true);
      assert.equal(isPrivateOrBlockedHost("app.localhost"), true);
      assert.equal(isPrivateOrBlockedHost("service.internal"), true);
      assert.equal(isPrivateOrBlockedHost("127.0.0.1"), true);
      assert.equal(isPrivateOrBlockedHost("169.254.169.254"), true);
      assert.equal(isPrivateOrBlockedHost("100.64.0.1"), true);
      assert.equal(isPrivateOrBlockedHost("192.168.1.10"), true);
      assert.equal(isPrivateOrBlockedHost("2130706433"), true);
      assert.equal(isPrivateOrBlockedHost("0x7f000001"), true);
      assert.equal(isPrivateOrBlockedHost("[::1]"), true);
      assert.equal(isPrivateOrBlockedHost("[::ffff:127.0.0.1]"), true);
      assert.equal(isPrivateOrBlockedHost("[::ffff:7f00:1]"), true);
      assert.equal(isPrivateOrBlockedHost("fd12:3456:789a::1"), true);
      assert.equal(isPrivateOrBlockedHost("fe80::1"), true);
    });

    it("allows public domain names and public IP addresses", () => {
      assert.equal(isPrivateOrBlockedHost("instagram.com"), false);
      assert.equal(isPrivateOrBlockedHost("www.youtube.com"), false);
      assert.equal(isPrivateOrBlockedHost("8.8.8.8"), false);
      assert.equal(isPrivateOrBlockedHost("2606:4700:4700::1111"), false);
    });
  });
});
