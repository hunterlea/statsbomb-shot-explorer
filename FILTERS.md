# The filter builder and the freeze-frame view

Two features that turn the tool from a picture into something Alan can work
with. Plus some recommendations.

---

## The idea

Right now the filters are eight hardcoded chips. The ask is closer to how
Grafana or Datadog work: **every value on screen is clickable, clicking it adds
a filter, and nothing re-queries until you press the button.**

That last part matters. Live-filtering means a query per click. Staged filters
mean one query when he asks for it, and he can build up a compound filter
without watching the pitch flicker twelve times.

So there are two states, and keeping them separate is the whole design:

```
draft filters   -- what he has clicked. No queries run.
applied filters -- what the pitch is showing. One query.
```

Press **Search** to move draft into applied. The button shows how many are
pending, so it is never a mystery why the pitch looks stale.

---

## Part 1 — the filter builder

### Every value is a filter

Any number or word in the interface becomes clickable. In the shot panel that
means `0.0102`, `Off T`, `Left Foot`, `RC Deportivo La Coruña`, the minute.
In the tables, every cell.

Clicking adds a draft filter. Nothing queries yet.

### Adjusting a filter

Each filter shows its field, operator and value, and each part is editable:

```
xG   >=   0.10          <- the operator is a dropdown, not text
Outcome  =   Goal
Body part  =  Left Foot
```

The value becomes a dropdown of real values from the data, with search, so he
is not typing `Left Foot` and getting it wrong. Numeric fields get a number
input plus a small histogram of where the shots actually sit, which makes
`>= 0.10` a choice rather than a guess.

### Operators

| Field type | Operators |
|---|---|
| Number (xG, minute, distance) | `=  ` `!=`  `<`  `<=`  `>`  `>=`  `between` |
| Text (outcome, body part, team) | `=`  `!=`  `contains`  `is any of` |
| Yes/no (freeze frame, under pressure) | `is` / `is not` |

Grouping: `AND` within a filter, `OR` between filters. Shots that are
`(Left Foot OR Right Foot) AND xG >= 0.1` is the kind of thing he will
actually want, and it is the thing that makes the tool feel real.

### Everything in the URL

Draft and applied filters both serialise to the URL, so a link carries the
exact question. `?f=xG:gte:0.10&f=outcome:eq:Goal&mode=freeze` — shareable, and
it means his supervisor sees precisely what he saw.

### Safety

Two things I would not compromise on:

- **Values are always escaped.** `sqlText()` doubles quotes. A team called
  `AS Roma` or a player name with an apostrophe must not break the query.
- **Column names come from a whitelist**, never from the URL. Only columns that
  exist in `types.ts` can be filtered on. Otherwise someone can put a column
  name in a link and the query means something different to what the UI shows.

### What I would build first

Filters on: xG, outcome, body part, shot type, competition, team, player,
minute, distance to goal, freeze frame yes/no.

That covers most of the EDA he will want, and it exercises every operator type
so the harder fields need no new work.

---

## Part 2 — the freeze-frame view

This is the one that matters for his thesis, and it is the best argument for
the tool existing at all.

### What clicking a shot should show

Not a table of numbers. A **second pitch with the players on it**, at the exact
moment of the shot:

- Shooter at the ball, marked
- Defending team in one colour, attacking team in another
- **Goalkeeper picked out** — he is the point of the thesis
- Lines from the shooter to the goal, and to the nearest defender
- Live distances: to keeper, to nearest defender, angle to goal

Then the numbers he actually uses:

```
Distance to goalkeeper      8.2 yards
Angle to goal               12.4 degrees
Defenders in cone           2
Nearest defender            1.8 yards
Goalkeeper off his line     yes
```

All of it computed in SQL from the freeze frame. Nothing hardcoded.

### Verified it will work

I checked the data rather than assuming:

- **55,939 of 56,010 shots have exactly one goalkeeper**, found by
  `position = 'Goalkeeper'`. Reliable enough to rely on.
- **Both teams are there** — `teammate` splits them cleanly.
- **Averages 14 players per frame**, so it's a legible picture, not a pile.

### The gap

`freeze_frames` has no **team name**, only `teammate` true/false relative to
the shooter. So defenders and the keeper draw correctly, but I can't label them
"Real Madrid" without joining back to the shot for `team`.

Worth fixing — one extra join in the query — because he will want to ask
"how do Liverpool defend in their own box?" and team names make that answerable.

### Toggling

Three levels, so the picture can be as dense as he wants:

1. Shooter and goalkeeper only — the cleanest read of the thesis question
2. Add defenders
3. Add everyone, with zones behind the ball

### The measure that makes this pay off

Let him compute an arbitrary spatial measure against any shot and see it
drawn. Angle from keeper to ball and shooter, his own example, becomes:

```sql
degrees(atan2(keeper.y - shot.y, keeper.x - shot.x))
```

He types it, the goalkeeper draws with that angle annotated, and he finds out
in ten seconds whether the idea is worth pursuing. Today that is an afternoon
of editing R.

That is the feature that makes the tool his rather than mine.

---

## Part 3 — recommendations

Things I would add, roughly in order of value per hour of work.

**1. Explain the numbers.** Each panel shows its own SQL, in a toggle. He is
writing a thesis; seeing how a figure was produced is worth more than the
figure. It also means the tool teaches him DuckDB rather than hiding it.

**2. Comparison mode.** Pick two shots, see them side by side on one pitch. His
research question is whether position matters, and comparing two specific
chances is how that intuition actually forms.

**3. Built-in charts next to the pitch.** A dot plot of xG against distance to
goal, conversion by competition, a histogram of defenders in the box. The data
is there and he has no quick way to see it. Small effort, big payoff.

**4. Export.** The filtered rows as CSV, so a finding goes straight into R.
Worth building, because the tool should hand work back to his pipeline rather
than trap him in the browser.

**5. Remember the last query.** Store recent searches. He will repeat himself,
and it makes iteration feel fast.

**6. A coverage table.** Shots and matches per competition and season, with
freeze-frame counts. It is the limitations section, and it should be
generated rather than written from memory.

**7. Keyboard shortcuts.** `Enter` to search, `Escape` to clear, arrow keys to
step through shots. Only worth it once the basics are solid.

### What I would deliberately not do

- **Free-text SQL box** on day one. Powerful and a footgun. A saved-measure
  dropdown first, free text later.
- **Modelling inside the tool.** He runs his own models in R. This answers
  questions and hands him the data.
- **Charts on the pitch itself.** Cluttered, and the heatmap belongs behind
  the dots, not competing with them.

---

## Order of work

| Step | What | Why first |
|---|---|---|
| 1 | Filter model, staged draft/applied, URL | Everything else builds on it |
| 2 | Click-to-filter on the shot panel | The visible proof it works |
| 3 | Operators, `between`, `OR` | Needed for real questions |
| 4 | Freeze-frame overlay | The thesis payoff |
| 5 | Team name join | Makes the overlay legible |
| 6 | Measure picker | The feature that makes it his |
| 7 | Charts, export, coverage table | Polish and hand-off |

Steps 1–3 are the filter builder. Steps 4–6 are the freeze frame and measures.

### Two things I want your call on before starting

**Should the pitch show shots or goals by default?** Currently every shot is a
grey dot. Alternative is colouring by xG, which shows the model working rather
than the outcome.

**Is the operator set enough?** I have the eight above. Grafana-style ranges
across bins — "0 to 0.1, 0.1 to 0.2" — are more clickable but a step more
work. Worth it, or does `between` cover it for now?