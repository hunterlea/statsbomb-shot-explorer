/**
 * Turn a value into something safe to put inside a SQL string literal.
 *
 * Single quotes are doubled, which is how SQL escapes them. A filter value can
 * therefore never break out of the literal and change the query's meaning.
 */
export function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}
