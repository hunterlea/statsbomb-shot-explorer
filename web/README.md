# web

The xG Shot Explorer site: React, Vite and DuckDB in the browser.

```bash
./setup.sh     # checks the Parquet files, installs packages, starts the dev server
npm run dev    # start the dev server again later
npm run build  # production build in dist/
```

Build the Parquet files first with `Rscript build.R` in the parent folder. The [main README](../README.md) says where the data comes from.
