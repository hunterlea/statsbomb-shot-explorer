# Statsbomb-XG-Tool — plan

Two halves to one tool. The R side stores the data. The browser side explores
it. They share the same files and the same query language, so neither is a
separate project.

---

## The shape of it

```
                    build.R   (R)
                       |
                       |  writes
                       v
              data/*.parquet          <- the only thing shared
                       ^
                       |  reads
              +--------+--------+
              |                 |
        ask.R  (R)      browser tool
                       (DuckDB-WASM)
```

Both sides run DuckDB. **The same SQL works in both**, with no translation.
That is the point of choosing DuckDB: a query written once runs in R, in the
browser, and in Alan's own project.

```sql
-- works in ask.R, in the browser, and in his pipeline
SELECT shot_type, COUNT(*) AS shots, ROUND(AVG(goal), 4) AS conversion
FROM 'data/shots.parquet'
WHERE shot_type <> 'Penalty'
GROUP BY shot_type ORDER BY shots DESC
```

He does not need the browser tool to benefit. It is just a nicer way to reach
the same answers.

---

## Part 1 — the R pipeline

Status: two files, working.

| File | Does |
|---|---|
| `build.R` | Downloads StatsBomb's free data, writes Parquet |
| `ask.R` | Worked examples of asking questions about it |

### What gets stored

| File | Rows | Size | What it is |
|---|---|---|---|
| `shots.parquet` | ~70,000 | ~5 MB | One row per shot |
| `freeze_frames.parquet` | ~180,000 | ~3 MB | One row per player, at the moment of a shot |
| `matches.parquet` | 2,254 | <1 MB | One row per match |
| `competitions.parquet` | 80 | <1 MB | One row per competition-season |

Roughly **10 MB total**. The 13 GB is the raw JSON in `downloads/`, which is
only needed to rebuild and can be deleted afterwards.

### How it works

DuckDB reads StatsBomb's JSON directly and writes Parquet. The SQL in `build.R`
*is* the pipeline — no cleaning functions, no per-match loop, no list-column
wrangling. His equivalent is ~600 lines of R mostly doing this kind of
shuffling.

The freeze frames are the interesting part. StatsBomb embed them as a tangled
list inside each shot. One `unnest()` pulls them apart into one row per player,
and `COPY` writes them out flat.

### Tasks

- [x] Match and competition lists
- [x] Event download, resumable
- [x] `shots.parquet`
- [x] `freeze_frames.parquet`
- [ ] **Fix: add `WHERE e.type.name = 'Shot'` to the `shots.parquet` query.**
      It is missing, so the file holds all ~4,101 events per match instead of
      the ~31 shots. One line. No re-download needed — the JSON stays on disk.
      Do this before anything reads `shots.parquet`.
- [ ] Optional: pre-compute the features his `spatial_lit` tier needs
      (`DefendersInCone`, `density`, `DistToKeeper`, …) so his model runs
      unchanged. These come from StatsBombR's `allclean()`, which we do not use.
      Only worth doing if he asks.

---

## Part 2 — what Alan actually gets

Three things, in order of value.

**1. Parquet instead of `.rds`.** Same information, readable from anything,
loads in milliseconds. One line changes in his pipeline.

**2. Freeze frames already unnested.** His `shot.freeze_frame` is a nested list
he loops over to get anything out of. Ours is a flat table, so his spatial
features become a `GROUP BY`:

```sql
-- his version: a loop over ~100k nested freeze frames
-- ours:
SELECT shot_id,
       COUNT(*) FILTER (WHERE is_defender) AS defenders,
       COUNT(*) FILTER (WHERE is_defender
         AND sqrt(pow(x - shot_x, 2) + pow(y - shot_y, 2)) <= 1.1) AS within_1m
FROM freeze_frames GROUP BY shot_id
```

Probably worth more than the speed, because a new spatial idea goes from an
afternoon to one line.

**3. His data's limits made visible.** Premier League and Serie A have zero
freeze frames — 760 of his 2,254 matches. Only 300 matches have them, about
13%. Invisible in his pipeline, obvious in a table. A limitations-section
sentence written with confidence rather than hope.

---

## Part 3 — the browser tool

Goal: `git clone` → `npm install` → `npm run dev` → browser opens. No R
needed. The Parquet lives in a GitHub Release.

### Phase 1 — does it work at all? (de-risk)

The only question: can DuckDB-WASM read our Parquet and render dots in the
right places?

**Known risk.** From duckdb/duckdb-wasm discussion #2107 (Sept 2025), the
default WASM build **downloads the entire file** for any query, even
`LIMIT 10`. Range requests only work via the newer http backend:

```
SET builtin_httpfs = false;
LOAD httpfs;
```

For us that is survivable — 10 MB, once per session, not the 1 GB problem in
that thread. But it must be proven before anything is built on top.

Phase 1 deliverables, and nothing else:
- DuckDB-WASM boots, queries `shots.parquet`
- Pitch renders, dots land at the right coordinates
- Click a dot → xG, outcome, player

No filters. No styling. If this is not compelling, nothing after it will be.

**Also keep in mind:** many small Parquet files cause an HTTP request
explosion. Keep one file per table. Do not shard.

### Phase 2 — filters

Competition, season, shot type, body part, goal or not. This is where it stops
being a picture and becomes a tool.

### Phase 3 — measures and heatmaps

The most valuable part. A dropdown of saved spatial measures, each one a saved
snippet of SQL, plus a free-text box for his own.

His example: angle from the goalkeeper to the ball and shooter. Today that means
editing R and waiting. Here it is one line typed into a box, and the heatmap
redraws.

This is what makes it his tool rather than ours — new features do not need me.

### Making it feel good

Not the rendering library. These five, roughly in order of impact:

1. **Never put per-dot position in React state.** Hovering re-renders 2,000
   components and feels cheap. Draw the dots once; update one tooltip element.
2. **Animate `transform`, not `x`/`y`.** Transforms are GPU-accelerated.
3. **Debounce filters ~150 ms.** Dragging a slider should not fire 30 queries.
4. **Let dots move when filters change** instead of vanishing and reappearing.
   Animate survivors, fade the rest. Cheap, and it makes the tool feel
   considered.
5. **Instant hover, instant tooltip.** No delay, no spinner, no transition on
   the tooltip. Transitions belong on the plot.

Design: one accent colour for goals, greys for everything else, monochrome
pitch. The data carries the only colour on screen. Football tools get ugly fast
because there is so much to colour in.

### Libraries

| Package | Why |
|---|---|
| `vite` + `react` + `typescript` | Runner, UI, types |
| `@duckdb/duckdb-wasm` | The database, in the browser |
| `apache-arrow` | Its result format |
| `deck.gl` | WebGL dots — SVG/DOM cannot do tens of thousands smoothly |
| `d3-contour` | Point density into smooth heatmap bands |
| `d3-scale` | Colour and size scales |
| `@tanstack/react-virtual` | Renders visible table rows only |
| `zustand` | Filter state. ~1 KB, no boilerplate |
| `nuqs` | Filter state in the URL, typed — shareable links |
| `lucide-react` | Icons, tree-shakeable |
| `zod` | Validate query results against a shape |
| `tailwind` | Styling |

No football-pitch component exists worth using (searched — only React Native
lineup packages), so the pitch is hand-drawn SVG.

**TypeScript everywhere, `strict`.** Filter state and query results flow between
DuckDB, the URL and components. Without types a renamed column is a silent
`undefined` at runtime. For a tool Alan is meant to read and extend, that is the
difference between "I see what broke" and "nothing happens".

### Structure

```
src/
  db/          DuckDB setup, one connection, file paths
  types.ts     what each query returns — the self-documenting part
  queries/     the SQL, one file per question
  filters/     filter state in the URL
  components/
    Pitch/     the SVG pitch
    Shots/     dots, via deck.gl
    Density/   heatmap layer behind them
    FilterBar/ competition, season, shot type, outcome, body part
    Table/     rows behind the plot
    Measures/  saved measures + free-text box
  App.tsx
```

---

## Decisions made

- **Start from scratch**, not a copy of Alan's code. His live pipeline is a
  half-finished migration with two 0-byte files, and his repo carries mixed
  authorship. The reasoning in his comments is what is worth carrying forward,
  re-derived in our own words.
- **Two lanes, not one.** `arrow` + `dplyr` for building, DuckDB for querying.
  Do not use DuckDB for ETL — round trips are slow and gain nothing.
- **Download his sample only** (2,254 matches) rather than all 3,961. He asked
  for parity, and it cuts the download meaningfully.
- **No modelling.** `ask.R` ends with a table shaped like `shots_model.rds` so
  he can run his own models if he wants. That is the line between helping and
  doing his thesis.

## Open questions

- Does DuckDB-WASM read our Parquet cleanly over HTTP? (Phase 1 answers this.)
- Does he want `shots_model.rds`'s derived features reproduced, or is the flat
  table enough?
- Should the tool be published to GitHub Pages, or just run locally?