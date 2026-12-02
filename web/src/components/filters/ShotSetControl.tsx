import { filterOnField, setFieldFilter, type Filter } from '../../filters'
import { hasPredictions } from '../../db/duck'
import { segment, segmentGroup } from './filterParts'

export function ShotSetControl({ filters, onChange }: { filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const modelled = filterOnField(filters, 'inModelSet')?.value
  const split = filterOnField(filters, 'dataSplit')?.value
  const current = modelled === 'true' ? 'true' : modelled === 'false' ? 'false' : 'all'

  const setModelled = (v: 'true' | 'false' | null) => {
    let next = setFieldFilter(filters, 'inModelSet', v ? { operator: 'is', value: v } : null)
    // The split only means something among modelled shots.
    if (v !== 'true') next = setFieldFilter(next, 'dataSplit', null)
    onChange(next)
  }

  return (
    <>
      <div role="group" aria-label="Which shots to show" className={segmentGroup}>
        {(
          [
            ['all', 'All shots', () => setModelled(null)],
            ['true', 'Modelled', () => setModelled('true')],
            ['false', 'Not modelled', () => setModelled('false')],
          ] as const
        ).map(([v, label, go]) => (
          <button key={v} type="button" aria-pressed={current === v} onClick={go} className={segment(current === v)}>
            {label}
          </button>
        ))}
      </div>

      {hasPredictions && current === 'true' && (
        <div role="group" aria-label="Training or test shots" className={segmentGroup}>
          {(
            [
              [undefined, 'All'],
              ['train', 'Training'],
              ['test', 'Test'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={(split ?? undefined) === v}
              onClick={() => onChange(setFieldFilter(filters, 'dataSplit', v ? { operator: '=', value: v } : null))}
              className={segment((split ?? undefined) === v)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
