import { GROUPS, GROUP_ORDER, MODELS, featureCount, modelXg, type ModelId, type Prediction } from '@/models/xgModels'
import { hasPredictions } from '@/data/duck'
import type { Shot } from '@/data/schemas'
import { ChevronRightIcon } from '@/components/icons/icons'
import { XG_DIGITS, formatXg } from '@/utils/format'

/** "xG by model": StatsBomb's benchmark, then M1 to M5. */
export function ModelList({
  shot,
  prediction,
  excludedReason,
  selected,
  onSelect,
  onOpen,
}: {
  shot: Shot
  prediction: Prediction | null
  /** Why the shot is outside the modelling set, from shots.parquet. */
  excludedReason: string | null
  selected: ModelId
  onSelect: (id: ModelId) => void
  /** On a phone: open the model's own page instead of picking it in place. */
  onOpen?: (id: ModelId) => void
}) {
  const goal = shot.goal === 1
  const groups: { name: string; ids: ModelId[]; tint: string }[] = [
    { name: 'Without freeze frame', ids: ['M1', 'M3'], tint: 'var(--color-tint-no-frame)' },
    { name: 'With freeze frame', ids: ['M2', 'M4', 'M5'], tint: 'var(--color-tint-frame)' },
  ]
  const anyLoaded = (['M1', 'M2', 'M3', 'M4', 'M5'] as ModelId[]).some((id) => modelXg(id, prediction).value != null)
  const train = prediction?.set === 'train'
  const hasOof = modelXg('M5', prediction).outOfFold

  return (
    <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
      <span className="font-display text-[20px] font-bold">xG by model</span>

      <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12px] text-ink-soft">
        {GROUP_ORDER.map((g) => (
          <span key={g} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-3 rounded-[2px]" style={{ background: GROUPS[g].colour }} />
            {GROUPS[g].label}
            {GROUPS[g].usesFreezeFrame ? ' (freeze frame)' : ''}
          </span>
        ))}
      </div>

      {!anyLoaded && (
        <p className="m-0 rounded-lg border border-dashed border-line-strong bg-yellow-soft/60 px-3 py-2 text-[13px] leading-snug text-yellow-ink">
          {hasPredictions ? (
            <>
              <strong>No model xG.</strong> This shot isn't in the modelling set
              {excludedReason ? ` (${excludedReason.toLowerCase()})` : ''}, so M1 to M5 have no prediction for it.
              Pick a model to see its features.
            </>
          ) : (
            <>
              Model xG isn't available for this shot.
              Pick a model to see its features.
            </>
          )}
        </p>
      )}
      {anyLoaded && (
        <p className="m-0 text-[12px] leading-snug text-muted">
          Main number: XGBoost. Small number: logistic regression.{' '}
          {!train
            ? 'This is a test shot, so no model saw it during training.'
            : hasOof
              ? 'This is a training shot. M5 shows a value from a model that didn\'t see it; the others did see it.'
              : 'This is a training shot, so every model saw it during training. Its xG may be a little high.'}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-ink-soft">StatsBomb</span>
        <XgRow
          label="StatsBomb xG"
          sub="StatsBomb's own model, for comparison"
          value={shot.statsbomb_xg}
          goal={goal}
          tint="var(--color-tint-statsbomb)"
          segments={[{ flex: 1, bg: 'repeating-linear-gradient(90deg,var(--color-line-strong) 0 4px,transparent 4px 8px)' }]}
        />
      </div>

      {groups.map((grp) => (
        <div key={grp.name} className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-ink-soft">{grp.name}</span>
          {grp.ids.map((id) => {
            const m = MODELS[id]
            const xg = modelXg(id, prediction)
            const extra = [
              xg.logistic != null ? `logistic ${xg.logistic.toFixed(XG_DIGITS)}` : null,
              xg.outOfFold ? 'not seen in training' : xg.inSample ? 'seen in training' : null,
            ].filter(Boolean)
            return (
              <XgRow
                key={id}
                label={m.id}
                sub={[`${m.groups.join(' + ')}, ${featureCount(m)} features`, ...extra].join(' · ')}
                value={xg.value}
                goal={goal}
                tint={grp.tint}
                selected={!onOpen && selected === id}
                chevron={!!onOpen}
                onClick={() => (onOpen ? onOpen(id) : onSelect(id))}
                segments={GROUP_ORDER.map((g) => ({
                  flex: GROUPS[g].features.length,
                  bg: m.groups.includes(g) ? GROUPS[g].colour : 'var(--color-rule)',
                }))}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

export function XgRow({
  label,
  sub,
  value,
  goal,
  selected,
  chevron,
  onClick,
  segments,
  tint,
}: {
  label: string
  sub: string
  value: number | null
  goal: boolean
  selected?: boolean
  /** Show an arrow: the row opens a page rather than picking in place. */
  chevron?: boolean
  onClick?: () => void
  segments: { flex: number; bg: string }[]
  /** The card's light background, by kind of model. */
  tint: string
}) {
  const has = value != null
  const result = goal ? 1 : 0
  const body = (
    <>
      <span className="flex flex-col gap-px">
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[12px] text-muted">{sub}</span>
      </span>
      <span className={`num text-[14px] font-bold ${has ? '' : 'text-faint'}`}>
        {formatXg(has ? value : null)}
      </span>
      {chevron && (
        <span aria-hidden="true" className="row-span-3 grid place-items-center self-center text-muted">
          <ChevronRightIcon size={20} />
        </span>
      )}
      <span aria-hidden="true" className="col-span-2 flex h-1.5 gap-0.5">
        {segments.map((s, i) => (
          <span key={i} className="rounded-[2px]" style={{ flex: `${s.flex} 1 0`, background: s.bg }} />
        ))}
      </span>
      <span
        aria-hidden="true"
        className="relative col-span-2 h-2 rounded-full"
        style={{
          background: has ? 'var(--color-line)' : 'repeating-linear-gradient(90deg,var(--color-line) 0 6px,transparent 6px 10px)',
        }}
      >
        {has && (
          <>
            <span
              className="absolute inset-y-0 rounded-full bg-grass/30"
              style={{ left: `${Math.min(value, result) * 100}%`, width: `${Math.abs(result - value) * 100}%` }}
            />
            <span
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chalk bg-ink"
              style={{ left: `${value * 100}%` }}
            />
          </>
        )}
        <span
          className="absolute -top-1 -bottom-1 -ml-[1.5px] w-[3px] rounded-[2px] bg-yellow-deep"
          style={{ left: goal ? '100%' : '0%' }}
        />
      </span>
    </>
  )
  const cls = `grid ${
    chevron ? 'grid-cols-[minmax(0,1fr)_auto_20px]' : 'grid-cols-[minmax(0,1fr)_auto]'
  } min-h-14 items-center gap-x-2.5 gap-y-1.5 rounded-lg border-2 px-2.5 py-2 text-left text-ink`
  if (!onClick) {
    return (
      <div className={cls} style={{ background: tint, borderColor: 'var(--color-rule)' }}>
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={chevron ? undefined : selected}
      aria-label={chevron ? `${label}, xG ${has ? value.toFixed(XG_DIGITS) : 'not available'}. Show its features` : undefined}
      className={cls}
      style={{ background: tint, borderColor: selected ? 'var(--color-ink)' : 'var(--color-line)' }}
    >
      {body}
    </button>
  )
}
