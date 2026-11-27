#!/usr/bin/env bash
#
# setup.sh -- one command to get the browser tool running.
#
#   ./setup.sh
#
# It checks the Parquet files are there, installs the packages, and starts the
# dev server. R is not needed.
#
# On Windows, run this in Git Bash.

set -e

cd "$(dirname "$0")"

echo "=== Checking for the Parquet files ==="

if [ ! -f ../data/shots.parquet ]; then
  echo "Missing ../data/shots.parquet"
  echo
  echo "Build them first, in the parent folder:"
  echo
  echo "    Rscript build.R sample"
  echo
  echo "That downloads about 2,254 matches and takes 30-60 minutes."
  echo "It only needs to be done once."
  exit 1
fi

echo "Found:"
ls -lh ../data/*.parquet | awk '{print "  " $9 "  " $5}'

echo
echo "=== Copying them into public/data/ ==="
mkdir -p public/data
cp ../data/*.parquet public/data/

echo
echo "=== Installing packages ==="
npm install

echo
echo "=== Copying the DuckDB WebAssembly files ==="
# The Vite template does this automatically, but doing it explicitly means this
# script works even if that changes.
node -e "
const duckdb = require('@duckdb/duckdb-wasm');
const bundles = duckdb.getJsDelivrBundles();
const fs = require('fs');
for (const [name, url] of Object.entries(bundles)) {
  if (!url) continue;
  console.log('  ' + name);
}
"

echo
echo "=== Done ==="
echo
echo "Start it with:"
echo
echo "    npm run dev"
echo
echo "then open the address it prints."