# =============================================================================
#  build.R  --  turns the modelling data into the explorer's Parquet tables
#
#  WHAT IT DOES
#    Reads the saved R files from the xG modelling pipeline (in data/) and
#    writes five Parquet tables for the explorer and for ask.R:
#
#      shots.parquet          one row per shot, every open-data shot, with
#                             where the ball ended (end_x, end_y, end_z)
#      freeze_frames.parquet  one row per player in a shot's freeze frame
#      predictions.parquet    one row per modelled shot, xG from every model
#      matches.parquet        one row per match
#      competitions.parquet   one row per competition and season
#
#    Nothing is downloaded and no feature is recalculated. The model features
#    and predictions are copied exactly as the pipeline saved them, so the
#    explorer always agrees with the models.
#
#  HOW TO RUN
#    Rscript build.R
#
#  WHAT IT NEEDS IN data/
#    shots_comp_info.rds    every shot, with its freeze frame
#    shots_cleaned.rds      men's shots, no penalties, with keeper position
#    shots_model.rds        the modelling set, with all 54 model features
#    predictions.rds        xG for every model and every modelled shot
#    Comp_Match_Data.RData  the competition and match lists
#    predictions_oof.rds    optional: out-of-fold XGBoost M5 xG
#
#  None of these are in git, and neither is anything this writes.
# =============================================================================

suppressPackageStartupMessages({
  library(DBI)
  library(duckdb)
  library(dplyr)
})

DATA <- "data"

need <- c("shots_comp_info.rds", "shots_cleaned.rds", "shots_model.rds",
          "predictions.rds", "Comp_Match_Data.RData")
missing_files <- need[!file.exists(file.path(DATA, need))]
if (length(missing_files) > 0) {
  stop("Missing from data/: ", paste(missing_files, collapse = ", "))
}

# DuckDB is only used to write the Parquet files, with proper UUID, DATE and
# BIGINT types. shared_home = FALSE keeps it from writing to the home folder.
db <- dbConnect(duckdb::duckdb(shared_home = FALSE))

write_table <- function(df, name, select_sql) {
  duckdb_register(db, "tmp", df)
  path <- file.path(DATA, paste0(name, ".parquet"))
  dbExecute(db, paste0(
    "COPY (SELECT ", select_sql, " FROM tmp) TO '", path,
    "' (FORMAT PARQUET, COMPRESSION zstd)"
  ))
  duckdb_unregister(db, "tmp")
  cat(sprintf("  %-22s %8s rows\n", paste0(name, ".parquet"),
              format(nrow(df), big.mark = ",")))
}

cat("\n=== Reading the modelling data ===\n")

load(file.path(DATA, "Comp_Match_Data.RData"))   # gives Comp and Matches
all_shots <- readRDS(file.path(DATA, "shots_comp_info.rds"))
cleaned   <- readRDS(file.path(DATA, "shots_cleaned.rds"))
model     <- readRDS(file.path(DATA, "shots_model.rds"))
preds     <- readRDS(file.path(DATA, "predictions.rds"))

cat("  ", format(nrow(all_shots), big.mark = ","), "shots,",
    format(nrow(model), big.mark = ","), "in the modelling set\n")

cat("\n=== Writing the Parquet files ===\n")


# =============================================================================
#  Competitions and matches
# =============================================================================

write_table(Comp, "competitions", "
  CAST(competition_id AS BIGINT) AS competition_id,
  CAST(season_id AS BIGINT)      AS season_id,
  country_name, competition_name, competition_gender,
  CAST(competition_youth AS BOOLEAN)         AS competition_youth,
  CAST(competition_international AS BOOLEAN) AS competition_international,
  season_name,
  CAST(match_updated AS VARCHAR)       AS match_updated,
  CAST(match_updated_360 AS VARCHAR)   AS match_updated_360,
  CAST(match_available_360 AS VARCHAR) AS match_available_360,
  CAST(match_available AS VARCHAR)     AS match_available
")

matches <- Matches |>
  transmute(
    match_id,
    match_date,
    competition_name   = competition.competition_name,
    country_name       = competition.country_name,
    season_name        = season.season_name,
    # "2015/2016" -> 2015, so "from 2015" is a simple comparison
    season_start       = as.integer(substr(season.season_name, 1, 4)),
    competition_gender,
    competition_youth,
    has_360            = !is.na(match_status_360) & match_status_360 == "available"
  )

write_table(matches, "matches", "
  CAST(match_id AS BIGINT)     AS match_id,
  CAST(match_date AS DATE)     AS match_date,
  competition_name, country_name, season_name,
  CAST(season_start AS BIGINT) AS season_start,
  competition_gender,
  CAST(competition_youth AS BOOLEAN) AS competition_youth,
  has_360
")


# =============================================================================
#  Freeze frames
# =============================================================================
#
# Each shot carries its freeze frame as a small data frame. Here they are
# stacked into one table with one row per player. Coordinates are StatsBomb's
# as given: 120 by 80 yards, the shooting team attacking towards x = 120.

has_ff <- !vapply(all_shots$shot.freeze_frame, is.null, logical(1))

frames <- bind_rows(lapply(which(has_ff), function(i) {
  ff  <- all_shots$shot.freeze_frame[[i]]
  loc <- ff$location
  data.frame(
    shot_id     = all_shots$id[i],
    match_id    = all_shots$match_id[i],
    player_id   = ff$player.id,
    player_name = ff$player.name,
    position_id = ff$position.id,
    position    = ff$position.name,
    teammate    = ff$teammate,
    x           = vapply(loc, `[`, numeric(1), 1),
    y           = vapply(loc, `[`, numeric(1), 2),
    shot_x      = all_shots$location[[i]][1],
    shot_y      = all_shots$location[[i]][2]
  )
}))

write_table(frames, "freeze_frames", "
  CAST(shot_id AS UUID)       AS shot_id,
  CAST(match_id AS BIGINT)    AS match_id,
  CAST(player_id AS BIGINT)   AS player_id,
  player_name,
  CAST(position_id AS BIGINT) AS position_id,
  position, teammate, x, y, shot_x, shot_y,
  NOT teammate                AS is_defender
")

# The keeper's name, for the shot sheet. Every shot with a keeper in frame
# gets one, inside the modelling set or not.
keeper_names <- frames |>
  filter(!teammate, position == "Goalkeeper") |>
  group_by(shot_id) |>
  summarise(player_name_GK = first(player_name), .groups = "drop")


# =============================================================================
#  Shots
# =============================================================================
#
# Every open-data shot is kept, not only the modelling set. A shot outside the
# set says why in excluded_reason, checked in the order the pipeline filters:
#
#   Women's competition   only men's competitions are modelled
#   Penalty
#   Set piece             direct free kicks, corners and kick-offs
#   Off camera
#   No keeper in frame
#   Missing feature       one of the 54 model features could not be worked out
#
# Those shots keep their location, outcome, freeze frame and StatsBomb xG, and
# have no model features or model xG.

in_cleaned <- cleaned |> select(id, off_cam, location.x.GK)

# ---- Where the ball ended up ------------------------------------------------
#
# StatsBomb records where each shot ended as end_location: [x, y] or
# [x, y, z]. z is the height in yards where the ball ended: on the goal line
# for goals, posts and shots off target, where the keeper stopped it for
# saves. Blocked and wayward shots have no z. There is no path in
# between: no peak height, no curl, no speed reading.
#
# ball_speed is the one thing derived here: the straight distance on the
# ground from the shot to its end, divided by the event's duration, in yards
# per second. It is the same sum as StatsBombR's avevelocity. duration is
# recorded loosely (some shots last a few hundredths of a second), so a few
# per cent of values are impossible; the explorer only shows speeds between
# 3 and 45 metres per second. It happens after the shot, so it is never a
# model feature.

end_part <- function(v, i) {
  if (is.null(v) || length(v) < i) NA_real_ else as.numeric(v[[i]])
}

shots <- all_shots |>
  transmute(
    shot_id          = id,
    match_id,
    period, minute, second, possession,
    event_index      = index,
    play_pattern     = play_pattern.name,
    team             = team.name,
    player_id        = player.id,
    player_name      = player.name,
    position         = position.name,
    under_pressure,
    x                = vapply(location, `[`, numeric(1), 1),
    y                = vapply(location, `[`, numeric(1), 2),
    end_x            = vapply(shot.end_location, end_part, numeric(1), 1),
    end_y            = vapply(shot.end_location, end_part, numeric(1), 2),
    end_z            = vapply(shot.end_location, end_part, numeric(1), 3),
    duration,
    shot_type        = shot.type.name,
    body_part        = shot.body_part.name,
    technique        = shot.technique.name,
    outcome          = shot.outcome.name,
    goal             = as.integer(shot.outcome.name == "Goal"),
    statsbomb_xg     = shot.statsbomb_xg,
    has_freeze_frame = has_ff,
    competition_gender
  ) |>
  left_join(in_cleaned, by = c("shot_id" = "id")) |>
  mutate(
    in_model_set    = shot_id %in% model$id,
    excluded_reason = case_when(
      in_model_set                ~ NA_character_,
      competition_gender != "male" ~ "Women's competition",
      shot_type == "Penalty"      ~ "Penalty",
      shot_type != "Open Play"    ~ "Set piece",
      off_cam %in% TRUE           ~ "Off camera",
      is.na(location.x.GK)        ~ "No keeper in frame",
      TRUE                        ~ "Missing feature"
    )
  ) |>
  mutate(ball_speed = ifelse(duration > 0,
                             sqrt((end_x - x)^2 + (end_y - y)^2) / duration,
                             NA_real_)) |>
  select(-competition_gender, -off_cam, -location.x.GK) |>
  left_join(keeper_names, by = "shot_id")

# ---- The model features ------------------------------------------------------
#
# Copied from shots_model.rds under the pipeline's own column names, which is
# how the explorer looks them up. A few are already on the shot under
# StatsBomb's shorter names (body_part, minute and so on), so they are not
# added twice. The keeper's position gets the underscore names the explorer
# reads. Yes/no features stored as 0/1 become true/false.

already_on_shot <- c("goal", "shot.statsbomb_xg", "match_id",
                     "shot.body_part.name", "play_pattern.name",
                     "shot.technique.name", "under_pressure", "minute",
                     "period", "location.x", "location.y",
                     "duration", "avevelocity")

flags <- c("gk_in_triangle", "shot.first_time", "shot.aerial_won",
           "shot.one_on_one", "shot.open_goal", "is_home", "weak_foot",
           "shot.follows_dribble", "is_rebound", "d1_goalside")

features <- model |>
  select(-any_of(already_on_shot)) |>
  rename(location_x_GK = location.x.GK, location_y_GK = location.y.GK) |>
  mutate(
    across(where(is.factor), as.character),
    across(all_of(flags), ~ .x == 1)
  )

shots <- shots |> left_join(features, by = c("shot_id" = "id"))

# Quote every column name, since many have dots in them.
feature_cols <- setdiff(names(features), "id")
write_table(shots, "shots", paste(
  "CAST(shot_id AS UUID) AS shot_id,",
  "CAST(match_id AS BIGINT) AS match_id,",
  "CAST(period AS BIGINT) AS period, CAST(minute AS BIGINT) AS minute,",
  "CAST(second AS BIGINT) AS second, CAST(possession AS BIGINT) AS possession,",
  "CAST(event_index AS BIGINT) AS event_index,",
  "play_pattern, team, CAST(player_id AS BIGINT) AS player_id, player_name,",
  "position, under_pressure, x, y, end_x, end_y, end_z,",
  "duration, ball_speed, shot_type, body_part, technique, outcome,",
  "goal, statsbomb_xg, has_freeze_frame, in_model_set, excluded_reason,",
  "player_name_GK,",
  paste0('"', feature_cols, '"', collapse = ", ")
))


# =============================================================================
#  Predictions
# =============================================================================
#
# One row per modelled shot, one column per model:
#
#   xg_m<N>_logit   logistic regression, model N
#   xg_m<N>_xgb     XGBoost, model N
#   xg_m5_xgb_oof   XGBoost M5, out of fold (empty if that file is missing)
#
# The pipeline's model names map to the explorer's like this.

tiers <- c(std = "m1", std_ff = "m2", std_ctx = "m3", std_ctx_ff = "m4", full = "m5")
model_short <- c(logistic = "logit", xgboost = "xgb")

stopifnot(all(setdiff(unique(preds$tier), "statsbomb") %in% names(tiers)))

wide <- preds |>
  filter(model != "statsbomb") |>
  mutate(column = paste0("xg_", tiers[tier], "_", model_short[model]),
         pred = as.numeric(pred)) |>
  select(id, set, column, pred) |>
  tidyr::pivot_wider(names_from = column, values_from = pred)

# set is "train" or "test". A training shot's value comes from a model that
# saw it, so the explorer marks it "seen in training". The out-of-fold M5
# value, when present, replaces that for M5.
oof_path <- file.path(DATA, "predictions_oof.rds")
if (file.exists(oof_path)) {
  oof <- readRDS(oof_path) |> transmute(id, xg_m5_xgb_oof = as.numeric(pred))
  wide <- wide |> left_join(oof, by = "id")
  cat("  (out-of-fold M5 predictions found and added)\n")
} else {
  wide$xg_m5_xgb_oof <- NA_real_
  cat("  (no predictions_oof.rds: training-shot xG is marked in-sample)\n")
}

model_cols <- c(paste0("xg_", rep(tiers, each = 2), "_", c("logit", "xgb")),
                "xg_m5_xgb_oof")

write_table(wide, "predictions", paste(
  "CAST(id AS UUID) AS shot_id, set,",
  paste(model_cols, collapse = ", ")
))


# =============================================================================
#  Checks
# =============================================================================

cat("\n=== Checks ===\n\n")

check <- function(ok, what) {
  cat(sprintf("  %s  %s\n", if (ok) "ok  " else "FAIL", what))
  if (!ok) stop("Check failed: ", what)
}

q <- function(sql) dbGetQuery(db, sql)

counts <- q("
  SELECT COUNT(*) AS shots, COUNT(DISTINCT shot_id) AS ids,
         SUM(CAST(in_model_set AS INT)) AS modelled
  FROM 'data/shots.parquet'")
check(counts$shots == nrow(all_shots), "one row per open-data shot")
check(counts$ids == counts$shots, "shot ids are unique")
check(counts$modelled == nrow(model), "every modelled shot is flagged")

orphans <- q("
  SELECT COUNT(*) AS n FROM 'data/predictions.parquet' p
  ANTI JOIN 'data/shots.parquet' s USING (shot_id)")$n
check(orphans == 0, "every prediction matches a shot")

check(nrow(wide) == nrow(model), "one prediction row per modelled shot")

no_match <- q("
  SELECT COUNT(*) AS n FROM 'data/shots.parquet' s
  ANTI JOIN 'data/matches.parquet' m USING (match_id)")$n
check(no_match == 0, "every shot has a match")

# The copied features must equal the pipeline's exactly.
back <- q("SELECT CAST(shot_id AS VARCHAR) AS id, DistToGoal, shot_angle,
                  \"distance.ToD1.360\", goal_blocked
           FROM 'data/shots.parquet' WHERE in_model_set") |>
  inner_join(model |> select(id, DistToGoal, shot_angle,
                             d360 = distance.ToD1.360, goal_blocked),
             by = "id", suffix = c("", ".m"))
check(nrow(back) == nrow(model) &&
        isTRUE(all.equal(back$DistToGoal, back$DistToGoal.m)) &&
        isTRUE(all.equal(back$shot_angle, back$shot_angle.m)) &&
        isTRUE(all.equal(back$`distance.ToD1.360`, back$d360)) &&
        isTRUE(all.equal(back$goal_blocked, back$goal_blocked.m)),
      "feature values match shots_model.rds")

cat("\n--- Shots outside the modelling set ---\n\n")
print(q("
  SELECT excluded_reason, COUNT(*) AS shots
  FROM 'data/shots.parquet' WHERE NOT in_model_set
  GROUP BY 1 ORDER BY 2 DESC"))

cat("\n--- Where the ball ended, by outcome ---\n\n")
print(q("
  SELECT outcome, COUNT(*) AS shots,
         ROUND(AVG(CAST(end_z IS NOT NULL AS INT)), 3) AS has_height,
         ROUND(MEDIAN(ball_speed * 0.9144 * 3.6), 0)  AS median_kmh
  FROM 'data/shots.parquet' GROUP BY 1 ORDER BY 2 DESC"))

cat("\n--- Brier score by model, test shots ---\n\n")
print(q("
  SELECT ROUND(AVG(POW(p.xg_m1_xgb - s.goal, 2)), 4) AS m1_xgb,
         ROUND(AVG(POW(p.xg_m5_xgb - s.goal, 2)), 4) AS m5_xgb,
         ROUND(AVG(POW(p.xg_m5_logit - s.goal, 2)), 4) AS m5_logit,
         ROUND(AVG(POW(s.statsbomb_xg - s.goal, 2)), 4) AS statsbomb
  FROM 'data/predictions.parquet' p JOIN 'data/shots.parquet' s USING (shot_id)
  WHERE p.set = 'test'"))

cat("\n=== Files ===\n")
for (f in c("shots", "freeze_frames", "predictions", "matches", "competitions")) {
  cat(sprintf("  data/%-24s %7.1f MB\n", paste0(f, ".parquet"),
              file.size(file.path(DATA, paste0(f, ".parquet"))) / 1e6))
}

cat("\nNext: cd web && ./setup.sh\n")

dbDisconnect(db, shutdown = TRUE)
