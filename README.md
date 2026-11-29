# xG Shot Explorer

Stores StatsBomb football shots, freeze frames and xG model results as Parquet,
and queries them with DuckDB from R or the browser.

## Start here

| File | What it does |
|---|---|
| `build.R` | Turns the saved modelling data in `data/` into Parquet. Run once. |
| `ask.R` | Worked examples of asking questions about it. |
| `web/` | The shot explorer, in a browser. Run `web/setup.sh`. |

```bash
Rscript build.R            # about a minute, no downloads
Rscript ask.R
cd web && ./setup.sh && npm run dev
```

### What `build.R` needs

The xG modelling pipeline's saved R files, copied into `data/`:
`shots_comp_info.rds`, `shots_cleaned.rds`, `shots_model.rds`,
`predictions.rds` and `Comp_Match_Data.RData`, plus `predictions_oof.rds` if
there is one. They are large and are never committed; `data/` is gitignored.

### Packages

```r
install.packages(c("DBI", "duckdb", "dplyr", "tidyr", "ggplot2"))
```

## What gets built

| File | Rows | What it is |
|---|---|---|
| `shots.parquet` | 101,227 | Every open-data shot, with the 54 model features for modelled shots |
| `freeze_frames.parquet` | 1,305,746 | One row per player, at the moment of a shot |
| `predictions.parquet` | 62,037 | xG from every model, for each modelled shot |
| `matches.parquet` | 3,961 | One row per match |
| `competitions.parquet` | 80 | One row per competition and season |

### The modelling set

62,037 shots are in the modelling set: men's competitions, open play, keeper
visible in the freeze frame, on camera, and every feature present.
`in_model_set` marks them, and `excluded_reason` says why any other shot is
left out (women's competition, penalty, set piece, off camera, no keeper in
frame, missing feature). Shots outside the set keep their location, outcome,
freeze frame and StatsBomb xG, but have no model features or model xG.

The features are copied from `shots_model.rds` under the pipeline's own
column names (`shot_angle`, `distance.ToD1.360` and so on). A few already
exist on the shot under StatsBomb's shorter names: `body_part`,
`play_pattern`, `technique`, `minute`, `period`, `under_pressure`, `x` and `y`.

### Model xG

`predictions.parquet` has one column per model, `xg_m1_logit` to
`xg_m5_xgb`, for models M1 (standard) to M5 (full), as logistic regression and
XGBoost. `set` says whether the shot was used to train the models or held out
to test them. A training shot's xG comes from a model that saw it, so it is
a little optimistic. `xg_m5_xgb_oof` holds an out-of-fold M5 value when
`predictions_oof.rds` was available, and is empty otherwise.

The pitch is 120 by 80 yards, so 1 metre is about 1.1 units. The shooting team
always attacks towards x = 120.

## Learning the SQL

If you know tidyverse R, this is the whole translation:

| tidyverse R | SQL |
|---|---|
| `filter(x == 1)` | `WHERE x = 1` |
| `select(a, b)` | `SELECT a, b` |
| `group_by(a) \|> summarise(n = n())` | `GROUP BY a` ... `COUNT(*) AS n` |
| `arrange(desc(x))` | `ORDER BY x DESC` |
| `head(5)` | `LIMIT 5` |
| `distinct()` | `DISTINCT` |
| `filter(x %in% c(1, 2))` | `WHERE x IN (1, 2)` |
| `filter(x > 1 & y < 5)` | `WHERE x > 1 AND y < 5` |

```r
db_query("
  SELECT shot_type, COUNT(*) AS shots
  FROM 'data/shots.parquet'
  WHERE shot_type <> 'Penalty'
  GROUP BY shot_type ORDER BY shots DESC
")
```

## If you want to run a model

The last chunk of `ask.R` builds a table ready to hand to XGBoost or a logistic
regression, filtered to the modelling sample (male, senior, from 2015 onwards, no
penalties).

No models are run here. This stores the data and answers questions about it.

## Where the data comes from

StatsBomb's free data on GitHub: <https://github.com/hudl/open-data>
No login needed. 3,961 matches across 80 competitions.

## Two things worth knowing

**`has_360` does not mean what it looks like.** It marks the 426 matches that
have a separate `three-sixty/` file on disk. That is a different dataset from
the freeze frames in the event files, which this project uses. Shot freeze
frames are present for **all 2,255 downloaded matches**, including all 418
Premier League and all 381 Serie A matches, at a median of 13 players.

`three-sixty/` was never downloaded, so do not use `has_360` to reason about
what is in this database.

**Whether the non-360 freeze frames are camera observations or partly
reconstructed is unconfirmed.** StatsBomb say they collect a freeze frame for
every event, which suggests the same thing, but that should be checked in their
data documentation before any analysis depends on it. If those frames are
modelled, features like `nearest_defender` are partly measuring their model.

## Scratch folder

`downloads/` holds the original JSON. Safe to delete once `build.R` has
finished — nothing else needs it.

## Licence and data terms

The code is under the [MIT licence](LICENSE).

The football data is not. It comes from [StatsBomb Open Data](https://github.com/hudl/open-data)
and is used under the [StatsBomb Public Data User Agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf):

- The data belongs to StatsBomb. No data files are kept in this repository.
- It may not be sold or used commercially, so the site carries no ads or paid features.
- Any published analysis must credit StatsBomb with their logo. The site's footer does this.
- Conclusions drawn here are ours, not StatsBomb's.

xG Shot Explorer is not affiliated with or endorsed by StatsBomb or Hudl.
