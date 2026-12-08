/**
 * Extracts a readable message from an unknown thrown value.
 */
export function getErrorMessage(
  err: unknown,
  fallback = "Terjadi kesalahan. Silakan coba lagi."
): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    const msg = (err as { message: string }).message.trim();
    if (msg) return msg;
  }
  if (typeof err === "string" && err.trim()) {
    return err.trim();
  }
  return fallback;
}

/**
 * Safely reads a string error code (e.g. PostgreSQL / PostgREST error codes).
 */
export function getErrorCode(err: unknown): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    return (err as { code: string }).code;
  }
  return "";
}
