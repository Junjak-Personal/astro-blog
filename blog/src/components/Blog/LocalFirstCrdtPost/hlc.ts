/**
 * Hybrid Logical Clock (HLC) based on Kulkarni et al. (2014).
 * Combines bounded physical wall time with a monotonic logical counter
 * and a deterministic node identifier tie-breaker to establish a strict total order.
 */

export interface HlcTimestamp {
  readonly wallMs: number;
  readonly counter: number;
  readonly nodeId: string;
}

export function createHlc(wallMs: number, nodeId: string, counter = 0): HlcTimestamp {
  return {
    wallMs: Math.max(0, Math.floor(wallMs)),
    counter: Math.max(0, Math.floor(counter)),
    nodeId,
  };
}

/**
 * Local send/write event:
 *   l' = max(l, pt)
 *   c' = (l' === l) ? c + 1 : 0
 */
export function tickHlc(local: HlcTimestamp, physicalNowMs: number): HlcTimestamp {
  const pt = Math.max(0, Math.floor(physicalNowMs));
  const nextWall = Math.max(local.wallMs, pt);
  const nextCounter = nextWall === local.wallMs ? local.counter + 1 : 0;
  return {
    wallMs: nextWall,
    counter: nextCounter,
    nodeId: local.nodeId,
  };
}

/**
 * Remote receive/merge event:
 *   l' = max(l_local, l_remote, pt)
 *   c' depends on which terms tied for l'
 */
export function receiveHlc(
  local: HlcTimestamp,
  remote: HlcTimestamp,
  physicalNowMs: number,
): HlcTimestamp {
  const pt = Math.max(0, Math.floor(physicalNowMs));
  const nextWall = Math.max(local.wallMs, remote.wallMs, pt);

  let nextCounter = 0;
  if (nextWall === local.wallMs && nextWall === remote.wallMs) {
    nextCounter = Math.max(local.counter, remote.counter) + 1;
  }
  else if (nextWall === local.wallMs) {
    nextCounter = local.counter + 1;
  }
  else if (nextWall === remote.wallMs) {
    nextCounter = remote.counter + 1;
  }

  return {
    wallMs: nextWall,
    counter: nextCounter,
    nodeId: local.nodeId,
  };
}

/**
 * Strict total order comparison for two HLC timestamps.
 * Returns -1 if a < b, 1 if a > b, 0 if identical.
 */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): -1 | 0 | 1 {
  if (a.wallMs !== b.wallMs)
    return a.wallMs < b.wallMs ? -1 : 1;
  if (a.counter !== b.counter)
    return a.counter < b.counter ? -1 : 1;
  if (a.nodeId !== b.nodeId)
    return a.nodeId < b.nodeId ? -1 : 1;
  return 0;
}

export function maxHlc(a: HlcTimestamp, b: HlcTimestamp): HlcTimestamp {
  return compareHlc(a, b) >= 0 ? a : b;
}

export function hlcEquals(a: HlcTimestamp, b: HlcTimestamp): boolean {
  return compareHlc(a, b) === 0;
}

export function formatHlc(ts: HlcTimestamp): string {
  return `${ts.wallMs}:${String(ts.counter).padStart(2, '0')}@${ts.nodeId}`;
}
