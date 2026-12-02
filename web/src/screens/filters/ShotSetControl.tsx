import { filterOnField, setFieldFilter, type Filter } from '@/models/filters'
import { hasPredictions } from '@/data/duck'
import { SegmentedControl } from '@/components/ui/SegmentedControl'

const SHOT_SETS = [
  ['all', 'All shots'],
  ['true', 'Modelled'],
  ['false', 'Not modelled'],
] as const

const SPLITS = [
  ['all', 'All'],
  ['train', 'Training'],
  ['test', 'Test'],
] as const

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
      <SegmentedControl
        label="Which shots to show"
        kind="toggle"
        tone="dark"
        options={SHOT_SETS}
        value={current}
        onChange={(v) => setModelled(v === 'all' ? null : v)}
      />

      {hasPredictions && current === 'true' && (
        <SegmentedControl
          label="Training or test shots"
          kind="toggle"
          tone="dark"
          options={SPLITS}
          value={split === 'train' || split === 'test' ? split : 'all'}
          onChange={(v) => onChange(setFieldFilter(filters, 'dataSplit', v === 'all' ? null : { operator: '=', value: v }))}
        />
      )}
    </>
  )
}
