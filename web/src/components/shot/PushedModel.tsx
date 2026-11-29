import { useEffect, useRef } from 'react'
import { GROUP_ORDER, MISSING, featureCount, modelXg, type Model, type Prediction } from '../../features'
import type { Shot } from '../../types'
import { Icon } from '../ui/icons'
import { FeatureGroup } from './FeaturePanel'
import { ShotData } from './ShotData'
import { TopBar } from './TopBar'
import { type FilterBy, XG_DIGITS, chalkTab } from './sheetParts'

/** Phone only: one model's page, pushed over the shot. */
export function PushedModel({
  shot,
  row,
  model,
  prediction,
  view,
  onView,
  onBack,
  filterBy,
}: {
  filterBy?: FilterBy
  shot: Shot
  row: Record<string, unknown>
  model: Model
  prediction: Prediction | null
  view: 'features' | 'data'
  onView: (v: 'features' | 'data') => void
  onBack: () => void
}) {
  const backRef = useRef<HTMLButtonElement>(null)
  useEffect(() => backRef.current?.focus(), [])
  const xg = modelXg(model.id, prediction)

  return (
    <div className="sheet absolute inset-0 z-[5] flex flex-col bg-chalk">
      <TopBar
        title={model.id}
        button={
          <button
            ref={backRef}
            type="button"
            onClick={onBack}
            aria-label="Back to the shot"
            className="icon-btn"
          >
            <Icon size={20}>
              <path d="M15 6l-6 6 6 6" />
            </Icon>
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-2.5 border-b border-line px-4 py-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-display text-[24px] leading-none font-bold">{model.id}</span>
              <span className="text-[13px] text-muted">
                {model.name}: {featureCount(model)} features · {shot.player_name}, {shot.minute}'
              </span>
            </div>
            <span className={`num font-display text-[30px] leading-none font-bold ${xg.value == null ? 'text-faint' : ''}`}>
              {xg.value != null ? xg.value.toFixed(XG_DIGITS) : MISSING}
            </span>
          </div>
          <div role="tablist" aria-label="Show" className="flex gap-1 rounded-lg bg-rule p-[3px]">
            {(
              [
                ['features', 'Model features'],
                ['data', 'Shot data'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => onView(v)}
                className={`flex-1 ${chalkTab(view === v)}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 pt-3 pb-6">
          {view === 'features' ? (
            <div className="overflow-hidden rounded-control border border-line bg-card">
              {GROUP_ORDER.map((gid) => (
                <FeatureGroup
                  key={gid}
                  id={gid}
                  used={model.groups.includes(gid)}
                  row={row}
                  stickyTop={0}
                  filterBy={filterBy}
                />
              ))}
            </div>
          ) : (
            <ShotData row={row} shot={shot} />
          )}
        </div>
      </div>
    </div>
  )
}
