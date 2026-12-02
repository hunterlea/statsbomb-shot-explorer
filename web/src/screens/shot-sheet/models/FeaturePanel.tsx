import { GROUPS, GROUP_ORDER, featureCount, featureValue, type GroupId, type Model } from '@/models/xgModels'
import { featureFilter } from '@/models/filters'
import { FunnelIcon } from '@/components/icons/icons'
import type { FilterBy } from '@/screens/shot-sheet/types'
import { MISSING } from '@/utils/format'

export function FeaturePanel({
  model,
  row,
  className = '',
  filterBy,
}: {
  model: Model
  row: Record<string, unknown>
  className?: string
  filterBy?: FilterBy
}) {
  return (
    <div
      role="region"
      aria-label="Model features for this shot"
      tabIndex={0}
      className={`flex flex-col rounded-control border border-line bg-card ${className}`}
    >
      <div className="sticky top-0 z-[2] flex flex-col gap-0.5 border-b border-line bg-card px-3.5 py-2.5">
        <span className="font-display text-[20px] font-bold">{model.id}</span>
        <span className="text-[12px] text-muted">
          {model.name}: {featureCount(model)} features
        </span>
      </div>
      {GROUP_ORDER.map((gid) => (
        <FeatureGroup
          key={gid}
          id={gid}
          used={model.groups.includes(gid)}
          row={row}
          filterBy={filterBy}
        />
      ))}
      <span className="px-3.5 pt-2 pb-3.5 text-[12px] leading-normal text-muted">
        "{MISSING}" means there's no value for this shot.
      </span>
    </div>
  )
}

export function FeatureGroup({
  id,
  used,
  row,
  stickyTop = 58,
  filterBy,
}: {
  id: GroupId
  used: boolean
  row: Record<string, unknown>
  /** Where the group's heading sticks, below any heading above it. */
  stickyTop?: number
  /** Clicking a feature filters the map by this shot's value of it. */
  filterBy?: FilterBy
}) {
  const g = GROUPS[id]
  return (
    <div className="flex flex-col" style={{ opacity: used ? 1 : 0.5 }}>
      <div
        className="sticky z-[1] flex items-center gap-2 bg-card px-3.5 pt-2.5 pb-1.5"
        style={{ top: stickyTop, borderLeft: `4px solid ${g.colour}` }}
      >
        <span className="font-display text-[20px] font-bold">{g.label}</span>
        <span className="text-[12px] text-muted">
          {used ? `${g.features.length} features${g.usesFreezeFrame ? ', freeze frame' : ''}` : 'not used by this model'}
        </span>
      </div>
      {used && (
        <div className="flex flex-col pr-2 pb-1.5 pl-1" style={{ borderLeft: `4px solid ${g.colour}` }}>
          {g.features.map((f) => {
            const value = featureValue(f, row)
            const has = value !== MISSING
            const by = filterBy && has ? featureFilter(f, row) : null
            if (by && filterBy) {
              const filtering = filterBy.isFiltered(by.field, by.value)
              return (
                <button
                  key={f.name}
                  type="button"
                  aria-pressed={filtering}
                  onClick={() => filterBy.onFilter(by.field, by.value)}
                  title={`${f.description} ${filtering ? 'Click to stop filtering the map by it.' : 'Click to filter the map by this value.'}`}
                  className={`group/f my-px flex items-center justify-between gap-2.5 rounded-md px-2 py-[5px] text-left text-ink ${
                    filtering ? 'bg-yellow-soft' : 'hover:bg-yellow-soft/60'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 shrink-0" />
                    <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-[13px]">{f.label}</span>
                    <span className="truncate font-mono text-[12px] text-muted">{f.name}</span>
                  </span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="num text-[13px] font-semibold whitespace-nowrap">{value}</span>
                    <FunnelIcon
                      size={12}
                      solid={filtering}
                      className={`shrink-0 ${filtering ? 'text-ink' : 'text-faint group-hover/f:text-muted'}`}
                    />
                  </span>
                </button>
              )
            }
            return (
              <div key={f.name} title={f.description} className="my-px flex items-center justify-between gap-2.5 rounded-md border border-transparent px-2 py-[5px] text-ink">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true" className="size-2 shrink-0" />
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-[13px]">{f.label}</span>
                    <span className="truncate font-mono text-[12px] text-muted">{f.name}</span>
                  </span>
                </span>
                <span className={`num text-[13px] font-semibold whitespace-nowrap ${has ? '' : 'text-faint'}`}>{value}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
