import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { photoDirectory, verifiedPhoto } from "../src/lib/verified-photos";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { POST } from "../src/app/api/ingest/route";
import { GET as getHealth } from "../src/app/api/health/route";
import { GET as getPublicSummary } from "../src/app/api/public/summary/route";
import { GET as getPublicContext } from "../src/app/api/public/context/route";
import { GET as getPublicJobStatus } from "../src/app/api/public/job-status/route";
import { resetPublicApiCache } from "../src/lib/public-api-cache";
import { resetRateLimitStore, resolveClientIp } from "../src/lib/rate-limit";
import { computeUnitPrices, selectRepresentativeSpec, standardizePackageUnit } from "../src/lib/packaging";
import { priceChart } from "../src/lib/price-chart";
import { computeJobDueStatus, kstDate, periodStart, rankVolumes, selectRecentOffers } from "../src/lib/observations";
import { readPages, runLimited, withRetry } from "../src/lib/read-pages";
import { observedSpecKey, publicNote, publicSpecLabel, visibleImage } from "../src/lib/public-display";
import type { PriceHistoryPoint, SearchVolumeSnapshotRecord } from "../src/lib/fruit-data";
import real from "../scripts/verify/e2e_5fruits_real_output.json";
import kamis from "../scripts/public_api/at_kamis_collection_report.json";
import search from "../scripts/public_api/naver_searchad_report.json";

test("한국 날짜와 월말·윤일을 포함한 조회 구간", () => {
  assert.equal(kstDate(Date.parse("2026-12-11T15:00:00Z")), "2026-12-12");
  assert.equal(periodStart("30d", "2026-12-12"), "2026-11-13");
  assert.equal(periodStart("90d", "2026-12-12"), "2026-09-14");
  assert.equal(periodStart("6m", "2024-08-31"), "2024-03-01");
  assert.equal(periodStart("1y", "2024-02-29"), "2023-03-01");
});

test("1일 주기 작업은 KST 날짜 변경 기준으로, 다일 주기는 2시간 유예 버퍼로 판정한다", () => {
  const eveningRun = "2026-12-21T09:38:55+00:00"; // 2026-12-21 18:38:55 KST
  const sameDayLate = Date.parse("2026-12-21T14:50:00Z"); // 2026-12-21 23:50:00 KST
  const nextMorning = Date.parse("2026-12-21T21:00:00Z"); // 2026-12-22 06:00:00 KST

  assert.equal(computeJobDueStatus(eveningRun, 1, sameDayLate).is_due, false);
  assert.equal(
    computeJobDueStatus(eveningRun, 1, sameDayLate).next_due_at,
    "2026-12-21T15:00:00.000Z",
  );
  assert.equal(computeJobDueStatus(eveningRun, 1, nextMorning).is_due, true);
  assert.equal(computeJobDueStatus(null, 1, nextMorning).is_due, true);

  // 7일 주기: 7일 - 1시간 30분 경과 시 유예 버퍼 내이므로 is_due=true
  const sevenDaysAlmost = Date.parse("2026-12-28T08:10:00Z");
  const sixDays = Date.parse("2026-12-27T09:38:55Z");
  assert.equal(computeJobDueStatus(eveningRun, 7, sixDays).is_due, false);
  assert.equal(computeJobDueStatus(eveningRun, 7, sevenDaysAlmost).is_due, true);
});

test("엔비 실측 상품의 중량 미확인·판매 종료·배송비 처리", () => {
  const [pack, bag, , ended] = real.price_observations;
  const prices = computeUnitPrices({ ...pack, total_weight_grams: pack.weight_grams });
  assert.equal(prices.price_per_100g_krw, 1223);
  assert.equal(prices.price_per_1kg_krw, 12231);
  assert.equal(prices.total_price_with_shipping_krw, 18900);
  assert.equal(computeUnitPrices(bag).price_per_100g_krw, null);
  assert.equal(computeUnitPrices(bag).price_per_1kg_krw, null);
  assert.equal(computeUnitPrices(ended).effective_public_price_krw, null);
  assert.equal(
    computeUnitPrices({ ...pack, availability_status: "sold_out" }).effective_public_price_krw,
    null,
  );
});

test("홍로 10개 공공 조사값은 개당만 환산하고 표시 해제 시 통계에서도 제외", () => {
  const r = kamis.varieties.find((v) => v.slug === "hongro-apple")!;
  const point: PriceHistoryPoint = {
    package_spec_label: "10개",
    quality_tier: "standard",
    is_gift_set: false,
    has_discount: false,
    is_public: true,
    product_id: 1,
    package_spec_key: "piece_10ea",
    observed_date_kst: r.latest_date,
    ...computeUnitPrices({
      availability_status: "in_stock",
      regular_price_krw: r.latest_price_krw,
      fruit_count: 10,
    }),
  };
  const chart = (unit: string, shown = true) =>
    priceChart([point], "2026-12-12", "90d", unit, "10개", "product_price", shown);
  assert.equal(chart("piece_10ea").stats.latestValue, 22458);
  assert.equal(chart("per_unit").stats.latestValue, 2246);
  assert.equal(chart("per_100g").seriesLines.length, 0);
  assert.equal(chart("per_1kg").seriesLines.length, 0);
  assert.equal(chart("per_unit", false).stats.surveyCount, 0);
});

test("검색 합계 미확인·비공개 품종은 순위에서 제외하며 동률도 일관되게 표시", () => {
  const rows = search.top_20.map(
    (r, i) =>
      ({
        variety_id: i + 1,
        pc_monthly_volume: r.pc,
        mobile_monthly_volume: r.mobile,
        target_period_label: "최근 30일",
        collection_status: "success",
      }) as SearchVolumeSnapshotRecord,
  );
  const first = rows[0];
  const ranked = rankVolumes(
    [{ ...first, target_period_label: "최근 30일 (PC <10)" }, ...rows],
    new Map([
      [1, 1],
      [3, 2],
      [4, 2],
    ]),
  );
  assert.equal(ranked.get(1)?.total_monthly_volume, null);
  assert.equal(ranked.get(3)?.overall_rank, 1);
  assert.equal(ranked.get(4)?.category_rank, 2);
  assert.ok(!ranked.has(2));
});

test("거봉의 품종명과 실제 봉 포장 및 공공 조사 규격을 구분한다", () => {
  assert.equal(standardizePackageUnit("거봉 포도", "2kg"), null);
  assert.equal(standardizePackageUnit("거봉 1봉", "2kg"), "봉");
  assert.equal(observedSpecKey("bag_2000g", true), "unit_2000g");
  assert.equal(observedSpecKey("bag_2000g", false), "bag_2000g");
  assert.equal(publicSpecLabel("1봉 · 2kg", true), "2kg");
  assert.equal(publicSpecLabel("1봉 · 2kg"), "1봉 · 2kg");
});

test("사진 보류와 공개 문구 필터는 원본을 대체하지 않는다", () => {
  assert.equal(visibleImage("arihyang-strawberry", "/photo.jpg"), null);
  assert.equal(publicNote("대형마트·백화점 판매"), null);
  assert.equal(publicNote("스마트꿀"), "스마트꿀");
});

test("조회 상한 이후의 자료를 포함하고 일시 오류 재시도·동시성 제한을 보장한다", async () => {
  const result = await readPages(async (start) => ({
    data: start === 0 ? Array.from({ length: 1000 }, (_, i) => i) : [start],
    error: null,
  }));
  assert.equal(result.data.at(-1), 1000);

  let flakyCalls = 0;
  const recovered = await withRetry(
    async () => {
      flakyCalls += 1;
      return flakyCalls < 2 ? { data: null, error: { code: "429" } } : { data: [1], error: null };
    },
    3,
    5,
  );
  assert.equal(flakyCalls, 2);
  assert.deepEqual(recovered.data, [1]);

  let active = 0;
  let peak = 0;
  const ordered = await runLimited(
    Array.from({ length: 10 }, (_, idx) => async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return idx * 2;
    }),
    3,
  );
  assert.ok(peak <= 3);
  assert.deepEqual(ordered, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);

  await assert.rejects(readPages(async () => ({ data: [], error: {} }), 2));
});

test("로컬 전용 적재 경계에서 인증, 스키마, 가공품, 재전송, 충돌과 DB 실패 검증", async (t) => {
  const key = randomBytes(24).toString("hex");
  const oldUrl = process.env.AMPLIFY_BACKEND_URL;
  const oldToken = process.env.INGEST_API_TOKEN;
  let run: Record<string, unknown> | null = null;
  let writes = 0;
  let fail = false;
  const server = createServer(async (req, res) => {
    const table = req.url!.split("?")[0].split("/").at(-1);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const payload = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    res.setHeader("Content-Type", "application/json");
    if (fail) {
      res.statusCode = 400;
      res.end(JSON.stringify({ message: "내부 상세" }));
      return;
    }
    if (req.method !== "GET") writes++;
    let result: unknown = [];
    if (table === "collection_runs") {
      if (req.method === "POST") {
        run = { ...payload, id: 1 };
        result = { id: 1 };
      } else if (req.method === "PATCH") run = { ...(run ?? {}), ...payload };
      else result = run ? [run] : [];
    }
    res.end(JSON.stringify(result));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  process.env.AMPLIFY_BACKEND_URL = "http://127.0.0.1:" + address.port;
  process.env.INGEST_API_TOKEN = key;
  resetRateLimitStore();
  resetPublicApiCache();
  t.after(() => {
    server.close();
    resetRateLimitStore();
    resetPublicApiCache();
    if (oldUrl === undefined) delete process.env.AMPLIFY_BACKEND_URL;
    else process.env.AMPLIFY_BACKEND_URL = oldUrl;
    if (oldToken === undefined) delete process.env.INGEST_API_TOKEN;
    else process.env.INGEST_API_TOKEN = oldToken;
  });
  const send = (body: unknown, authenticate = true) =>
    POST(
      new Request("http://localhost/api/ingest", {
        method: "POST",
        headers: authenticate ? { authorization: "Bearer " + key } : {},
        body: JSON.stringify(body),
      }),
    );
  const input = {
    ...real,
    news_items: [],
    price_observations: [],
    errors: [],
    run_metadata: { ...real.run_metadata, job_code: "manual_test" },
  };
  assert.equal((await send(null, false)).status, 401);
  assert.equal((await send(null)).status, 400);
  assert.equal((await send({ ...input, price_observations: [null] })).status, 400);
  assert.equal((await send({ ...input, errors: "잘못된 입력" })).status, 400);
  assert.equal(
    (await send({ ...input, run_metadata: { ...input.run_metadata, target_date_kst: "2026-02-30" } }))
      .status,
    400,
  );
  assert.equal(writes, 0);
  const first = await send(input);
  assert.equal(first.status, 200);
  const previous = writes;
  const next = await send(input);
  assert.equal((await first.json()).run_id, (await next.json()).run_id);
  assert.equal(writes, previous);
  assert.equal((await send({ ...input, errors: real.errors })).status, 409);
  run = null;
  const processed = {
    ...real.price_observations[0],
    product_name: "사과 주스",
    match_decision: { matched_variety_slug: null, validation_state: "rejected", basis: "가공품" },
  };
  const denied = await send({ ...input, price_observations: [processed] });
  assert.equal(denied.status, 422);
  assert.equal((await denied.json()).rejected[0].reason, "PROCESSED_FOOD_BLOCKED");
  fail = true;
  const failure = await send(input);
  assert.equal(failure.status, 500);
  assert.ok(!(await failure.text()).includes("내부 상세"));
});

test("교체 사진은 품종·파일·마이그레이션의 라이선스가 일치해야 공개된다", () => {
  const files = readdirSync("public" + photoDirectory);
  const sql = readFileSync("migrations/20261221020000_verified_replacement_photos.sql", "utf8");
  assert.equal(files.length, 22);
  for (const file of files) {
    const slug = file.split(".")[0];
    const path = photoDirectory + file;
    const photo = verifiedPhoto(slug, path);
    assert.ok(photo);
    assert.equal(visibleImage(slug, path), path);
    assert.equal(visibleImage("rubyred-kiwi", path), null);
    assert.equal(visibleImage(slug, path + "?v=1"), null);
    const row = sql.split("'" + path + "'")[1]?.split("),\n")[0];
    assert.ok(row?.includes(" · " + photo.license + "'"));
    assert.ok(row.includes("https://"));
    assert.ok(photo.licenseUrl.startsWith("https://"));
    if (photo.author) assert.ok(row.includes(photo.author));
  }
  assert.equal(visibleImage("fuyu-persimmon", "/images/varieties/fuyu-persimmon.jpg"), null);
  assert.equal(visibleImage("redhyang-kanpei", "/images/varieties/redhyang-kanpei.jpg?v=2"), null);
  assert.equal(visibleImage("taechu-persimmon", photoDirectory + "taechu-persimmon.jpg"), null);
  assert.equal(visibleImage("sweetgold-kiwi", null), null);
  assert.equal(visibleImage("rubyred-kiwi", "https://evil.example/a.jpg"), null);
  assert.equal(visibleImage("rubyred-kiwi", "//evil.example/a.jpg"), null);
});

test("최근 7일 관측 표본이 있으면 오래된 과거 최저가가 카드 현재가와 대표 규격을 고정시키지 않는다", () => {
  const mixed = [
    { price: 12480, observed_date_kst: "2026-12-12" },
    { price: 22900, observed_date_kst: "2026-12-26" },
    { price: 24200, observed_date_kst: "2026-12-24" },
  ];
  assert.deepEqual(
    selectRecentOffers(mixed, 7).map((x) => x.price),
    [22900, 24200],
  );
  // 최신 관측이 과거뿐이면 그대로 유지한다.
  const onlyOld = [{ price: 19080, observed_date_kst: "2026-12-12" }];
  assert.deepEqual(selectRecentOffers(onlyOld, 7), onlyOld);

  const now = Date.now();
  const staleIso = new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString();
  const freshIso = new Date(now - 1 * 24 * 60 * 60 * 1000).toISOString();
  const spec = selectRepresentativeSpec([
    {
      product_id: 1,
      retailer_id: 4,
      retailer_group: "department_store",
      package_spec_key: "box_7500g",
      package_spec_label: "1박스 · 7.5kg",
      standard_package_unit: "박스",
      total_weight_grams: 7500,
      fruit_count: null,
      quality_tier: "standard",
      is_gift_set: false,
      current_status: "in_stock",
      last_checked_at: staleIso,
    },
    {
      product_id: 2,
      retailer_id: 5,
      retailer_group: "online_specialty",
      package_spec_key: "bag_2000g",
      package_spec_label: "1봉 · 2kg",
      standard_package_unit: "봉",
      total_weight_grams: 2000,
      fruit_count: null,
      quality_tier: "standard",
      is_gift_set: false,
      current_status: "in_stock",
      last_checked_at: freshIso,
    },
  ]);
  assert.equal(spec?.package_spec_key, "bag_2000g");
});

test("GET /api/health는 최소 상태만 반환하고 토큰 설정·건수·DB 오류코드를 노출하지 않으며 429 제한을 적용한다", async (t) => {
  const oldEnv = {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    INGEST_API_TOKEN: process.env.INGEST_API_TOKEN,
    PUBLIC_API_RATE_LIMIT_PER_MIN: process.env.PUBLIC_API_RATE_LIMIT_PER_MIN,
  };
  let failDb = false;
  let hits = 0;
  const server = createServer((req, res) => {
    hits += 1;
    res.setHeader("Content-Type", "application/json");
    if (failDb) {
      res.statusCode = 400;
      res.end(JSON.stringify({ code: "42P01", message: "relation does not exist" }));
      return;
    }
    res.setHeader("Content-Range", "0-0/50");
    res.end("[]");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  t.after(() => {
    server.close();
    resetRateLimitStore();
    resetPublicApiCache();
    for (const [k, v] of Object.entries(oldEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  resetRateLimitStore();
  resetPublicApiCache();
  delete process.env.AMPLIFY_BACKEND_URL;
  delete process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  process.env.INGEST_API_TOKEN = "a".repeat(32);
  process.env.PUBLIC_API_RATE_LIMIT_PER_MIN = "4";

  const unconfigured = await getHealth(
    new Request("http://localhost/api/health", { headers: { "x-forwarded-for": "203.0.113.10" } }),
  );
  assert.equal(unconfigured.status, 503);
  assert.deepEqual(await unconfigured.json(), { status: "unavailable" });
  assert.equal(unconfigured.headers.get("cache-control"), "no-store");

  process.env.AMPLIFY_BACKEND_URL = "http://127.0.0.1:" + address.port;
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "pk_test_anon_key";
  failDb = true;
  const dbError = await getHealth(
    new Request("http://localhost/api/health", { headers: { "x-forwarded-for": "203.0.113.10" } }),
  );
  assert.equal(dbError.status, 503);
  const dbErrorText = await dbError.text();
  assert.equal(dbErrorText, JSON.stringify({ status: "unavailable" }));
  assert.ok(!dbErrorText.includes("42P01"));
  assert.ok(!dbErrorText.includes("ingest_token_configured"));

  failDb = false;
  const ok1 = await getHealth(
    new Request("http://localhost/api/health", { headers: { "x-forwarded-for": "203.0.113.10" } }),
  );
  assert.equal(ok1.status, 200);
  const okBody = await ok1.json();
  assert.deepEqual(okBody, { status: "ok" });
  const hitsAfterFirstOk = hits;

  const ok2 = await getHealth(
    new Request("http://localhost/api/health", { headers: { "x-forwarded-for": "203.0.113.10" } }),
  );
  assert.equal(ok2.status, 200);
  assert.equal(hits, hitsAfterFirstOk);

  const limited = await getHealth(
    new Request("http://localhost/api/health", { headers: { "x-forwarded-for": "203.0.113.10" } }),
  );
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  assert.deepEqual(await limited.json(), { status: "rate_limited" });
});

test("POST /api/ingest는 호출 주체·인증 실패별 429 제한과 X-Forwarded-For 위조 방어를 적용한다", async (t) => {
  const key = randomBytes(24).toString("hex");
  const oldEnv = {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    INGEST_API_TOKEN: process.env.INGEST_API_TOKEN,
    INGEST_RATE_LIMIT_PER_MIN: process.env.INGEST_RATE_LIMIT_PER_MIN,
    INGEST_TOKEN_RATE_LIMIT_PER_MIN: process.env.INGEST_TOKEN_RATE_LIMIT_PER_MIN,
    INGEST_AUTH_FAIL_RATE_LIMIT_PER_MIN: process.env.INGEST_AUTH_FAIL_RATE_LIMIT_PER_MIN,
  };
  const server = createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end("[]");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  t.after(() => {
    server.close();
    resetRateLimitStore();
    resetPublicApiCache();
    for (const [k, v] of Object.entries(oldEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  resetRateLimitStore();
  process.env.AMPLIFY_BACKEND_URL = "http://127.0.0.1:" + address.port;
  process.env.INGEST_API_TOKEN = key;
  process.env.INGEST_AUTH_FAIL_RATE_LIMIT_PER_MIN = "2";
  process.env.INGEST_RATE_LIMIT_PER_MIN = "2";
  process.env.INGEST_TOKEN_RATE_LIMIT_PER_MIN = "3";

  // 프록시 헤더 위조 방어: CloudFront 헤더 우선 및 XFF 오른쪽 비사설 IP 선택
  assert.equal(
    resolveClientIp(
      new Request("http://localhost/api/ingest", {
        headers: {
          "cloudfront-viewer-address": "198.51.100.7:44321",
          "x-forwarded-for": "1.1.1.1, 203.0.113.9",
        },
      }),
    ),
    "198.51.100.7",
  );
  assert.equal(
    resolveClientIp(
      new Request("http://localhost/api/ingest", {
        headers: { "x-forwarded-for": "1.1.1.1, 203.0.113.9, 10.0.0.5" },
      }),
    ),
    "203.0.113.9",
  );

  // 인증 실패 브루트포스: 앞쪽 가짜 IP를 바꿔도 실제 끝단 IP(203.0.113.9)로 429 차단
  const bad1 = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: { authorization: "Bearer wrong", "x-forwarded-for": "198.51.100.1, 203.0.113.9" },
      body: "{}",
    }),
  );
  const bad2 = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: { authorization: "Bearer wrong", "x-forwarded-for": "198.51.100.2, 203.0.113.9" },
      body: "{}",
    }),
  );
  const bad3 = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: { authorization: "Bearer wrong", "x-forwarded-for": "198.51.100.3, 203.0.113.9" },
      body: "{}",
    }),
  );
  assert.equal(bad1.status, 401);
  assert.equal(bad2.status, 401);
  assert.equal(bad3.status, 429);
  assert.ok(Number(bad3.headers.get("retry-after")) >= 1);

  // 인증된 호출 주체별 제한 (IP A에서 2회 허용 후 3회째 429, IP B는 토큰 전역 한도 3까지 허용 후 429)
  const sendAuth = (ip: string) =>
    POST(
      new Request("http://localhost/api/ingest", {
        method: "POST",
        headers: { authorization: "Bearer " + key, "x-forwarded-for": ip },
        body: "{}",
      }),
    );
  assert.equal((await sendAuth("203.0.113.21")).status, 400);
  assert.equal((await sendAuth("203.0.113.21")).status, 400);
  const ipALimited = await sendAuth("203.0.113.21");
  assert.equal(ipALimited.status, 429);
  assert.ok(Number(ipALimited.headers.get("retry-after")) >= 1);

  assert.equal((await sendAuth("203.0.113.22")).status, 400);
  const tokenLimited = await sendAuth("203.0.113.22");
  assert.equal(tokenLimited.status, 429);
});

test("공개 읽기 API는 제한된 테이블에 select=*를 보내지 않고 캐시 재사용 및 429 제한을 적용한다", async (t) => {
  const oldEnv = {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    PUBLIC_API_RATE_LIMIT_PER_MIN: process.env.PUBLIC_API_RATE_LIMIT_PER_MIN,
    PUBLIC_CONTEXT_RATE_LIMIT_PER_MIN: process.env.PUBLIC_CONTEXT_RATE_LIMIT_PER_MIN,
  };
  const queries: Array<{ table: string; select: string | null }> = [];
  const server = createServer((req, res) => {
    const parsed = new URL(req.url!, "http://127.0.0.1");
    const table = parsed.pathname.split("/").at(-1) ?? "";
    queries.push({ table, select: parsed.searchParams.get("select") });
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Range", "0-0/1");
    if (table === "collection_job_state") {
      res.end(
        JSON.stringify([
          {
            id: 1,
            job_code: "fruit_price_tracker",
            automation_name: "Fruit Price Tracker",
            display_name: "시세 추적",
            interval_days: 1,
            model_name: "Flash",
            last_run_at: null,
            last_success_at: null,
            next_due_at: null,
            last_status: "never_run",
          },
        ]),
      );
      return;
    }
    res.end("[]");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  t.after(() => {
    server.close();
    resetRateLimitStore();
    resetPublicApiCache();
    for (const [k, v] of Object.entries(oldEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  resetRateLimitStore();
  resetPublicApiCache();
  process.env.AMPLIFY_BACKEND_URL = "http://127.0.0.1:" + address.port;
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "pk_test_anon_key";
  process.env.PUBLIC_API_RATE_LIMIT_PER_MIN = "2";
  process.env.PUBLIC_CONTEXT_RATE_LIMIT_PER_MIN = "2";

  const summary1 = await getPublicSummary(
    new Request("http://localhost/api/public/summary", { headers: { "x-forwarded-for": "203.0.113.30" } }),
  );
  assert.equal(summary1.status, 200);
  assert.ok(summary1.headers.get("cache-control")?.includes("s-maxage=30"));
  const queriesAfterSummary1 = queries.length;

  const summary2 = await getPublicSummary(
    new Request("http://localhost/api/public/summary", { headers: { "x-forwarded-for": "203.0.113.30" } }),
  );
  assert.equal(summary2.status, 200);
  assert.equal(queries.length, queriesAfterSummary1);

  const summary3 = await getPublicSummary(
    new Request("http://localhost/api/public/summary", { headers: { "x-forwarded-for": "203.0.113.30" } }),
  );
  assert.equal(summary3.status, 429);
  assert.ok(Number(summary3.headers.get("retry-after")) >= 1);

  const ctx1 = await getPublicContext(
    new Request("http://localhost/api/public/context", { headers: { "x-forwarded-for": "203.0.113.31" } }),
  );
  assert.equal(ctx1.status, 200);
  const queriesAfterCtx1 = queries.length;
  const ctx2 = await getPublicContext(
    new Request("http://localhost/api/public/context", { headers: { "x-forwarded-for": "203.0.113.31" } }),
  );
  assert.equal(ctx2.status, 200);
  assert.equal(queries.length, queriesAfterCtx1);
  const ctx3 = await getPublicContext(
    new Request("http://localhost/api/public/context", { headers: { "x-forwarded-for": "203.0.113.31" } }),
  );
  assert.equal(ctx3.status, 429);

  const job1 = await getPublicJobStatus(
    new Request("http://localhost/api/public/job-status?job_code=fruit_price_tracker", {
      headers: { "x-forwarded-for": "203.0.113.32" },
    }),
  );
  assert.equal(job1.status, 200);
  assert.equal(job1.headers.get("cache-control"), "no-store");

  const restrictedTables = new Set([
    "products",
    "retailers",
    "price_history",
    "collection_errors",
    "collection_runs",
    "collection_job_state",
  ]);
  for (const q of queries) {
    if (restrictedTables.has(q.table)) {
      assert.notEqual(q.select, "*", `${q.table}에 select=* 조회 금지`);
    }
  }
});

