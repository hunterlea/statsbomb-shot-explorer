/**
 * Copy DuckDB's WebAssembly files into public/ so they are served from our own
 * origin instead of a CDN.
 *
 * Two reasons this is the right default here:
 *   1. A CDN worker cannot be loaded cross-origin. Serving locally is the only
 *      thing that works.
 *   2. No internet needed after the first npm install, which matters for a tool
 *      meant to just run from a clone.
 *
 * Runs automatically after npm install (postinstall).
 */

import { cp, mkdir, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const from = join(here, '..', 'node_modules', '@duckdb', 'duckdb-wasm', 'dist')
const to = join(here, '..', 'public', 'duckdb-wasm')

await mkdir(to, { recursive: true })

// The bundles are large and we only need the EH (exception handling) build.
const wanted = [
  'duckdb-eh.wasm',
  'duckdb-browser-eh.worker.js',
  'duckdb-browser-mvp.worker.js',
  'duckdb-eh.wasm.map',
]

const available = await readdir(from)
const copy = wanted.filter((f) => available.includes(f))

for (const file of copy) {
  await cp(join(from, file), join(to, file))
}

console.log(`Copied ${copy.length} DuckDB files to public/duckdb-wasm/`)
for (const file of copy) console.log(`  ${file}`)

const missing = wanted.filter((f) => !available.includes(f))
if (missing.length) {
  console.log('\nNot present in this version (harmless if unused):')
  for (const file of missing) console.log(`  ${file}`)
}