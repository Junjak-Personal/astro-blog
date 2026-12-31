import { CANS } from './cans';

export const COLLECTION_KEY = 'playground:tokyo-vending:collection';

/** 캔 id → 뽑은 개수 */
export type Collection = Record<number, number>;

/** 저장된 값이 깨졌거나 모르는 캔이 있으면 그 부분만 버린다 */
export function parseCollection(raw: string | null): Collection {
  const got: Collection = {};
  if (!raw)
    return got;
  try {
    const saved: Partial<Record<string, number>> | null = JSON.parse(raw);
    for (const { id } of CANS) {
      const count = saved?.[id];
      if (typeof count === 'number' && Number.isInteger(count) && count > 0)
        got[id] = count;
    }
  }
  catch {
    // 읽을 수 없는 값이면 빈 도감으로 시작한다
  }
  return got;
}

export function loadCollection(): Collection {
  try {
    return parseCollection(localStorage.getItem(COLLECTION_KEY));
  }
  catch {
    return {};
  }
}

export function saveCollection(got: Collection) {
  try {
    localStorage.setItem(COLLECTION_KEY, JSON.stringify(got));
  }
  catch {
    // 저장이 막힌 브라우저에서는 이번 방문 동안만 유지된다
  }
}

export const countCollected = (got: Collection) => CANS.filter((can) => got[can.id]).length;
