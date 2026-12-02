/**
 * The DuckDB connection.
 *
 * DuckDB runs in the browser as WebAssembly. It reads the Parquet files in
 * ../public/data/ directly, so there is no server and no backend.
 *
 * The one thing to watch: DuckDB-WASM's default build downloads the WHOLE
 * file for any query, even `LIMIT 10`. Range requests need the newer http
 * backend, which we ask for below. Our files are only ~10 MB so it is not
 * critical either way, but it is why the try/catch falls back.
 */

import * as duckdb from '@duckdb/duckdb-wasm'
import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm'

// Where the Parquet files are. Vite serves everything in public/ at the root.
export const DATA = {
  shots: '/data/shots.parquet',
  freeze_frames: '/data/freeze_frames.parquet',
  matches: '/data/matches.parquet',
  competitions: '/data/competitions.parquet',
} as const

/** Files that may not exist yet. */
export const OPTIONAL = {
  predictions: '/data/predictions.parquet',
} as const

/** Whether predictions.parquet was found and opened. */
export let hasPredictions = false

let db: AsyncDuckDB | null = null
let conn: AsyncDuckDBConnection | null = null

/**
 * The in-flight connection attempt.
 *
 * React runs effects twice in development, so openDb() gets called twice before
 * the first call finishes. Guarding on `conn` alone does not help, because conn
 * is still null at that point — we would start two workers and deadlock. Caching
 * the promise means both callers await the same one.
 */
let opening: Promise<AsyncDuckDBConnection> | null = null

/**
 * Turn a Parquet file into a plain SELECT-able name, so queries read
 * `FROM shots` instead of `FROM '/data/shots.parquet'`.
 */
function view(name: string, path: string): string {
  return `CREATE OR REPLACE VIEW ${name} AS SELECT * FROM read_parquet('${path}')`
}

/**
 * Open the database. Safe to call more than once — it only really starts once.
 */
/**
 * Where DuckDB's WebAssembly files live.
 *
 * The worker is served from our own origin: a CDN worker cannot be loaded
 * cross-origin — the browser refuses with "Script at ... cannot be accessed from
 * origin". scripts/copy-wasm.mjs puts the files in public/duckdb-wasm/.
 *
 * The engine file itself is about 36 MB, over Cloudflare Pages' 25 MiB limit
 * per file, so the live site loads it from jsDelivr at the exact installed
 * version, and the build leaves it out (vite.config.ts). Local development
 * still uses the copy in public/, so it works with no internet.
 *
 * This is built by hand because this version of the package has no
 * getLocalBundles() helper. selectBundle() would pick a CDN copy instead.
 */
const WASM = '/duckdb-wasm'

const ENGINE = import.meta.env.PROD
  ? `https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@${import.meta.env.DUCKDB_VERSION}/dist/duckdb-eh.wasm`
  : `${WASM}/duckdb-eh.wasm`

const bundle: duckdb.DuckDBBundle = {
  mainModule: ENGINE,
  mainWorker: `${WASM}/duckdb-browser-eh.worker.js`,
  pthreadWorker: `${WASM}/duckdb-browser-eh.worker.js`,
}

/** How far the first load has got, for the loading screen. */
export type LoadStage = 'engine' | 'data'
let onStage: ((stage: LoadStage) => void) | null = null

/** Hear about each stage of the first load. */
export function onLoadStage(fn: ((stage: LoadStage) => void) | null): void {
  onStage = fn
}

export async function openDb(): Promise<AsyncDuckDBConnection> {
  if (conn) return conn
  if (opening) return opening
  opening = start()
  return opening
}

async function start(): Promise<AsyncDuckDBConnection> {
  try {
    // DuckDB's bundle type marks the worker URL nullable; ours is always
    // built above, so fail loudly rather than pass null into Worker.
    const mainWorker = bundle.mainWorker
    if (!mainWorker) throw new Error('DuckDB worker URL is missing')
    onStage?.('engine')
    const worker = new Worker(mainWorker)
    const logger = new duckdb.VoidLogger()

  db = new duckdb.AsyncDuckDB(logger, worker)
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
    await db.open({ query: { castBigIntToDouble: true } })

    conn = await db.connect()
    onStage?.('data')

    // Register each file so DuckDB knows where to fetch it.
    //
    // Passing a path straight to read_parquet() does not work: DuckDB-WASM has
    // its own virtual filesystem and treats '/data/shots.parquet' as a local
    // file. registerFileURL with the HTTP protocol tells it to go and get it
    // from the dev server instead.
    for (const [name, path] of Object.entries(DATA)) {
      await db.registerFileURL(
        `${name}.parquet`,
        path,
        duckdb.DuckDBDataProtocol.HTTP,
        false,
      )
      await conn.query(view(name, `${name}.parquet`))
    }

    // Model predictions are optional: the explorer works without them and
    // the sheet shows placeholders instead.
    try {
      await db.registerFileURL('predictions.parquet', OPTIONAL.predictions, duckdb.DuckDBDataProtocol.HTTP, false)
      await conn.query(view('predictions', 'predictions.parquet'))
      hasPredictions = true
    } catch {
      hasPredictions = false
    }

    console.info(
      `DuckDB ready, views: ${Object.keys(DATA).join(', ')}${hasPredictions ? ', predictions' : ''}`,
    )

    return conn
  } catch (err) {
    // Let the next caller retry from scratch rather than handing back a
    // permanently rejected promise.
    opening = null
    throw err
  }
}

/**
 * Run a query and get rows back as plain objects.
 *
 * @param sql    the query
 * @param types  the shape of one row, checked at runtime
 */
export async function query<T>(
  sql: string,
  validate?: (row: Record<string, unknown>) => T,
): Promise<T[]> {
  // Wait for the connection rather than throwing. A component can query before
  // openDb() has finished, and a thrown error there looks identical to "no
  // data" once a caller has a catch block.
  if (!conn) await openDb()
  if (!conn) throw new Error('Database is not open')

  const table = await conn.query(sql)
  const rows = table.toArray().map((r) => r.toJSON() as Record<string, unknown>)

  if (!validate) return rows as T[]

  // Validating here rather than trusting the cast is the point of having types.
  return rows.map((row, i) => {
    const parsed = validate(row)
    if (parsed === undefined) {
      throw new Error(`Row ${i} did not match the expected shape: ${JSON.stringify(row)}`)
    }
    return parsed
  })
}

export async function closeDb(): Promise<void> {
  if (conn) await conn.close()
  conn = null
  db?.terminate()
  db = null
}