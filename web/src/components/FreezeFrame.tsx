import { useEffect, useState } from 'react'
import { query } from '../db/duck'
import { sqlText } from '../queries'
import type { Shot } from '../types'

/**
 * The freeze frame.
 *
 * This is the part that matters for his thesis. Clicking a shot shows where
 * everyone was at the instant of the shot.
 *
 * The drawing comes from freeze_frames. The goalkeeper's name comes from
 * player_name_GK on shots.
 *
 * No panel chrome of its own: this renders as a vertical stack (drawing,
 * legend, goalkeeper) sized for the ~28rem inspect column, and the panel
 * around it belongs to ShotPanel.
 */

type Player = {
  player_name: string
  position: string
  teammate: boolean
  x: number
  y: number
}

/** 120x80 yard pitch, so 1 metre is about 1.1 units. */
const LENGTH = 120
const WIDTH = 80

/**
 * Kit colours, grounded in what football actually looks like: keepers wear
 * the loud shirt, defenders are the opposition, teammates are chalk.
 */
const KEEPER = '#f2c94c'
const DEFENDER = '#8ab6f9'
const MATE = '#eaf2e7'

/** Mow stripes, matching the big pitch. */
const STRIPES = Array.from({ length: LENGTH / 15 }, (_, i) => i * 15)

function toScreen(x: number, y: number) {
  return { x: LENGTH - x, y }
}

export function FreezeFrame({ shot }: { shot: Shot }) {
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)

    query<Record<string, unknown>>(
      `SELECT player_name, position, teammate, x, y
       FROM freeze_frames WHERE shot_id = ${sqlText(shot.shot_id)}`,
    )
      .then((rows) => {
        if (!cancelled) setPlayers(rows as Player[])
      })
      .catch((err: unknown) => {
        // Log rather than swallow. An empty freeze frame and a failed query
        // look the same on screen, and the second is a bug worth seeing.
        console.error('freeze frame query failed', err)
        if (!cancelled) setPlayers([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [shot.shot_id])

  const hasFrame = shot.has_freeze_frame && players.length > 0
  const keeper = players.find((p) => p.position === 'Goalkeeper')
  const defenders = players.filter((p) => !p.teammate && p.position !== 'Goalkeeper')
  const mates = players.filter((p) => p.teammate)

  return (
    <div>
      <div className="flex items-baseline justify-between px-4 pt-1">
        <h3 className="text-[13px] font-semibold">Freeze frame</h3>
        <span className="font-mono text-[11px] text-ink-soft">
          {loading ? 'loading...' : `${players.length} players visible`}
        </span>
      </div>

      {!shot.has_freeze_frame && (
        <p className="px-4 pt-2 text-[13px] text-ink-soft">
          This shot has no freeze frame data, so we cannot show the player positions.
        </p>
      )}

      {shot.has_freeze_frame && !hasFrame && !loading && (
        <p className="px-4 pt-2 text-[13px] text-ink-soft">
          The freeze frame came back empty for this shot.
        </p>
      )}

      {hasFrame && (
        <>
          {/* Full-bleed inside the panel: the drawing uses every pixel of the
              column it sits in. */}
          <svg
            viewBox={`-6 -6 ${LENGTH + 12} ${WIDTH + 12}`}
            className="mt-2 w-full bg-pitch"
            role="img"
            aria-label="Player positions at the moment of the shot"
          >
            <g>
              {STRIPES.map((x) => (
                <rect
                  key={x}
                  x={x}
                  y={0}
                  width={15}
                  height={WIDTH}
                  fill="#ffffff"
                  fillOpacity={(x / 15) % 2 === 1 ? 0.045 : 0}
                />
              ))}
            </g>
            <g
              stroke="var(--color-pitch-line)"
              strokeOpacity={0.7}
              strokeWidth={0.25}
              fill="none"
              vectorEffect="non-scaling-stroke"
            >
              <rect x={0} y={0} width={LENGTH} height={WIDTH} />
              <line x1={LENGTH / 2} y1={0} x2={LENGTH / 2} y2={WIDTH} />
              <circle cx={LENGTH / 2} cy={WIDTH / 2} r={9.15} />
              <rect x={0} y={WIDTH / 2 - 20.16} width={16.5} height={40.32} />
              <rect x={LENGTH - 16.5} y={WIDTH / 2 - 20.16} width={16.5} height={40.32} />
            </g>

            {shot.x != null && shot.y != null && (
              <g strokeWidth={0.4} vectorEffect="non-scaling-stroke" fill="none">
                {keeper && (
                  <line
                    x1={LENGTH - shot.x}
                    y1={shot.y}
                    x2={LENGTH - keeper.x}
                    y2={keeper.y}
                    stroke={KEEPER}
                    strokeDasharray="1.5 1.5"
                    opacity={0.8}
                  />
                )}
                <line
                  x1={LENGTH - shot.x}
                  y1={shot.y}
                  x2={LENGTH}
                  y2={WIDTH / 2}
                  stroke="var(--color-pitch-line)"
                  strokeDasharray="1.5 1.5"
                  opacity={0.5}
                />
              </g>
            )}

            {defenders.map((p, i) => {
              const s = toScreen(p.x, p.y)
              return <circle key={i} cx={s.x} cy={s.y} r={1.1} fill={DEFENDER} />
            })}

            {mates.map((p, i) => {
              const s = toScreen(p.x, p.y)
              return (
                <circle
                  key={i}
                  cx={s.x}
                  cy={s.y}
                  r={0.9}
                  fill={MATE}
                  fillOpacity={0.55}
                />
              )
            })}

            {keeper && (
              <rect
                x={LENGTH - keeper.x - 1.4}
                y={keeper.y - 1.4}
                width={2.8}
                height={2.8}
                fill={KEEPER}
              />
            )}

            {shot.x != null && shot.y != null && (
              <circle
                cx={LENGTH - shot.x}
                cy={shot.y}
                r={1.25}
                fill="var(--color-accent)"
                stroke="var(--color-pitch-line)"
                strokeWidth={0.35}
              />
            )}
          </svg>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 pt-2 font-mono text-[11px] text-ink-soft">
            <Legend colour="var(--color-accent)" label="Shooter" />
            <Legend colour={KEEPER} label="Goalkeeper" shape="square" />
            <Legend colour={DEFENDER} label="Defenders" />
            <Legend colour={MATE} label="Attacking team" />
          </div>

          {shot.goalkeeper_name && (
            <dl className="mx-4 mt-3 flex items-baseline justify-between gap-3 border-b border-ink/10 pb-1.5 text-[13px]">
              <dt className="text-ink-soft">Goalkeeper</dt>
              <dd className="truncate text-right font-mono font-medium">
                {shot.goalkeeper_name}
              </dd>
            </dl>
          )}
        </>
      )}
    </div>
  )
}

function Legend({
  colour,
  label,
  shape = 'circle',
}: {
  colour: string
  label: string
  shape?: 'circle' | 'square'
}) {
  return (
    <span className="flex items-center gap-1.5">
      {/* The ring keeps pale swatches (attacking team, chalk) visible on the
          light panel. */}
      <span
        style={{ background: colour }}
        className={`inline-block border border-ink/25 ${shape === 'square' ? 'size-2' : 'size-2 rounded-full'}`}
      />
      {label}
    </span>
  )
}
