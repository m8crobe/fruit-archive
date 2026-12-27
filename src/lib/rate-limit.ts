import { createHash } from "node:crypto";
import { isIP } from "node:net";

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAtMs: number;
}

const MAX_STORE_ENTRIES = 5_000;
const store = new Map<string, Bucket>();

function pruneStore(nowMs: number) {
  if (store.size < MAX_STORE_ENTRIES) return;
  for (const [key, bucket] of store) {
    if (bucket.resetAtMs <= nowMs) {
      store.delete(key);
    }
  }
  while (store.size >= MAX_STORE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

export function resetRateLimitStore() {
  store.clear();
}

export function parsePositiveIntEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  // CloudFront-Viewer-Address 형식: "203.0.113.5:54321" 또는 "[2001:db8::1]:54321"
  if (candidate.startsWith("[")) {
    const end = candidate.indexOf("]");
    if (end > 1) candidate = candidate.slice(1, end);
  } else {
    const colonCount = (candidate.match(/:/g) ?? []).length;
    if (colonCount === 1) {
      candidate = candidate.slice(0, candidate.indexOf(":"));
    }
  }
  if (candidate.startsWith("::ffff:")) {
    candidate = candidate.slice("::ffff:".length);
  }
  return isIP(candidate) ? candidate : null;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (ip === "::1" || ip === "::") return true;
  const lower = ip.toLowerCase();
  if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:")) return true;
  const parts = ip.split(".");
  if (parts.length !== 4) return false;
  const [a, b] = parts.map((n) => Number.parseInt(n, 10));
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/**
 * 프록시/CDN 헤더에서 호출자 IP를 추출한다.
 * - CloudFront가 직접 주입하는 cloudfront-viewer-address를 우선 사용한다.
 * - x-forwarded-for는 클라이언트가 앞부분을 위조할 수 있으므로 오른쪽(프록시가 추가한 끝단)의
 *   가장 마지막 비사설 IP를 우선 선택한다.
 */
export function resolveClientIp(request: Request): string {
  const cfViewer = normalizeIp(request.headers.get("cloudfront-viewer-address"));
  if (cfViewer) return cfViewer;

  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parsed = xff
      .split(",")
      .map((part) => normalizeIp(part))
      .filter((ip): ip is string => ip !== null);
    for (let i = parsed.length - 1; i >= 0; i--) {
      if (!isPrivateOrLoopbackIp(parsed[i])) {
        return parsed[i];
      }
    }
    if (parsed.length > 0) {
      return parsed[parsed.length - 1];
    }
  }

  const realIp = normalizeIp(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  return "unknown";
}

export function hashPrincipalKey(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex").slice(0, 16);
}

export function isRateLimited(key: string, limit: number, nowMs = Date.now()): RateLimitDecision {
  const existing = store.get(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    return {
      allowed: true,
      limit,
      remaining: limit,
      resetAtMs: nowMs,
      retryAfterSeconds: 0,
    };
  }
  const remaining = Math.max(0, limit - existing.count);
  const allowed = existing.count < limit;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
  return {
    allowed,
    limit,
    remaining,
    resetAtMs: existing.resetAtMs,
    retryAfterSeconds,
  };
}

export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitDecision {
  const existing = store.get(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    pruneStore(nowMs);
    const resetAtMs = nowMs + windowMs;
    store.set(key, { count: 1, resetAtMs });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAtMs,
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtMs: existing.resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetAtMs: existing.resetAtMs,
    retryAfterSeconds: 0,
  };
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(decision.resetAtMs / 1000)),
  };
  if (!decision.allowed) {
    headers["Retry-After"] = String(decision.retryAfterSeconds);
  }
  return headers;
}
