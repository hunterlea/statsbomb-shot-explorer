# Statsbomb-XG-Tool

Stores StatsBomb football data as Parquet and queries it with DuckDB.

Faster than `.rds` files, and readable from R, the browser, Python or Excel
without converting anything.

## Start here

| File | What it does |
|---|---|
| `build.R` | Downloads the data and saves it as Parquet. Run once. |
| `ask.R` | Worked examples of asking questions about it. |
| `web/` | The same data in a browser. See `web/README.md`. |

```bash
Rscript build.R sample     # 2,254 matches, about 35 minutes
Rscript build.R            # all 3,961 matches, about 60 minutes
Rscript ask.R
```

Safe to re-run. Anything already downloaded is skipped, so if it stops, run it
again and it picks up where it left off.

### Packages

```r
install.packages(c("DBI", "duckdb", "dplyr", "jsonlite", "ggplot2"))
```

Once per computer. DuckDB's JSON reader is installed automatically on first run.

## What gets built

| File | Rows | What it is |
|---|---|---|
| `shots.parquet` | 56,799 | One row per shot, including the spatial measures below |
| `freeze_frames.parquet` | ~736,000 | One row per player, at the moment of a shot |
| `matches.parquet` | 3,961 | One row per match |
| `competitions.parquet` | 80 | One row per competition and season |

About 10 MB in total. The 6.7 GB in `downloads/` is the raw JSON, only needed
to rebuild, and is safe to delete afterwards.

### The spatial measures

`build.R` works these out in advance and puts them on `shots.parquet`, so they
are ordinary columns you can filter and sort on:

| Column | Meaning |
|---|---|
| `distance_to_keeper` | Yards from the ball to the goalkeeper |
| `angle_to_goal` | Degrees from the ball to the middle of the goal |
| `nearest_defender` | Yards to the closest defender |
| `defenders_in_box` | Defenders inside the 18-yard box |
| `keeper_off_line` | Keeper more than 2 yards off their line |
| `goalkeeper_name` | Name of the goalkeeper |

They are null for shots with no freeze frame, which is 801 of 56,799.

The pitch is 120 by 80 yards, so 1 metre is about 1.1 units.

### Sanity check on those measures

Goals have the keeper **9.77 yards** away on average. Non-goals have him
**16.97** yards away. Closer keeper, more likely goal.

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
regression, filtered to the sample used in the thesis (male, senior, from 2015
onwards, no penalties).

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
data documentation before a thesis chapter depends on it. If those frames are
modelled, features like `nearest_defender` are partly measuring their model.

## Scratch folder

`downloads/` holds the original JSON. Safe to delete once `build.R` has
finished — nothing else needs it.