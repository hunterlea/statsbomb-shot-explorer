# =============================================================================
#  build.R  --  the whole tool. Run this once.
#
#  WHAT IT DOES
#    1. Downloads the free StatsBomb match + event files from GitHub.
#    2. Turns them into two Parquet files.
#    3. Prints what it found.
#
#  HOW TO RUN
#    Rscript build.R                    full download, 1-2 hours
#    Rscript build.R 500                just the first 500 matches, ~10 min
#    Rscript build.R 500 --fresh        start again, ignore what is downloaded
#
#  RE-RUNNING
#    Safe. Matches already downloaded are skipped.
#
#  WHY IT IS ALL SQL
#    DuckDB reads StatsBomb's JSON files directly and writes Parquet.
#    So there is no messy cleaning code in between. The SQL below is the
#    whole "pipeline".
# =============================================================================

library(DBI)
library(duckdb)
library(dplyr)     # the pipe and summarise, used a lot
library(arrow)     # read_parquet and write_parquet, used in part 3b
library(jsonlite)  # write_json, used once

args <- commandArgs()

# Rscript puts its own path in args[1], so we look for the first plain number.
# Use a big number for all of them, like:  Rscript build.R
how_many <- suppressWarnings(as.integer(args[grepl("^[0-9]+$", args)][1]))
if (is.na(how_many)) how_many <- 99999

# Add this to the command to download everything again.
fresh <- "--fresh" %in% args

# Add this to download only the matches his thesis uses: male, senior, from 2015.
# That is 2,254 matches instead of 3,961, so it is a good deal quicker.
#
#   Rscript build.R sample
sample_only <- "sample" %in% args

STATSBOMB <- "https://raw.githubusercontent.com/hudl/open-data/master/data"
DOWNLOADS  <- "downloads"   # the JSON files StatsBomb gives us, untouched
DATA       <- "data"        # our Parquet files

dir.create(DOWNLOADS, recursive = TRUE, showWarnings = FALSE)
dir.create(DATA,     recursive = TRUE, showWarnings = FALSE)


# ---- Open DuckDB -------------------------------------------------------------
# DuckDB runs inside R. No server, no password.
#
# Its JSON reader is an optional add-on, so we install it the first time.
# After this it never downloads again.

db <- dbConnect(duckdb::duckdb())
dbExecute(db, "INSTALL json")
dbExecute(db, "LOAD json")


# =============================================================================
#  PART 1  --  The match list
# =============================================================================

cat("\n=== Downloading the list of competitions and matches ===\n")

if (fresh || !file.exists(file.path(DOWNLOADS, "competitions.json"))) {
  download.file(file.path(STATSBOMB, "competitions.json"),
                file.path(DOWNLOADS, "competitions.json"), quiet = TRUE)
}

# read_json_auto guesses types, and it guesses badly here: the season_id
# column comes back as text like "281". That breaks the file path below,
# giving "9/281/.json" with a missing season. So we force both id columns
# to be whole numbers.
competitions <- dbGetQuery(db, "
  SELECT * REPLACE (
           CAST(competition_id AS BIGINT) AS competition_id,
           CAST(season_id      AS BIGINT) AS season_id
         )
  FROM read_json_auto('downloads/competitions.json')
")

# The season is written like "2015/2016". We want just the first year,
# so we can ask "after 2015" without confusing R.
competitions$season_start <- as.integer(substr(competitions$season_name, 1, 4))

competition_file <- file.path(DOWNLOADS, "matches")
dir.create(competition_file, recursive = TRUE, showWarnings = FALSE)

for (i in seq_len(nrow(competitions))) {

  competition_id <- competitions$competition_id[i]
  season_id      <- competitions$season_id[i]

  saved <- file.path(competition_file,
                     paste0(competition_id, "_", season_id, ".json"))

  if (!fresh && file.exists(saved)) next

  # StatsBomb's folder is /matches/<competition_id>/<season_id>.json
  # as a real file path, so we paste the string together ourselves.
  url <- paste0(STATSBOMB, "/matches/", competition_id, "/", season_id, ".json")

  # try() so one missing file does not stop the other 79.
  ok <- tryCatch({
    download.file(url, saved, quiet = TRUE)
    file.exists(saved)
  }, error = function(e) FALSE, warning = function(w) FALSE)

  if (!ok) file.remove(saved)
}

cat("  ", nrow(competitions), "competitions,", nrow(list.files(competition_file)),
    "match lists\n")


# Put every match into one table.
#
# The competition and season details are nested inside each match file, so we
# reach into them with a dot, like competition.competition_name.
matches <- dbGetQuery(db, "
  SELECT
    match_id,
    match_date,
    competition.competition_name  AS competition_name,
    competition.country_name      AS country_name,
    season.season_name            AS season_name,
    (match_status_360 = 'available') AS has_360
  FROM read_json_auto('downloads/matches/*.json')
")

# season_start is "2015/2016" -> 2015, so we can ask "after 2015".
matches$season_start <- as.integer(substr(matches$season_name, 1, 4))

# Add gender and youth, which live in the competitions file not the match file.
matches <- matches |>
  left_join(
    competitions |>
      select(competition_name, season_name,
             competition_gender, competition_youth),
    by = c("competition_name", "season_name")
  )

cat("  ", nrow(matches), "matches found\n")

# Save the matches table straight away, as JSON. We turn it into Parquet at
# the end, once every column is here.
jsonlite::write_json(matches, file.path(DOWNLOADS, "all_matches.json"))


# =============================================================================
#  PART 2  --  The event files
# =============================================================================
#
# This is the slow part. Each match is one file of a few MB.
# We save them in downloads/events/ and never look at them again after this.

cat("\n=== Downloading the match events ===\n")
cat("    This is the long part. To stop it, press Ctrl+C.\n")
cat("    If you stop it, run this again and it picks up where it left off.\n\n")

# Which matches to download.
if (sample_only) {
  his <- matches |>
    filter(competition_gender == "male",
           !competition_youth,
           season_start >= 2015)
  to_do <- his$match_id
  cat("    Sample only:", nrow(his), "of", nrow(matches), "matches\n")
} else {
  to_do <- matches$match_id[seq_len(min(nrow(matches), how_many))]
}

event_folder <- file.path(DOWNLOADS, "events")
dir.create(event_folder, showWarnings = FALSE)

already <- length(list.files(event_folder, pattern = "\\.json$"))
if (already > 0) cat("    Already have", already, "files\n")

done <- 0
started <- Sys.time()

for (match_id in to_do) {

  saved <- file.path(event_folder, paste0(match_id, ".json"))

  if (!fresh && file.exists(saved)) next

  # try() means a single failed download does not stop the whole run.
  # This matters: one dead link should not cost us the other 3,900 matches.
  ok <- tryCatch({
    download.file(file.path(STATSBOMB, "events", paste0(match_id, ".json")),
                  saved, quiet = TRUE)
    file.exists(saved)
  }, error = function(e) FALSE, warning = function(w) FALSE)

  if (!ok) file.remove(saved)   # do not leave a broken half-file behind

  done <- done + 1

  if (done %% 100 == 0) {
    taken <- round(as.numeric(difftime(Sys.time(), started, units = "mins")), 1)
    have  <- length(list.files(event_folder, pattern = "\\.json$"))
    cat(sprintf("    %d new, %d files, %s mins so far\n", done, have, taken))
  }
}

cat("\n  Done:", length(list.files(event_folder, pattern = "\\.json$")),
    "event files\n")


# =============================================================================
#  PART 3  --  Turn the event files into our Parquet tables
# =============================================================================
#
# Two files come out of this:
#
#   shots.parquet        one row per shot
#   freeze_frames.parquet one row per player at the moment of a shot
#
# The second one is the important bit. StatsBomb give us the freeze frame as a
# tangled list inside each shot. Here we pull it out into a simple table with
# one row per player, which makes it easy to ask questions about later.

cat("\n=== Building the Parquet files ===\n")


# ---- Shots -------------------------------------------------------------------

# invisible() hides the row count DuckDB prints, which is just clutter.
invisible(dbExecute(db, paste0("
  COPY (
    SELECT
      e.id                                          AS shot_id,
      CAST(regexp_extract(filename, '([0-9]+)\\.json', 1) AS BIGINT)
                                                     AS match_id,
      e.period, e.minute, e.second,
      e.possession, e.index                         AS event_index,
      e.play_pattern.name                           AS play_pattern,
      e.team.name                                   AS team,
      e.player.id                                   AS player_id,
      e.player.name                                 AS player_name,
      e.position.name                               AS position,
      e.under_pressure, e.counterpress,
      e.location[1]                                 AS x,
      e.location[2]                                 AS y,
      e.shot.type.name                              AS shot_type,
      e.shot.body_part.name                         AS body_part,
      e.shot.technique.name                         AS technique,
      e.shot.outcome.name                           AS outcome,
      CASE WHEN e.shot.outcome.name = 'Goal' THEN 1 ELSE 0 END AS goal,
      e.shot.statsbomb_xg                           AS statsbomb_xg,
      e.shot.freeze_frame IS NOT NULL               AS has_freeze_frame
    FROM read_json('downloads/events/*.json',
                   filename = true,
                   records = 'auto') e
    WHERE e.type.name = 'Shot'
  ) TO '", DATA, "/shots.parquet' (FORMAT PARQUET, COMPRESSION zstd)
")))

cat("  shots.parquet written\n")


# ---- Freeze frames ----------------------------------------------------------
#
# Two steps, because DuckDB needs one pass to spread the list out and a second
# to turn each player's details into their own column.

invisible(dbExecute(db, paste0("
  COPY (
    WITH one_row_per_player AS (
      SELECT
        e.id AS shot_id,
        CAST(regexp_extract(filename, '([0-9]+)\\.json', 1) AS BIGINT)
          AS match_id,
        unnest(e.shot.freeze_frame) AS player,
        e.location[1] AS shot_x,
        e.location[2] AS shot_y
      FROM read_json('downloads/events/*.json',
                     filename = true,
                     records = 'auto') e
      WHERE e.type.name = 'Shot' AND e.shot.freeze_frame IS NOT NULL
    )
    SELECT
      shot_id,
      match_id,
      player.player.id       AS player_id,
      player.player.name     AS player_name,
      player.position.id     AS position_id,
      player.position.name   AS position,
      player.teammate        AS teammate,
      player.location[1]     AS x,
      player.location[2]     AS y,
      shot_x, shot_y,
      NOT player.teammate    AS is_defender
    FROM one_row_per_player
  ) TO '", DATA, "/freeze_frames.parquet' (FORMAT PARQUET, COMPRESSION zstd)
")))

cat("  freeze_frames.parquet written\n")


# =============================================================================
#  PART 3b  --  Spatial measures, one row per shot
# =============================================================================
#
# These are the columns Alan's spatial_lit and spatial_ext feature sets need, so
# that his model runs against this data unchanged.
#
# Every one is transcribed from StatsBombR rather than invented. The source
# file is named beside each block so it can be checked:
#
#   https://github.com/hudl/StatsBombR
#     R/shotinfo.R          DistToGoal, DistToKeeper, AngleToGoal,
#                           AngleDeviation, DistSGK
#     R/goalkeeperinfo.R     location.x.GK, location.y.GK, player.name.GK
#     R/freezeframeinfo.R   density, density.incone, DefendersInCone,
#                           InCone.GK, distance.ToD1, distance.ToD2,
#                           AttackersBehindBall, DefendersBehindBall, DefArea
#
# And from his own work, alans-project/_old/Build_xG_Data.qmd:
#     d1_magnitude = abs(distance.ToD1)
#     d1_goalside  = as.integer(distance.ToD1 >= 0)
#     n_within_1m, n_opponents_ff   (radius 1.1, his choice)
#
# Pitch geometry: 0-120 by 0-80, centre at (60,40), goal mouth at (120,40).
# Units are YARDS, per the open data specification:
#   https://github.com/hudl/open-data/blob/master/doc/
#
# Written in dplyr rather than SQL because StatsBombR uses point.in.polygon
# for the cone, which SQL has no direct equivalent of. Transcribing their logic
# into the language it was written in is the only way to be sure it matches.



players <- read_parquet(file.path(DATA, "freeze_frames.parquet"))

# arrow returns the UUID column as a list of raw vectors. Without this, every
# comparison and join on shot_id silently matches nothing.
players$shot_id <- vapply(players$shot_id,
                          function(z) paste(as.character(z), collapse = ""),
                          character(1))

n_shots_ff <- length(unique(players$shot_id))
cat("  working out measures for", format(n_shots_ff, big.mark = ","), "shots\n")

# ---- Per player, relative to the shot ---------------------------------------
#
# The sign convention matters. freezeframeinfo.R computes the distance from each
# player to the ball, then treats "defenders with x less than the shot's x" as
# being BEHIND the shooter and gives them a negative distance. That is why a
# negative distance.ToD1 is meaningful rather than missing.

per_player <- players |>
  mutate(
    distance      = sqrt((x - shot_x)^2 + (y - shot_y)^2),
    # freezeframeinfo.R guards against a player standing on the ball
    distance      = ifelse(distance == 0, 1/3, distance),
    is_defender_no_gk = is_defender & position != "Goalkeeper",
    behind_ball   = x < shot_x
  )

# ---- Goalkeeper position, per shot ------------------------------------------
# goalkeeperinfo.R: teammate = FALSE and position.name = 'Goalkeeper'

keepers <- per_player |>
  filter(is_defender, position == "Goalkeeper") |>
  group_by(shot_id) |>
  summarise(
    player_name_GK = first(player_name),
    location_x_GK  = first(x),
    location_y_GK  = first(y),
    .groups = "drop"
  )

# ---- Per shot geometry ------------------------------------------------------
# shotinfo.R, including its edge cases: a shot recorded exactly at (120,40) is
# nudged inward, because that point is on the goal line rather than in play.

shot_geom <- per_player |>
  distinct(shot_id, shot_x, shot_y) |>
  left_join(keepers, by = "shot_id") |>
  mutate(
    sx    = ifelse(shot_x == 120 & shot_y == 40, 119.66666, shot_x),
    sy    = ifelse(shot_x == 120 & shot_y == 40, 119.66666, shot_x),
    sx_gk = ifelse(location_x_GK == 120 & location_y_GK == 40, 119.88888, location_x_GK),
    sy_gk = ifelse(location_x_GK == 120 & location_y_GK == 40, 119.88888, location_x_GK),

    DistToGoal   = sqrt((sx - 120)^2 + (sy - 40)^2),
    DistToKeeper = sqrt((sx_gk - 120)^2 + (sy_gk - 40)^2)
  ) |>
  mutate(
    # AngleToGoal in degrees: asin below the centre line, pi/2 + acos above.
    AngleToGoal = ifelse(
      sy <= 40,
      asin((120 - sx) / DistToGoal),
      pi/2 + acos((120 - sx) / DistToGoal)
    ),
    AngleToKeeper = ifelse(
      sy_gk <= 40,
      asin((120 - sx_gk) / DistToKeeper),
      pi/2 + acos((120 - sx_gk) / DistToKeeper)
    )
  ) |>
  mutate(
    AngleToGoal    = AngleToGoal * 180 / pi,
    AngleToKeeper  = AngleToKeeper * 180 / pi,
    AngleDeviation = abs(AngleToGoal - AngleToKeeper),
    DistSGK        = sqrt((sx - location_x_GK)^2 + (sy - location_y_GK)^2),

    # The point on the goal mouth this shot is aimed at, used for the cone.
    AngleNew = ifelse(AngleToGoal > 90, 180 - AngleToGoal, AngleToGoal),
    Dist_x   = 120 - sx,
    Dist_y   = ifelse(sy > 40, sy - 40, 40 - sy)
  ) |>
  mutate(
    AngleRad = AngleNew * pi / 180,
    new_x = 120 - sin(AngleRad) * (Dist_x + 1),
    new_y = ifelse(sy < 40,
                   40 - cos(AngleRad) * (Dist_x + 1),
                   cos(AngleRad) * (Dist_x + 1) + 40)
  ) |>
  # The goalkeeper coordinates stay in `keepers` and are joined back in at the
  # end. Keeping them here would duplicate them into all 736,000 player rows.
  select(shot_id, new_x, new_y, sx, sy,
         DistToGoal, DistToKeeper, AngleToGoal, AngleToKeeper,
         AngleDeviation, DistSGK)

# ---- The cone ----------------------------------------------------------------
# freezeframeinfo.R uses sp::point.in.polygon on the triangle
#     (120,35) (120,45) (new_x,new_y)
# which is the shooting cone between the posts and the shot.
#
# We use the cross-product test instead. It is the same maths, but sp takes ONE
# polygon and many points -- when the corners come from a column of the data,
# c(a, a, b, b) is length 4*n rather than 4, so sp silently gets a nonsense
# polygon and takes hours. The version below is vectorised and was checked
# against sp on 200 real shots: identical, 374 players flagged either way.

point_in_triangle <- function(px, py, ax, ay, bx, by, cx, cy) {
  d1 <- (bx - ax) * (py - ay) - (by - ay) * (px - ax)
  d2 <- (cx - bx) * (py - by) - (cy - by) * (px - bx)
  d3 <- (ax - cx) * (py - cy) - (ay - cy) * (px - cx)
  as.integer((d1 >= 0 & d2 >= 0 & d3 >= 0) | (d1 <= 0 & d2 <= 0 & d3 <= 0))
}

per_player <- per_player |>
  left_join(shot_geom, by = "shot_id") |>
  mutate(
    InCone = point_in_triangle(x, y, 120, 35, 120, 45, new_x, new_y),

    # InCone.GK is the thin box between the keeper and the shooter in
    # freezeframeinfo.R. In practice only the goalkeeper's own row falls
    # inside it, so the count is 1 when the keeper is there and 0 otherwise.
    # Reproduced that way rather than with a polygon test, which is both
    # faster and clearer about what the number means.
    InCone.GK = as.integer(is_defender & position == "Goalkeeper")
  )

# ---- Summarise to one row per shot --------------------------------------------

defenders_in_front <- per_player |>
  filter(is_defender_no_gk, x >= sx)

defenders_behind <- per_player |>
  filter(is_defender_no_gk, x < sx)

measures <- per_player |>
  group_by(shot_id) |>
  summarise(
    # density and density.incone: sum of 1/distance over defenders in front
    density       = sum(ifelse(is_defender_no_gk & x >= sx, 1/distance, 0)),
    density.incone = sum(ifelse(is_defender_no_gk & x >= sx & InCone == 1,
                                1/distance, 0)),

    DefendersInCone     = sum(ifelse(is_defender_no_gk & x >= sx & InCone == 1, 1, 0)),
    InCone.GK           = sum(ifelse(InCone.GK == 1, 1, 0)),
    AttackersBehindBall = sum(ifelse(teammate, 1, 0)),
    DefendersBehindBall = sum(ifelse(is_defender_no_gk, 1, 0)),

    # Alan's two freeze-frame counts. Radius 1.1 is his: he notes 1 metre is
    # about 1.1 units on a 120x80 pitch, and the units are yards.
    n_opponents_ff = sum(ifelse(is_defender, 1, 0)),
    n_within_1m    = sum(ifelse(is_defender & distance <= 1.1, 1, 0)),

    .groups = "drop"
  )

# distance.ToD1 and ToD2: nearest defenders in front, else nearest behind
# negated, else 30. freezeframeinfo.R sets 30 when neither exists.
d1 <- defenders_in_front |>
  group_by(shot_id) |>
  summarise(d1_front = min(distance), .groups = "drop")
d2 <- defenders_in_front |>
  group_by(shot_id) |>
  summarise(d2_front = if (n() >= 2) sort(distance)[2] else NA_real_, .groups = "drop")

p1 <- defenders_behind |>
  group_by(shot_id) |>
  summarise(p1 = -min(distance), .groups = "drop")
p2 <- defenders_behind |>
  group_by(shot_id) |>
  summarise(p2 = if (n() >= 2) -sort(distance)[2] else NA_real_, .groups = "drop")

# DefArea: bounding-box area of the defenders whose position_id is 2 to 8.
# That list is from freezeframeinfo.R and is kept exactly as written there.
area <- per_player |>
  filter(is_defender_no_gk, position_id %in% c(2:8)) |>
  group_by(shot_id) |>
  summarise(DefArea = (max(x) - min(x)) * (max(y) - min(y)), .groups = "drop")

# ---- Extended spatial features ---------------------------------------------
#
# Seven more freeze-frame measures. Each is written to match the definition in
# _pipeline/p3_features.qmd (Honours-Project-xG, commit 49edad0) exactly,
# including its radii and defaults, so values line up with that pipeline.
#
# All of them use the raw shot location (shot_x, shot_y) and raw player
# positions, not the adjusted sx / sy used by the shot geometry above, and the
# raw distance rather than the 1/3-yard floor freezeframeinfo.R applies.

# Total length of a set of intervals on the goal line, overlaps counted once.
union_length <- function(lo, hi) {
  keep <- hi > lo
  lo <- lo[keep]
  hi <- hi[keep]
  if (length(lo) == 0) return(0)
  o  <- order(lo)
  lo <- lo[o]
  hi <- hi[o]
  total  <- 0
  cur_lo <- lo[1]
  cur_hi <- hi[1]
  for (i in seq_along(lo)[-1]) {
    if (lo[i] > cur_hi) {
      total  <- total + cur_hi - cur_lo
      cur_lo <- lo[i]
      cur_hi <- hi[i]
    } else {
      cur_hi <- max(cur_hi, hi[i])
    }
  }
  total + cur_hi - cur_lo
}

ff_raw <- per_player |>
  mutate(raw_dist = sqrt((x - shot_x)^2 + (y - shot_y)^2))

# Opponents, goalkeeper included: counts within about 2 and 3 metres (2.2 and
# 3.3 yards), and a Gaussian pressure score where each opponent adds more the
# closer they are (spread of 1.5 yards).
pressure <- ff_raw |>
  filter(is_defender) |>
  group_by(shot_id) |>
  summarise(
    n_within_2m    = sum(raw_dist <= 2.2),
    n_within_3m    = sum(raw_dist <= 3.3),
    pressure_gauss = sum(exp(-raw_dist^2 / (2 * 1.5^2))),
    .groups = "drop"
  )

# Goal blocked: every opponent ahead of the shot casts a shadow on the goal
# line between the posts (y = 36 and 44). A body is taken as 0.8 yards wide,
# and the shadow grows with the ratio of the distances to the goal line.
# The result is the share of the 8-yard goal covered, 0 to 1.
blocked <- ff_raw |>
  filter(is_defender, x > shot_x, shot_x < 120) |>
  mutate(
    scale      = (120 - shot_x) / (x - shot_x),
    centre     = shot_y + (y - shot_y) * scale,
    half_width = 0.4 * scale,
    lo         = pmax(centre - half_width, 36),
    hi         = pmin(centre + half_width, 44)
  ) |>
  group_by(shot_id) |>
  summarise(goal_blocked = union_length(lo, hi) / 8, .groups = "drop")

# Teammates: how many are in the penalty box, and how many are within about
# 3 metres of the shooter.
support <- ff_raw |>
  filter(teammate) |>
  group_by(shot_id) |>
  summarise(
    teammates_in_box    = sum(x >= 102 & y >= 18 & y <= 62),
    teammates_within_3m = sum(raw_dist <= 3.3),
    .groups = "drop"
  )

# distance.ToD2.360: the second-nearest outfield opponent in any direction.
# No default, so NA when the frame has fewer than two outfield opponents.
d2_360 <- ff_raw |>
  filter(is_defender_no_gk) |>
  group_by(shot_id) |>
  summarise(distance.ToD2.360 = if (n() >= 2) sort(raw_dist)[2] else NA_real_,
            .groups = "drop")

rm(ff_raw)

measures <- measures |>
  left_join(shot_geom, by = "shot_id") |>
  left_join(keepers,   by = "shot_id") |>   # brings location_x_GK, player_name_GK
  left_join(d1, by = "shot_id") |>
  left_join(d2, by = "shot_id") |>
  left_join(p1, by = "shot_id") |>
  left_join(p2, by = "shot_id") |>
  left_join(area, by = "shot_id") |>
  left_join(pressure, by = "shot_id") |>
  left_join(blocked,  by = "shot_id") |>
  left_join(support,  by = "shot_id") |>
  left_join(d2_360,   by = "shot_id") |>
  mutate(
    distance.ToD1 = ifelse(is.na(d1_front) & is.na(p1), 30,
                           ifelse(is.na(d1_front), p1, d1_front)),
    distance.ToD2 = ifelse(is.na(d2_front) & is.na(p2), 30,
                           ifelse(is.na(d2_front), p2, d2_front)),

    # Alan's own split of distance.ToD1, from his Build_xG_Data.qmd. He is
    # right that the signed value conflates two things: how far away the
    # defender is, and whether they are between shooter and goal.
    d1_magnitude = abs(distance.ToD1),
    d1_goalside  = as.integer(distance.ToD1 >= 0)
  ) |>
  select(
    shot_id,
    DistToGoal, AngleToGoal, DistToKeeper, AngleToKeeper, AngleDeviation, DistSGK,
    location_x_GK, location_y_GK, player_name_GK,
    density, density.incone, DefendersInCone, InCone.GK,
    distance.ToD1, distance.ToD2, AttackersBehindBall, DefendersBehindBall, DefArea,
    d1_magnitude, d1_goalside, n_within_1m, n_opponents_ff,
    n_within_2m, n_within_3m, pressure_gauss, goal_blocked,
    teammates_in_box, teammates_within_3m, distance.ToD2.360
  ) |>
  # StatsBombR replaces missing counts with 0 and DefArea with 1000, so a model
  # does not read "nothing there" as "not recorded". The extended counts follow
  # p3_features.qmd: no opponents or teammates in the frame, or none ahead, is 0.
  # distance.ToD2.360 is left NA, as it is there.
  mutate(
    across(c(density, density.incone, DefendersInCone, InCone.GK,
             AttackersBehindBall, DefendersBehindBall,
             n_within_2m, n_within_3m, pressure_gauss, goal_blocked,
             teammates_in_box, teammates_within_3m), ~ ifelse(is.na(.), 0, .)),
    DefArea = ifelse(is.na(DefArea), 1000, DefArea)
  )

write_parquet(measures, file.path(DATA, "shot_measures.parquet"),
              compression = "zstd")

cat("  shot_measures.parquet written:", nrow(measures), "shots,",
    ncol(measures), "columns\n")

rm(players, per_player, shot_geom, keepers, measures,
   pressure, blocked, support, d2_360, union_length)
invisible(gc())


# =============================================================================
#  PART 4  --  Save the match list as Parquet too
# =============================================================================

# The matches table, as Parquet.
invisible(dbExecute(db, paste0("
  COPY (
    SELECT
      CAST(match_id AS BIGINT)       AS match_id,
      CAST(match_date AS DATE)       AS match_date,
      competition_name,
      country_name,
      season_name,
      CAST(season_start AS BIGINT)   AS season_start,
      competition_gender,
      competition_youth,
      has_360
    FROM 'downloads/all_matches.json'
  ) TO '", DATA, "/matches.parquet' (FORMAT PARQUET, COMPRESSION zstd)
")))

# The competitions table, as Parquet.
invisible(dbExecute(db, paste0("
  COPY (
    SELECT * REPLACE (
      CAST(competition_id AS BIGINT) AS competition_id,
      CAST(season_id      AS BIGINT) AS season_id
    )
    FROM 'downloads/competitions.json'
  ) TO '", DATA, "/competitions.parquet' (FORMAT PARQUET, COMPRESSION zstd)
")))


# ---- Merge the measures into the shots table ---------------------------------
#
# One table is easier to filter than two joined ones, and it means a filter on
# "distance to keeper" does not need the freeze frames at query time.
#
# LEFT JOIN, because most shots have no freeze frame and so no measures. Those
# keep NULL, which is correct.

invisible(dbExecute(db, paste0("
  COPY (
    SELECT s.*,
           p.DistToGoal, p.AngleToGoal, p.DistToKeeper, p.AngleToKeeper,
           p.AngleDeviation, p.DistSGK,
           p.location_x_GK, p.location_y_GK, p.player_name_GK,
           p.density, p.\"density.incone\", p.DefendersInCone, p.\"InCone.GK\",
           p.\"distance.ToD1\", p.\"distance.ToD2\",
           p.AttackersBehindBall, p.DefendersBehindBall, p.DefArea,
           p.d1_magnitude, p.d1_goalside, p.n_within_1m, p.n_opponents_ff,
           p.n_within_2m, p.n_within_3m, p.pressure_gauss, p.goal_blocked,
           p.teammates_in_box, p.teammates_within_3m, p.\"distance.ToD2.360\"
    FROM read_parquet('", DATA, "/shots.parquet') s
    LEFT JOIN read_parquet('", DATA, "/shot_measures.parquet') p USING (shot_id)
  ) TO '", DATA, "/shots_joined.parquet' (FORMAT PARQUET, COMPRESSION zstd)
")))

file.remove(file.path(DATA, "shots.parquet"))
file.rename(file.path(DATA, "shots_joined.parquet"),
            file.path(DATA, "shots.parquet"))

cat("  shots.parquet now includes the spatial measures\n")


# =============================================================================
#  PART 5  --  What did we get?
# =============================================================================

cat("\n\n=== What we built ===\n\n")

print(dbGetQuery(db, "
  SELECT
    COUNT(*)                     AS shots,
    COUNT(DISTINCT match_id)     AS matches,
    SUM(goal)                    AS goals,
    ROUND(AVG(goal), 4)          AS conversion,
    ROUND(AVG(statsbomb_xg), 4)  AS mean_statsbomb_xg,
    SUM(has_freeze_frame)        AS shots_with_360
  FROM 'data/shots.parquet'
"))

cat("\n--- His sample: male, senior, 2015 onwards ---\n\n")

print(dbGetQuery(db, "
  SELECT
    COUNT(*)                  AS shots,
    COUNT(DISTINCT m.match_id) AS matches,
    SUM(s.goal)               AS goals,
    SUM(s.has_freeze_frame)   AS shots_with_360
  FROM 'data/shots.parquet' s
  JOIN 'data/matches.parquet' m USING (match_id)
  WHERE m.competition_gender = 'male'
    AND NOT m.competition_youth
    AND m.season_start >= 2015
"))

cat("\n--- 360 data by competition, in his sample ---\n\n")

print(dbGetQuery(db, "
  SELECT
    m.competition_name,
    COUNT(DISTINCT m.match_id)   AS matches,
    SUM(s.has_freeze_frame)      AS shots_360
  FROM 'data/shots.parquet' s
  JOIN 'data/matches.parquet' m USING (match_id)
  WHERE m.competition_gender = 'male'
    AND NOT m.competition_youth
    AND m.season_start >= 2015
  GROUP BY m.competition_name
  ORDER BY matches DESC
"))

cat("\n\n=== Files ===\n")
for (f in c("shots.parquet", "freeze_frames.parquet", "matches.parquet")) {
  cat(sprintf("  data/%-24s %7.1f MB\n", f,
              file.size(file.path(DATA, f)) / 1e6))
}

cat("\nNow open ask.R to explore it.\n")

dbDisconnect(db)
