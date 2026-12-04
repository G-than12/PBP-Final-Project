import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  base64ToUint8Array,
  getMimeTypeForExtension,
  getThumbnailExtensionFromContentType,
  hashThumbnailKey,
  isSupabaseThumbnailUrl,
  isVolatileCdnImageUrl,
  shouldMirrorThumbnailUrl,
} from "../thumbnailUrl";

describe("thumbnailUrl", () => {
  describe("hashThumbnailKey", () => {
    it("generates stable distinct cache keys for URLs", () => {
      const a = hashThumbnailKey("https://scontent.cdninstagram.com/a.jpg?oe=123");
      const b = hashThumbnailKey("https://scontent.cdninstagram.com/a.jpg?oe=123");
      const c = hashThumbnailKey("https://scontent.cdninstagram.com/b.jpg?oe=123");
      assert.equal(a, b);
      assert.notEqual(a, c);
      assert.match(a, /^t_[0-9a-f]{8}_[0-9a-f]{8}$/);
    });
  });

  describe("extension & mime mapping", () => {
    it("maps MIME types and URL extensions cleanly with jpg default", () => {
      assert.equal(getThumbnailExtensionFromContentType("image/png; charset=utf-8"), "png");
      assert.equal(getThumbnailExtensionFromContentType("image/webp"), "webp");
      assert.equal(getThumbnailExtensionFromContentType(null, "https://x.com/img.png?v=1"), "png");
      assert.equal(getThumbnailExtensionFromContentType(null, "https://cdn.site/photo"), "jpg");
      assert.equal(getMimeTypeForExtension("webp"), "image/webp");
      assert.equal(getMimeTypeForExtension("jpg"), "image/jpeg");
    });
  });

  describe("CDN volatility & Supabase mirroring guards", () => {
    it("identifies volatile social CDN domains", () => {
      assert.equal(
        isVolatileCdnImageUrl("https://scontent-cgk2-2.cdninstagram.com/v/photo.jpg?oe=6B18"),
        true
      );
      assert.equal(
        isVolatileCdnImageUrl("https://p16-sign-sg.tiktokcdn.com/obj/thumb.jpeg"),
        true
      );
      assert.equal(
        isVolatileCdnImageUrl("https://abc.supabase.co/storage/v1/object/public/thumbnails/u/1.jpg"),
        false
      );
    });

    it("skips mirroring for local files, data URIs, and already-mirrored Supabase Storage URLs", () => {
      const supaUrl = "https://xyz.supabase.co";
      assert.equal(
        shouldMirrorThumbnailUrl("https://scontent.cdninstagram.com/pic.jpg", supaUrl),
        true
      );
      assert.equal(
        shouldMirrorThumbnailUrl(
          "https://xyz.supabase.co/storage/v1/object/public/thumbnails/user1/item1.jpg",
          supaUrl
        ),
        false
      );
      assert.equal(
        isSupabaseThumbnailUrl(
          "https://xyz.supabase.co/storage/v1/object/public/thumbnails/user1/item1.jpg",
          supaUrl
        ),
        true
      );
      assert.equal(shouldMirrorThumbnailUrl("file:///data/user/0/thumb.jpg", supaUrl), false);
      assert.equal(shouldMirrorThumbnailUrl("data:image/png;base64,AAA", supaUrl), false);
      assert.equal(shouldMirrorThumbnailUrl(undefined, supaUrl), false);
    });
  });

  describe("base64ToUint8Array", () => {
    it("decodes padded and unpadded base64 strings into exact bytes", () => {
      assert.deepEqual(
        Array.from(base64ToUint8Array("")),
        []
      );
      // "Hi!" -> SGkh -> [72, 105, 33]
      assert.deepEqual(
        Array.from(base64ToUint8Array("SGkh")),
        [72, 105, 33]
      );
      // "Hi" -> SGk= -> [72, 105]
      assert.deepEqual(
        Array.from(base64ToUint8Array("SGk=")),
        [72, 105]
      );
      // "H" -> SA== -> [72]
      assert.deepEqual(
        Array.from(base64ToUint8Array("SA==")),
        [72]
      );
    });
  });
});
