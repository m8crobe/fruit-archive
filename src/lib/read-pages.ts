const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isSdkExhaustedThrottle(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const rec = error as { code?: unknown; message?: unknown };
  return (
    rec.code === "THROTTLED" ||
    (typeof rec.message === "string" && rec.message.includes("THROTTLED:"))
  );
}

// SDK 자체 재시도 이후에도 남은 일시적 오류를 1회 짧게 보완한다(이미 4회 백오프한 THROTTLED는 중복 폭주 방지).
export async function withRetry<T extends { error: unknown }>(
  query: () => PromiseLike<T>,
  attempts = 2,
  baseDelayMs = 200,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const result = await query();
      if (!result.error) return result;
      lastError = result.error;
      if (attempt === attempts || isSdkExhaustedThrottle(result.error)) return result;
    } catch (err) {
      lastError = err;
      if (attempt === attempts || isSdkExhaustedThrottle(err)) throw err;
    }
    await sleep(baseDelayMs * attempt);
  }
  throw lastError instanceof Error ? lastError : new Error("데이터 조회 실패");
}

// Amplify 백엔드 분기 동시성/속도 제한(HTTP 429)을 피하기 위해 최대 동시 실행 수를 제한해 결과를 반환한다.
export async function runLimited<T extends readonly (() => PromiseLike<unknown>)[]>(
  tasks: [...T],
  concurrency = 3,
): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const results = new Array<unknown>(tasks.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, concurrency), tasks.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < tasks.length) {
        const idx = nextIndex++;
        results[idx] = await tasks[idx]();
      }
    }),
  );
  return results as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

// 동일한 정렬값을 가진 행도 고유 ID로 순서를 고정한다. 일부 페이지 실패를 빈 집계로 숨기지 않는다.
export async function readPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  attempts = 2,
) {
  const data: T[] = [];
  const size = 1000;
  for (let start = 0; ; start += size) {
    const result = await withRetry(() => page(start, start + size - 1), attempts);
    if (result.error || !result.data) throw new Error("데이터 조회 실패");
    data.push(...result.data);
    if (result.data.length < size) return { data, error: null };
  }
}
