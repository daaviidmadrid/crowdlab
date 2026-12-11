import {
  confidences, intensities, neutral, participations, reactions, sectors, triggers,
  type Fields,
} from './observations'

function Choice<T extends string | number>({
  label, options, value, onChange, describe, numbered = false,
}: {
  label: string
  options: readonly T[]
  value: T | null
  onChange: (value: T) => void
  describe?: (option: T) => string
  numbered?: boolean
}) {
  return <fieldset>
    <legend>{label}</legend>
    <div className={numbered ? 'choices numbered' : 'choices'}>
      {options.map(option => <button
        key={option}
        type="button"
        className="choice"
        title={describe?.(option)}
        aria-label={describe ? `${option} — ${describe(option)}` : undefined}
        aria-pressed={option === value}
        onClick={() => onChange(option)}
      >{option}</button>)}
    </div>
    {describe && <small className="choice-hint">
      {value === null ? 'Optional · select 1–5' : describe(value)}
    </small>}
  </fieldset>
}

export function ObservationFields({
  fields, change, prefix,
}: {
  fields: Fields
  change: (fields: Fields) => void
  prefix: string
}) {
  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    change({ ...fields, [key]: value })
  }

  return <>
    <Choice label="Reaction type" options={reactions} value={fields.reaction_type}
      onChange={value => set('reaction_type', value)} />
    {fields.reaction_type !== neutral && <Choice label="Intensity" options={[1, 2, 3, 4, 5]}
      value={fields.intensity} onChange={value => set('intensity', value === fields.intensity ? null : value)}
      describe={value => intensities[value - 1]} numbered />}
    <Choice label="Observed sector" options={sectors} value={fields.sector}
      onChange={value => set('sector', value)} />
    {fields.reaction_type !== neutral && <Choice label="Estimated participation" options={participations}
      value={fields.participation} onChange={value => set('participation', value)} />}
    <Choice label="Contextual trigger" options={triggers} value={fields.context}
      onChange={value => set('context', value)} />
    <Choice label="Observation confidence" options={confidences} value={fields.confidence}
      onChange={value => set('confidence', value)} />
    <div className="inputs">
      <label htmlFor={prefix + '-match'}>Match or event segment <small>Optional</small>
        <input id={prefix + '-match'} value={fields.match_label}
          onChange={event => set('match_label', event.currentTarget.value)} />
      </label>
      <label htmlFor={prefix + '-notes'}>Notes <small>Optional</small>
        <textarea id={prefix + '-notes'} rows={2} value={fields.notes}
          onChange={event => set('notes', event.currentTarget.value)} />
      </label>
    </div>
  </>
}
