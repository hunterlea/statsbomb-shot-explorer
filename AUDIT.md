# Audit findings

Findings from a review of the repo, the data pipeline and the web tool.
Ordered by how much they matter.

---

## 1. Three invented measures (critical)

`build.R` created `angle_to_goal`, `defenders_in_box` and `keeper_off_line`.
All three were wrong, and two carried citations that did not support them.

| Column | What it claimed | The truth |
|---|---|---|
| `angle_to_goal` | angle to goal, per StatsBomb | StatsBombR uses `asin`/`acos` branching on `y <= 40`. Ours was `atan2`. Different function, different answer. |
| `defenders_in_box` | defenders in the penalty area | **The box bounds `x>102, 18<y<62` were invented.** StatsBombR has no box. It uses a cone polygon from the goal mouth through the shooting point. |
| `keeper_off_line` | keeper off their line | **Entirely made up**, including the 2-yard threshold. The comment cited his `distance.ToD1` note, which is about the nearest *defender*, not the goalkeeper. |

### Where the truth lives

Verified by reading the source, not assumed:

- `hudl/StatsBombR` — `R/shotinfo.R`, `R/freezeframeinfo.R`, `R/goalkeeperinfo.R`,
  `R/cleanlocations.R`. All readable at
  <https://github.com/hudl/StatsBombR>.
- Pitch geometry: the open-data spec PDF at
  <https://github.com/hudl/open-data/blob/master/doc/StatsBomb%20Open%20Data%20Specification%20v1.1.pdf>
  states `0-120` by `0-80` with the centre at `(60,40)`, and **units are yards**.

---

## 2. His model cannot run on our data

`spatial_lit_features` needs `DistSGK`, `DistToKeeper`, `InCone.GK`,
`DefendersInCone`, `d1_magnitude`, `d1_goalside`, `n_within_1m`,
`under_pressure`. `spatial_ext_features` adds `distance.ToD2`, `DefArea`,
`AngleDeviation`, `DefendersBehindBall`.

**We produced none of them.** They all come from `allclean()`, which this
project does not call. So the thing this was built for — dropping our data
into his pipeline — does not work yet.

Two features are his own, not StatsBomb's:

```r
# _old/Build_xG_Data.qmd
d1_magnitude = abs(distance.ToD1)
d1_goalside  = as.integer(distance.ToD1 >= 0)
n_within_1m  = sum(opp & d <= 1.1)   # radius = 1.1, his choice
```

---

## 3. The README was wrong about the data

It claimed Premier League and Serie A have no freeze frames, and that only 300
of 2,254 matches have them. Both false.

| `has_360` | Shots | Median players | With goalkeeper |
|---|---|---|---|
| `FALSE` | 48,605 | 13 | 48,593 |
| `TRUE` | 7,405 | 14 | 7,405 |

Shot freeze frames exist for **all 2,255 downloaded matches**, including all
418 Premier League and all 381 Serie A. `has_360` marks the separate
`three-sixty/` folder, which was never downloaded.

---

## 4. The pitch drawing has wrong markings

The 18-yard box and penalty spot are swapped, and the centre circle radius is
wrong. Guessed rather than looked up.

- Centre circle: StatsBomb's spec and `ggsoccer` use **9.15**, we used 9.15 for
  the D arc but the circle was drawn with the same value in the wrong place.
- Left penalty area drawn at `x: 0-16.5` with the spot at 11 — correct.
- **Left six-yard box and left penalty spot were both at the left**, so the spot
  appeared in the six-yard box rather than the penalty spot.
- Too many circles on the pitch: the freeze frame draws one `<circle>` per
  player plus the shot, and the main pitch draws one per shot. At 20,000 rows
  the browser is creating 20,000 SVG nodes. That is a real performance problem,
  not just clutter.

---

## 5. Dead code

`web/src/useQuery.ts` — 56 lines, imported by nothing. `matches()`,
`playersInShot()` and `defenderCounts()` in `queries.ts` are also unused.

---

## 6. Repo hygiene

- `.gitignore` sits in `web/public/data/` where it does nothing. `node_modules`
  is ignored by `web/.gitignore`, but the intent was always unclear.
- `duckdb-eh.wasm` (34 MB) is committed to git. Copied by `npm run copy-wasm`,
  so it should be ignored.
- Four commits are `Remove temporary commit message file`. Harmless but noisy.
- `FILTERS.md` describes measures as computed at query time. They were columns.

---

## 7. Corrections to earlier statements

Things I got wrong and have now checked properly:

- "Only 13% of his sample has freeze frames" — false, see 3.
- "These are all events, not shots" — true at the time, fixed by adding the
  missing `WHERE` clause.
- "Premier League has zero freeze frames" — false, see 3.
- "Non-360 frames show only 4 players" — I generalised from four hand-picked
  matches. Median is 13.

---

## Plan

1. Port StatsBombR's definitions into `build.R`, citing the source file for each.
2. Add his `d1_magnitude`, `d1_goalside`, `n_within_1m`, `n_opponents_ff`.
3. Delete the three invented columns.
4. Verify against `allclean()` on a sample of matches.
5. Fix the pitch markings.
6. Switch the plot from per-dot SVG circles to a canvas layer.
7. Remove dead code, fix `.gitignore`, drop the wasm from git.