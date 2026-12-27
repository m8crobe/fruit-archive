import crypto from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

/**
 * 공개 읽기 전용(anon 역할) Amplify Data API 클라이언트를 생성한다.
 * RLS 정책에 따라 허용된 공개 데이터만 조회할 수 있다.
 */
export function createPublicBackendClient() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("AMPLIFY_BACKEND_URL 또는 AMPLIFY_BACKEND_PUBLISHABLE_KEY가 설정되지 않았습니다.");
  }
  return createClient(url, publishableKey);
}

/**
 * 서버 전용(service_role, AWS SigV4 서명) Amplify Data API 클라이언트를 생성한다.
 * 반드시 인증(Bearer 토큰 검증 등)을 통과한 서버 Route Handler 내부에서만 사용한다.
 */
export function createServerAdminClient() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) {
    throw new Error("AMPLIFY_BACKEND_URL이 설정되지 않았습니다.");
  }
  return createClient(url, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });
}

/**
 * Authorization: Bearer <token> 헤더에서 토큰 문자열을 추출한다.
 */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return null;
  const provided = authHeader.slice(prefix.length).trim();
  return provided.length > 0 ? provided : null;
}

/**
 * Authorization: Bearer <token> 헤더를 서버 시크릿(INGEST_API_TOKEN)과
 * SHA-256 해시 + 상수 시간 비교(timingSafeEqual)로 검증한다.
 */
export function verifyIngestBearerToken(authHeader: string | null): boolean {
  const expected = process.env.INGEST_API_TOKEN;
  if (!expected || expected.length < 16) {
    return false;
  }
  const provided = extractBearerToken(authHeader);
  if (!provided) {
    return false;
  }
  const expectedHash = crypto.createHash("sha256").update(expected, "utf8").digest();
  const providedHash = crypto.createHash("sha256").update(provided, "utf8").digest();
  return crypto.timingSafeEqual(expectedHash, providedHash);
}
