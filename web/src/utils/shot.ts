/** True for a shot outside the set the models were trained and tested on. */
export function isOutsideModelSet(row: Record<string, unknown>): boolean {
  return row.in_model_set === false || row.in_model_set === 'false'
}
