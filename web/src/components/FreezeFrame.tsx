import type { FreezeLayer } from '../features'
import type { Player } from '../types'
import { HALF_WIDTH, HalfPitchLines } from './Pitch'
import { ballFlight, type BallEnd } from './ballFlight'
import { BallIcon } from './Ball'

/**
 * The freeze frame: where every visible player stood when the ball was
 * struck, on the same goal-at-the-top view as the shot map.
 *
 * The drawing depth follows the shot, at least the 42 yards nearest the goal,
 * so a long-range shot still has its shooter on the picture.
 *
 * Layers draw how some of the features are measured. They are switched from
 * the feature rows in the sheet. With `players` false (a model that does not
 * use the freeze frame) only the shooter and the line to goal are drawn.
 *
 * Where StatsBomb recorded where the shot ended, the ball's path is a
 * straight line on the ground from the shot to that point, with a ball at the
 * end. StatsBomb has no path in between, so the line is straight on purpose.
 *
 * A strip of TOP yards above the goal line holds the goal itself, with solid
 * posts and a net, so it is not clipped off the top of the picture.
 */

type Props = {
  shotX: number
  shotY: number
  players: Player[]
  showPlayers: boolean
  layers: Record<FreezeLayer, boolean>
  /** Where the ball ended, or null when StatsBomb has no end location. */
  ball?: BallEnd | null
}

/** Yards drawn above the goal line, for the goal and its net. */
const TOP = 3

/** How many yards from the goal line the picture shows, for a shot at x. */
function depthFor(shotX: number): number {
  return Math.max(42, Math.ceil(120 - shotX + 6))
}

/** Width over height of the freeze frame for a shot at x. */
export function frameAspect(shotX: number): number {
  return HALF_WIDTH / (depthFor(shotX) + TOP)
}

/** Screen position, in yards: across from the left, down from the goal line. */
const sx = (y: number) => y
const sy = (x: number) => 120 - x

type Placed = Player & { d: number }

/** Merge overlapping intervals on the goal line. */
function merge(iv: [number, number][]): [number, number][] {
  const sorted = iv.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

export function FreezeFrame({ shotX, shotY, players, showPlayers, layers, ball }: Props) {
  const depth = depthFor(shotX)
  const placed: Placed[] = players.map((p) => ({ ...p, d: Math.hypot(p.x - shotX, p.y - shotY) }))
  const opponents = placed.filter((p) => !p.teammate)
  const keeper = opponents.find((p) => p.position === 'Goalkeeper')
  const outfield = opponents.filter((p) => p.position !== 'Goalkeeper').sort((a, b) => a.d - b.d)
  const [d1, d2] = outfield
  const inBox = (p: Placed) => p.x >= 102 && p.y >= 18 && p.y <= 62

  // Each opponent ahead of the shot casts a shadow on the goal line between
  // the posts, as wide as a body (0.8 yards) scaled up to the line.
  const shadows: string[] = []
  const blocked: [number, number][] = []
  if (shotX < 120) {
    for (const p of opponents) {
      if (p.x <= shotX) continue
      const k = (120 - shotX) / (p.x - shotX)
      const c = shotY + (p.y - shotY) * k
      const hw = 0.4 * k
      blocked.push([Math.max(c - hw, 36), Math.min(c + hw, 44)])
      shadows.push(
        `M${(p.y - 0.4).toFixed(2)} ${sy(p.x).toFixed(2)} L${(p.y + 0.4).toFixed(2)} ${sy(p.x).toFixed(2)} L${(c + hw).toFixed(2)} 0 L${(c - hw).toFixed(2)} 0 Z`,
      )
    }
  }
  const open: string[] = []
  let cur = 36
  for (const [a, b] of merge(blocked)) {
    if (a > cur) open.push(`M${cur.toFixed(2)} 0.2 L${a.toFixed(2)} 0.2`)
    cur = Math.max(cur, b)
  }
  if (cur < 44) open.push(`M${cur.toFixed(2)} 0.2 L44 0.2`)

  const on = showPlayers ? layers : ({} as Partial<Record<FreezeLayer, boolean>>)
  const glow = '0 0 0 5px rgba(255,210,63,0.55)'
  const chalkGlow = '0 0 0 5px rgba(246,248,241,0.45)'
  const ringFor = (p: Placed): string => {
    if (!p.teammate) {
      if (on.pressure && p.d <= 3.3) return glow
      if (on.nearest && (p === d1 || p === d2)) return glow
      if (on.lane && p.x >= shotX && inTriangle(p.x, p.y, shotX, shotY)) return glow
    } else if (on.support && (inBox(p) || p.d <= 3.3)) return chalkGlow
    return 'none'
  }

  const visible = showPlayers ? placed.filter((p) => p.x >= 120 - depth) : []
  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`
  const left = (across: number) => pct(across, HALF_WIDTH)
  const top = (down: number) => pct(down + TOP, depth + TOP)
  const s = { x: sx(shotY), y: sy(shotX) }
  const flight = ball ? ballFlight(shotX, shotY, ball) : null
  const end = flight ? { x: sx(flight.endY), y: sy(flight.endX) } : null

  return (
    <div
      className="relative w-full overflow-hidden rounded-control bg-grass"
      style={{
        aspectRatio: `${HALF_WIDTH} / ${depth + TOP}`,
        backgroundImage:
          'repeating-linear-gradient(180deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 18px, rgba(0,0,0,0) 18px, rgba(0,0,0,0) 36px)',
      }}
    >
      <svg
        viewBox={`0 ${-TOP} ${HALF_WIDTH} ${depth + TOP}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      >
        <rect x={0} y={-TOP} width={HALF_WIDTH} height={TOP} fill="var(--color-grass-deep)" fillOpacity={0.28} />
        <HalfPitchLines depth={depth} halfway={false} goal={false} />
        <Goal />

        {!showPlayers && !flight && (
          <line x1={s.x} y1={s.y} x2={40} y2={0} stroke="var(--color-chalk)" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        )}
        {on.support && (
          <g>
            <rect x={18} y={0} width={44} height={18} fill="var(--color-chalk)" fillOpacity={0.12} />
            <circle cx={s.x} cy={s.y} r={3.3} fill="none" stroke="var(--color-chalk)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {on.lane && (
          <polygon points={`${s.x},${s.y} 36,0 44,0`} fill="var(--color-chalk)" fillOpacity={0.14} stroke="var(--color-chalk)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        )}
        {on.shadow && (
          <g>
            <path d={shadows.join(' ') || 'M0 0'} fill="var(--color-grass-deep)" fillOpacity={0.42} />
            <path d={open.join(' ') || 'M0 0'} fill="none" stroke="var(--color-yellow)" strokeWidth={5} vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {on.pressure && (
          <g fill="var(--color-yellow)" stroke="var(--color-yellow)">
            <circle cx={s.x} cy={s.y} r={3.3} fillOpacity={0.08} strokeOpacity={0.55} strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
            <circle cx={s.x} cy={s.y} r={2.2} fillOpacity={0.1} strokeOpacity={0.8} strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
            <circle cx={s.x} cy={s.y} r={1.1} fillOpacity={0.16} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {on.nearest && (
          <g stroke="var(--color-chalk)">
            {d2 && <line x1={s.x} y1={s.y} x2={sx(d2.y)} y2={sy(d2.x)} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
            {d1 && <line x1={s.x} y1={s.y} x2={sx(d1.y)} y2={sy(d1.x)} strokeWidth={2} vectorEffect="non-scaling-stroke" />}
          </g>
        )}
        {on.keeper && keeper && (
          <line x1={s.x} y1={s.y} x2={sx(keeper.y)} y2={sy(keeper.x)} stroke="var(--color-keeper)" strokeWidth={1.5} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        )}
        {flight && end && (
          <g>
            <line x1={s.x} y1={s.y} x2={end.x} y2={end.y} stroke="var(--color-grass-deep)" strokeOpacity={0.45} strokeWidth={6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <line
              x1={s.x}
              y1={s.y}
              x2={end.x}
              y2={end.y}
              stroke={flight.goal ? 'var(--color-yellow)' : 'var(--color-chalk)'}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={flight.kind === 'wayward' ? '6 5' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {visible.map((p, i) => {
        const isKeeper = !p.teammate && p.position === 'Goalkeeper'
        const role = p.teammate ? 'Teammate' : isKeeper ? 'Goalkeeper' : 'Defender'
        return (
          <span
            key={i}
            title={`${role}, ${p.position}, ${p.d.toFixed(1)} yd from the shooter`}
            className="absolute z-[2] box-border -translate-x-1/2 -translate-y-1/2 border-2"
            style={{
              left: left(sx(p.y)),
              top: top(sy(p.x)),
              width: isKeeper ? 16 : 15,
              height: isKeeper ? 16 : 15,
              borderRadius: isKeeper ? 3 : 999,
              background: p.teammate ? 'var(--color-chalk)' : isKeeper ? 'var(--color-keeper)' : 'var(--color-grass-deep)',
              borderColor: p.teammate ? 'var(--color-ink)' : 'var(--color-chalk)',
              boxShadow: ringFor(p),
            }}
          />
        )
      })}
      <span
        title="Shooter"
        // Smaller than a player's dot, so a defender right on the shooter
        // still shows around it.
        className="absolute z-[3] box-border size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-ink"
        style={{
          left: left(s.x),
          top: top(s.y),
          background: 'var(--color-yellow)',
        }}
      />
      {flight && end && (
        <>
          {flight.kind === 'blocked' ? (
            <span
              title="Blocked here"
              className="absolute z-[4] -translate-x-1/2 -translate-y-1/2 font-display text-[24px] leading-none font-bold text-chalk [text-shadow:0_0_3px_#06140b,0_0_6px_#06140b]"
              style={{ left: left(end.x), top: top(end.y) }}
            >
              ✕
            </span>
          ) : (
            <span
              title={flight.goal ? 'The ball ended here: goal' : 'The ball ended here'}
              className="absolute z-[4] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_1px_2px_rgba(6,20,11,0.6)]"
              style={{ left: left(end.x), top: top(end.y) }}
            >
              <BallIcon size={flight.goal ? 24 : 20} ring={flight.goal ? 'var(--color-yellow)' : undefined} />
            </span>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The goal from above: a net two yards deep behind the line, framed in chalk,
 * with a thick goal line between the posts.
 */
function Goal() {
  return (
    <g>
      <defs>
        <pattern id="net" width={0.6} height={0.6} patternUnits="userSpaceOnUse">
          <path d="M0 0 L0.6 0.6 M0.6 0 L0 0.6" stroke="var(--color-chalk)" strokeOpacity={0.55} strokeWidth={0.07} />
        </pattern>
      </defs>
      <rect x={36} y={-2.4} width={8} height={2.4} fill="var(--color-chalk)" fillOpacity={0.16} />
      <rect x={36} y={-2.4} width={8} height={2.4} fill="url(#net)" />
      <path d="M36 0 L36 -2.4 L44 -2.4 L44 0" fill="none" stroke="var(--color-chalk)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <line x1={36} y1={0} x2={44} y2={0} stroke="var(--color-chalk)" strokeWidth={5} vectorEffect="non-scaling-stroke" />
    </g>
  )
}

/** Inside the triangle from the shot to the two posts? */
function inTriangle(px: number, py: number, x: number, y: number): boolean {
  const ax = x, ay = y, bx = 120, by = 36, cx = 120, cy = 44
  const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
  const d2 = (cx - bx) * (py - by) - (cy - by) * (px - bx)
  const d3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx)
  return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)
}

/**
 * The key under the freeze frame. The path swatch matches the line: yellow
 * for a goal, chalk otherwise. "Goal still open" only when that layer is on.
 */
export function FreezeFrameKey({
  players = true,
  open = true,
  path,
}: {
  players?: boolean
  open?: boolean
  path?: 'goal' | 'miss' | null
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-soft">
      <KeyItem className="size-[9px] rounded-full border-[1.5px] border-ink bg-yellow" label="Shooter" />
      {players && (
        <>
          <KeyItem className="size-3 rounded-full border-2 border-ink bg-chalk" label="Teammate" />
          <KeyItem className="size-3 rounded-full border-2 border-chalk bg-grass-deep ring-1 ring-ink/30" label="Defender" />
          <KeyItem className="size-3 rounded-[2px] border-2 border-chalk bg-keeper ring-1 ring-ink/30" label="Goalkeeper" />
        </>
      )}
      {open && <KeyItem className="h-[5px] w-4 rounded-[2px] bg-yellow" label="Goal still open" />}
      {path && (
        <>
          <KeyItem
            className={`h-[6px] w-5 rounded-full border border-ink/70 ${path === 'goal' ? 'bg-yellow' : 'bg-chalk'}`}
            label="Ball's path"
          />
          <span className="inline-flex items-center gap-1.5">
            <BallIcon size={15} ring={path === 'goal' ? 'var(--color-yellow)' : undefined} />
            Where it ended
          </span>
        </>
      )}
    </div>
  )
}

function KeyItem({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`box-border inline-block ${className}`} />
      {label}
    </span>
  )
}
