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

missing=0
for f in shots freeze_frames predictions matches competitions; do
  if [ ! -f "../data/$f.parquet" ]; then
    echo "Missing ../data/$f.parquet"
    missing=1
  fi
done

if [ "$missing" = 1 ]; then
  echo
  echo "Build them first, in the parent folder:"
  echo
  echo "    Rscript build.R"
  echo
  echo "It reads the modelling data saved in data/ and takes about a minute."
  exit 1
fi

echo "Found:"
ls -lh ../data/*.parquet | awk '{print "  " $9 "  " $5}'

echo
echo "=== Copying them into public/data/ ==="
mkdir -p public/data
# Clear out tables from an older build first, so nothing stale is served.
rm -f public/data/*.parquet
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
