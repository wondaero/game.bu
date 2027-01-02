export type Pair = {
  at: number; life: number; minus: number; plus: number; grade: number; seconds: number
}
export type Click = { seq: number; cell: number; at: number }
export type Schedule = { id: string; startMs: number; events: Pair[] }
export type Submission = { id: string; idx: number; expected: string; clicks: Click[] }
export const roundMs = 300_000

// Anchor the server epoch at receipt. Device wall-clock changes must not move targets.
export function rushClock(startMs: number, received: number) {
  return (now: number) => Math.floor(startMs + (now - received)) - startMs
}

export function activePair(events: Pair[], elapsed: number, last: number) {
  if (elapsed < 0 || elapsed >= roundMs) return -1
  return events.findIndex((e, i) => i > last && elapsed >= e.at && elapsed < e.at + e.life)
}
