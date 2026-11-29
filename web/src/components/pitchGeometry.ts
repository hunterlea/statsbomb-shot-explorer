/** Pitch sizes and geometry helpers, in StatsBomb yards. */

export const HALF_WIDTH = 80
export const HALF_DEPTH = 60

/** Screen position, in yards: across from the left, down from the goal line. */
export const sx = (y: number) => y
export const sy = (x: number) => 120 - x

/** Merge overlapping intervals on the goal line. */
export function merge(iv: [number, number][]): [number, number][] {
  const sorted = iv.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** Inside the triangle from the shot to the two posts? */
export function inTriangle(px: number, py: number, x: number, y: number): boolean {
  const ax = x, ay = y, bx = 120, by = 36, cx = 120, cy = 44
  const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
  const d2 = (cx - bx) * (py - by) - (cy - by) * (px - bx)
  const d3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx)
  return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)
}
