import { MISSING } from './features'
import { YARD } from './units'

/** A distance StatsBomb gives in yards, in metres. */
export function metres(value: unknown): unknown {
  return typeof value === 'number' ? value * YARD : value
}

export function formatField(value: unknown): string {
  if (value == null || value === '') return MISSING
  if (value === true || value === 'true') return 'Yes'
  if (value === false || value === 'false') return 'No'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  return String(value)
}

export function isOutsideModelSet(row: Record<string, unknown>): boolean {
  return row.in_model_set === false || row.in_model_set === 'false'
}
