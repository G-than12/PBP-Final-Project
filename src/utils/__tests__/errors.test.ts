import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getErrorCode, getErrorMessage } from "../errors";

describe("errors", () => {
  describe("getErrorMessage", () => {
    it("reads messages from Error instances, objects, and plain strings", () => {
      assert.equal(getErrorMessage(new Error("Koneksi putus"), "Fallback"), "Koneksi putus");
      assert.equal(getErrorMessage({ message: "  Token expired  " }, "Fallback"), "Token expired");
      assert.equal(getErrorMessage("Gagal memuat", "Fallback"), "Gagal memuat");
    });

    it("returns fallback when error value has no readable message", () => {
      assert.equal(getErrorMessage(null, "Default error"), "Default error");
      assert.equal(getErrorMessage({ message: "   " }, "Default error"), "Default error");
      assert.equal(getErrorMessage(123, "Default error"), "Default error");
    });
  });

  describe("getErrorCode", () => {
    it("extracts string code when present and returns empty string otherwise", () => {
      assert.equal(getErrorCode({ code: "PGRST204" }), "PGRST204");
      assert.equal(getErrorCode({ code: 404 }), "");
      assert.equal(getErrorCode(undefined), "");
    });
  });
});
