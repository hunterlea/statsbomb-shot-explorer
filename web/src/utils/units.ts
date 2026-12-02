/** StatsBomb measures the pitch in yards. The site shows metres. */
export const YARD = 0.9144

/** A distance StatsBomb gives in yards, in metres. Anything else passes through. */
export function metres(value: unknown): unknown {
  return typeof value === 'number' ? value * YARD : value
}
