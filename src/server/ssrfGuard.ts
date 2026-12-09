/// <reference types="node" />
import dns from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivateOrBlockedHost, isSafeRemoteHttpUrl, normalizeUrl } from "../utils/urlUtils";

export class InvalidUrlError extends Error {
  constructor(message = "URL tidak valid") {
    super(message);
    this.name = "InvalidUrlError";
  }
}

export class SsrfBlockedError extends Error {
  constructor(message = "Host tidak diizinkan") {
    super(message);
    this.name = "SsrfBlockedError";
  }
}

export class PayloadTooLargeError extends Error {
  constructor(message = "Ukuran konten melebihi batas") {
    super(message);
    this.name = "PayloadTooLargeError";
  }
}

export interface DnsLookupAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsLookupAddress[]>;

export type ServerFetchFn = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

const DEFAULT_DNS_TIMEOUT_MS = 3500;
const DEFAULT_MAX_REDIRECTS = 4;

async function defaultDnsLookup(hostname: string): Promise<DnsLookupAddress[]> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      dns.lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS timeout")), DEFAULT_DNS_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function stripIpv6Brackets(hostname: string): string {
  return hostname.trim().replace(/^\[|\]$/g, "").split("%")[0];
}

/**
 * Validates URL syntax, scheme, ports, credentials, and resolved DNS IP addresses
 * to prevent SSRF including redirect and DNS-rebinding attacks to private networks.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  options?: { lookupFn?: DnsLookupFn }
): Promise<string> {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized || !isSafeRemoteHttpUrl(normalized)) {
    throw new SsrfBlockedError("URL atau host tidak diizinkan");
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new InvalidUrlError("URL tidak valid");
  }

  const host = stripIpv6Brackets(parsed.hostname);
  if (isPrivateOrBlockedHost(host)) {
    throw new SsrfBlockedError("Host tidak diizinkan");
  }

  if (isIP(host) === 0) {
    const lookupFn = options?.lookupFn ?? defaultDnsLookup;
    let records: DnsLookupAddress[];
    try {
      records = await lookupFn(host);
    } catch {
      throw new SsrfBlockedError("Host tujuan tidak dapat diselesaikan");
    }

    if (!Array.isArray(records) || records.length === 0) {
      throw new SsrfBlockedError("Host tujuan tidak memiliki alamat IP publik");
    }

    for (const record of records) {
      if (!record?.address || isPrivateOrBlockedHost(record.address)) {
        throw new SsrfBlockedError("Alamat IP tujuan tidak diizinkan");
      }
    }
  }

  return parsed.toString();
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

/**
 * Performs an outbound server HTTP fetch with manual redirects, validating
 * every hop's URL and resolved DNS IP before any network request is dispatched.
 */
export async function safeServerFetch(
  rawUrl: string,
  options?: {
    headers?: Record<string, string>;
    signal?: AbortSignal;
    maxRedirects?: number;
    lookupFn?: DnsLookupFn;
    fetchFn?: ServerFetchFn;
  }
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const fetchFn = options?.fetchFn ?? fetch;
  let currentUrl = await assertSafePublicUrl(rawUrl, {
    lookupFn: options?.lookupFn,
  });

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await fetchFn(currentUrl, {
      method: "GET",
      headers: options?.headers,
      redirect: "manual",
      signal: options?.signal,
    });

    if (!isRedirectStatus(response.status)) {
      return { response, finalUrl: currentUrl };
    }

    const location = response.headers.get("location");
    try {
      await response.body?.cancel?.();
    } catch {
      // ignore stream cancellation errors
    }

    if (!location || hop >= maxRedirects) {
      throw new SsrfBlockedError("Terlalu banyak pengalihan URL");
    }

    let resolvedNext: string;
    try {
      resolvedNext = new URL(location, currentUrl).toString();
    } catch {
      throw new InvalidUrlError("URL pengalihan tidak valid");
    }

    currentUrl = await assertSafePublicUrl(resolvedNext, {
      lookupFn: options?.lookupFn,
    });
  }

  throw new SsrfBlockedError("Terlalu banyak pengalihan URL");
}

/**
 * Streams a Response body up to `maxBytes` and aborts immediately if exceeded,
 * preventing unbounded memory allocation when Content-Length is missing or spoofed.
 */
export async function readResponseBytesWithLimit(
  response: Response,
  maxBytes: number
): Promise<Uint8Array> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      try {
        await response.body?.cancel?.();
      } catch {
        // ignore cancel error
      }
      throw new PayloadTooLargeError("Ukuran konten melebihi batas");
    }
  }

  const reader = response.body?.getReader?.();
  if (!reader) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new PayloadTooLargeError("Ukuran konten melebihi batas");
    }
    return new Uint8Array(buffer);
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new PayloadTooLargeError("Ukuran konten melebihi batas");
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release errors
    }
  }

  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
