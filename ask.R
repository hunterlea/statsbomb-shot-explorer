# =============================================================================
#  ask.R  --  explore the data. Nothing here changes anything, it only reads.
#
#  HOW TO RUN
#    Rscript ask.R
#
#  TO ASK YOUR OWN QUESTIONS
#    Change the SQL inside db_query() and run it again. That is the whole tool.
#
#  THE TRANSLATION
#    If you know tidyverse R, this is all you need:
#
#      filter(x == 1)                  WHERE x = 1
#      select(a, b)                     SELECT a, b
#      group_by(a) |> summarise(n())    GROUP BY a ... COUNT(*) AS n
#      arrange(desc(x))                 ORDER BY x DESC
#      head(5)                          LIMIT 5
#      distinct()                       DISTINCT
#      mutate(y = x * 2)                , y AS x * 2
#      filter(a %in% c(1,2))            WHERE a IN (1, 2)
#      filter(x > 1 & y < 5)            WHERE x > 1 AND y < 5
#
#    Give the table a name with FROM, and columns are comma separated.
# =============================================================================


library(DBI)
library(duckdb)
library(dplyr)    # as_tibble
library(ggplot2)  # the chart at the bottom

db <- dbConnect(duckdb::duckdb())


# The one function you need. Give it SQL, get back a table.
db_query <- function(sql) {
  dbGetQuery(db, sql) |> as_tibble()
}

# Which columns exist? Useful the first time you look at a table.
db_query("DESCRIBE 'data/shots.parquet'")


# =============================================================================
#  EXAMPLE 1  --  A simple count
# =============================================================================

db_query("
  SELECT COUNT(*) AS shots,
         SUM(goal) AS goals,
         ROUND(AVG(goal), 4) AS conversion_rate
  FROM 'data/shots.parquet'
")


# =============================================================================
#  EXAMPLE 2  --  Group by, like summarise()
# =============================================================================

db_query("
  SELECT competition_name,
         COUNT(*) AS shots,
         ROUND(AVG(goal), 4) AS conversion_rate,
         ROUND(AVG(statsbomb_xg), 4) AS mean_xg
  FROM 'data/shots.parquet'
  JOIN 'data/matches.parquet' USING (match_id)
  GROUP BY competition_name
  ORDER BY shots DESC
")


# =============================================================================
#  EXAMPLE 3  --  Filter first. This is the fast part.
#
#  DuckDB only reads the rows and columns you ask for, so a narrow question
#  on a big file is still instant.
# =============================================================================

db_query("
  SELECT shot_type,
         COUNT(*) AS shots,
         ROUND(AVG(statsbomb_xg), 4) AS mean_xg
  FROM 'data/shots.parquet'
  WHERE shot_type <> 'Penalty'
  GROUP BY shot_type
  ORDER BY shots DESC
")


# =============================================================================
#  EXAMPLE 4  --  Modelling sample: male, senior, 2015 onwards, no penalties
# =============================================================================

db_query("
  SELECT COUNT(*) AS shots,
         SUM(goal) AS goals,
         ROUND(AVG(goal), 4) AS conversion_rate,
         SUM(has_freeze_frame) AS shots_with_360
  FROM 'data/shots.parquet' s
  JOIN 'data/matches.parquet' m USING (match_id)
  WHERE m.competition_gender = 'male'
    AND NOT m.competition_youth
    AND m.season_start >= 2015
    AND s.shot_type <> 'Penalty'
")


# =============================================================================
#  EXAMPLE 5  --  Distance to goal vs chance of scoring
# =============================================================================

db_query("
  SELECT
    CASE
      WHEN x > 102 AND y BETWEEN 18 AND 62 THEN 'in the box'
      WHEN x > 90 THEN 'near box'
      ELSE 'outside box'
    END AS where_the_shot_was,
    COUNT(*) AS shots,
    ROUND(AVG(goal), 4) AS conversion_rate,
    ROUND(AVG(statsbomb_xg), 4) AS mean_xg
  FROM 'data/shots.parquet'
  WHERE shot_type <> 'Penalty'
  GROUP BY 1
  ORDER BY shots DESC
")


# =============================================================================
#  EXAMPLE 6  --  The freeze frames
#
#  The most distinctive part of the data. Each row is one player at the moment
#  one shot was taken.
#
#  StatsBomb's pitch is 120 by 80 yards, so 1 metre is about 1.1 units.
# =============================================================================

db_query("
  SELECT COUNT(*) AS player_rows,
         COUNT(DISTINCT shot_id) AS shots,
         SUM(is_defender) AS defenders_seen
  FROM 'data/freeze_frames.parquet'
")


# How many defenders were within 1m of the shooter?
db_query("
  SELECT
    n_defenders_within_1m,
    COUNT(*) AS shots,
    ROUND(AVG(statsbomb_xg), 4) AS mean_xg
  FROM (
    SELECT
      f.shot_id,
      COUNT(*) FILTER (
        WHERE f.is_defender
          AND sqrt(pow(f.x - f.shot_x, 2) + pow(f.y - f.shot_y, 2)) <= 1.1
      ) AS n_defenders_within_1m,
      ANY_VALUE(s.statsbomb_xg) AS statsbomb_xg
    FROM 'data/freeze_frames.parquet' f
    JOIN 'data/shots.parquet' s USING (shot_id)
    GROUP BY f.shot_id
  )
  GROUP BY n_defenders_within_1m
  ORDER BY n_defenders_within_1m
")


# =============================================================================
#  EXAMPLE 7  --  A chart, as normal
# =============================================================================

shots_df <- db_query("
  SELECT x, y, statsbomb_xg, goal
  FROM 'data/shots.parquet'
  WHERE shot_type <> 'Penalty'
  LIMIT 5000
")

shot_chart <- ggplot(shots_df, aes(x = x, y = y, colour = goal)) +
  geom_point(alpha = 0.15, size = 0.6) +
  scale_colour_gradient(low = "grey70", high = "red") +
  coord_fixed() +
  labs(title = "Where shots happen and which ones score",
       x = "Distance from own goal", y = "Across the pitch", colour = "Goal") +
  theme_minimal()

# Save it to a named PDF.
# In RStudio you can ignore this line and just look at the Plots pane.
ggsave("shots_by_outcome.pdf", plot = shot_chart, width = 7, height = 5)

cat("Chart saved to shots_by_outcome.pdf\n")


# =============================================================================
#  If you want to fit a model, start from a table like this:
# =============================================================================

modelling_table <- db_query("
  SELECT
    s.shot_id, s.match_id, s.goal, s.statsbomb_xg,
    s.x, s.y,
    s.shot_type, s.body_part, s.play_pattern, s.under_pressure,
    sqrt(pow(120 - s.x, 2) + pow(40 - s.y, 2)) AS distance_to_goal,
    m.competition_name, m.season_name, m.season_start
  FROM 'data/shots.parquet' s
  JOIN 'data/matches.parquet' m USING (match_id)
  WHERE m.competition_gender = 'male'
    AND NOT m.competition_youth
    AND m.season_start >= 2015
    AND s.shot_type <> 'Penalty'
")

cat("Rows ready for a model:", nrow(modelling_table), "\n")
head(modelling_table)

dbDisconnect(db)