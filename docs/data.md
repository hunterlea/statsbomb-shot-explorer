# The data

`Rscript build.R` reads the modelling pipeline's saved R files in `data/` and
writes five Parquet tables there. `web/setup.sh` copies them into the site.
Nothing is downloaded, and the model features and predictions are copied as
the pipeline saved them, so the site always agrees with the models. Only a few
display columns are worked out here: `season_start`, `excluded_reason` and
`ball_speed`.

## The tables

Row counts are from the 28 Nov 2026 build and change if the pipeline does.

| File | Rows | What it is |
|---|---|---|
| `shots.parquet` | 101,227 | Every open-data shot, with the 54 model features for modelled shots |
| `freeze_frames.parquet` | 1,305,746 | One row per player, at the moment of a shot |
| `predictions.parquet` | 62,037 | xG from every model, for each modelled shot |
| `matches.parquet` | 3,961 | One row per match |
| `competitions.parquet` | 80 | One row per competition and season |

## The modelling set

62,037 shots are in the modelling set: men's competitions, open play, keeper
visible in the freeze frame, on camera, and every feature present.
`in_model_set` marks them, and `excluded_reason` says why any other shot is
left out (women's competition, penalty, set piece, off camera, no keeper in
frame, or other reason). Shots outside the set keep their location, outcome,
freeze frame and StatsBomb xG, but have no model features or model xG.

The features are copied from `shots_model.rds` under the pipeline's own
column names (`shot_angle`, `distance.ToD1.360` and so on). A few already
exist on the shot under StatsBomb's shorter names: `body_part`,
`play_pattern`, `technique`, `minute`, `period`, `under_pressure`, `x` and `y`.

## Model xG

`predictions.parquet` has one column per model, `xg_m1_logit` to
`xg_m5_xgb`, for models M1 (standard) to M5 (full), as logistic regression and
XGBoost. `set` says whether the shot was used to train the models or held out
to test them. A training shot's xG comes from a model that saw it, so it is
a little optimistic. `xg_m5_xgb_oof` holds an out-of-fold M5 value when
`predictions_oof.rds` was available, and is empty otherwise.

The pitch is 120 by 80 yards, so 1 metre is about 1.1 units. The shooting team
always attacks towards x = 120.

## Two things worth knowing about freeze frames

**`has_360` does not mean what it looks like.** It marks the 426 matches that
StatsBomb lists as having separate 360 data. That is a different dataset from
the freeze frames in the event files, which this project uses, so do not use
`has_360` to reason about which shots have a freeze frame. Those frames have a
median of 13 players.

**Whether the non-360 freeze frames are camera observations or partly
reconstructed is unconfirmed.** StatsBomb say they collect a freeze frame for
every event, which suggests the same thing, but that should be checked in their
data documentation before any analysis depends on it. If those frames are
modelled, features like `nearest_defender` are partly measuring their model.

