# xG Shot Explorer

**xG Shot Explorer** is a website for exploring football shots from [StatsBomb Open Data](https://github.com/hudl/open-data). It also shows the results of Alan Hunter and Rejoice Mhuru's honours project, which asks whether freeze-frame context improves expected goals (xG) models.

- **Browse shots.** Every shot is drawn on a pitch. You start with a sample of 20,000 shots, and filters narrow it down.
- **Filter.** Narrow by player, team or competition. For the shots used in the project's models, you can also filter by any model feature.
- **See one shot in detail.** Open a shot to see where the ball went and StatsBomb's xG. Show or hide the freeze-frame data to see what it adds, which is the question the project set out to test.
- **Compare the models.** Filter to "Modelled" shots to compare xG from the project's five models, each fitted as both a logistic regression and XGBoost, using Statsbomb's xG as a benchmark.

It runs entirely in the browser: the data is a set of Parquet files queried
with DuckDB, so there is no server or database to run.

## What you need

- [R](https://cran.r-project.org/) with three packages:
  `install.packages(c("DBI", "duckdb", "dplyr"))`
- [Node.js](https://nodejs.org/) 22 or newer
- On Windows, [Git Bash](https://git-scm.com/downloads) to run `setup.sh`

## Setup

1. **Add the data.** Copy the xG modelling pipeline's saved R files into a
   `data/` folder at the top of the repo:
   `shots_comp_info.rds`, `shots_cleaned.rds`, `shots_model.rds`,
   `predictions.rds` and `Comp_Match_Data.RData`. They are large, so they are
   never committed.

2. **Build the tables.** This takes about a minute and writes the Parquet
   files into `data/`.

   ```bash
   Rscript build.R
   ```

3. **Install and run the site.** `setup.sh` copies the tables into the site
   and installs the packages.

   ```bash
   cd web
   ./setup.sh
   npm run dev
   ```

   Then open the address it prints.

Run `./setup.sh` again whenever you rebuild the data.

## Build for the web

```bash
cd web
SITE_URL=https://your-site.example npm run build
```

The finished site, data included, is in `web/dist/`. `SITE_URL` is the live
address, used for share previews and the sitemap. See `web/.env.example`.

DuckDB's engine file is too big for some hosts (about 36 MB), so the build
leaves it out and the live site loads it from [jsDelivr](https://www.jsdelivr.com/)
at the same version as the installed package. Everything else, data included,
is served from the site itself.

## Put it online

The site is hosted on [Cloudflare Pages](https://pages.cloudflare.com/) (free).
The data is not in the repo, so build on your own computer and upload the
`dist` folder:

```bash
cd web
npm run build
npx wrangler pages deploy dist --project-name xg-shot-explorer
```

The first time, Wrangler asks you to sign in to Cloudflare and creates the
project. The site is then at `https://xg-shot-explorer.pages.dev`, or at a
similar address if that name is taken.

## What's in the repo

| Path | What it is |
|---|---|
| `build.R` | Turns the files in `data/` into the site's Parquet tables |
| `web/` | The site: React, Vite and DuckDB-WASM |
| `docs/data.md` | What each table holds, and notes on the data |

## Licence and data terms

The code is under the [MIT licence](LICENSE).

The football data is not. It comes from [StatsBomb Open Data](https://github.com/hudl/open-data)
and is used under the [StatsBomb Public Data User Agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf):

- The data belongs to StatsBomb. No data files are kept in this repository.
- It may not be sold or used commercially, so the site carries no ads or paid features.
- Any published analysis must credit StatsBomb with their logo. The site's footer does this.
- Conclusions drawn here are ours, not StatsBomb's.

xG Shot Explorer is not affiliated with or endorsed by StatsBomb or Hudl.
