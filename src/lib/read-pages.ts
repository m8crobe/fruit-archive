// 동일한 정렬값을 가진 행도 고유 ID로 순서를 고정한다. 일부 페이지 실패를 빈 집계로 숨기지 않는다.
export async function readPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const data: T[] = [];
  const size = 1000;
  for (let start = 0; ; start += size) {
    const result = await page(start, start + size - 1);
    if (result.error || !result.data) throw new Error("데이터 조회 실패");
    data.push(...result.data);
    if (result.data.length < size) return { data, error: null };
  }
}
