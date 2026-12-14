import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
  contextGroup, contextGroups, contextLabels, formatTime, neutral, reactionColors, reactionLabels,
  scores, type ContextGroup, type Dataset, type Observation, type Reaction, type TimelinePoint,
} from './model'

const hour = 3_600_000
const intensities = [...scores].reverse()
const groups = Object.entries(contextGroups) as [ContextGroup, string][]

function tone(reaction: Reaction) {
  return { '--dot-color': reactionColors[reaction] } as CSSProperties
}

function laneFor([, , reaction, , intensity]: Observation, hasUnscored: boolean) {
  if (reaction === neutral) return hasUnscored ? 6 : 5
  return intensity === null ? 5 : 5 - intensity
}

function reveal(mark: HTMLButtonElement | undefined, viewport: HTMLDivElement | null) {
  if (!mark || !viewport) return
  const chart = viewport.getBoundingClientRect()
  const dot = mark.getBoundingClientRect()
  if (dot.left < chart.left || dot.right > chart.right) {
    viewport.scrollLeft += dot.left - chart.left - chart.width / 2
  }
}

export function Timeline({ observations, sessions, points }: Dataset & { points: TimelinePoint[] }) {
  const [selection, setSelection] = useState<number | null>(null)
  const id = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const marks = useRef(new Map<number, HTMLButtonElement>())
  const reactions = [...new Set(observations.map(([, , reaction]) => reaction))]
    .sort((a, b) => a === neutral ? 1 : b === neutral ? -1 : reactionLabels[a].localeCompare(reactionLabels[b], 'es'))
  const selectedPosition = Math.max(0, points.findIndex(point => point.index === selection))
  const selected = points[selectedPosition]?.observation
  const selectedIndex = points[selectedPosition]?.index
  const hasUnscored = observations.some(([, , reaction, , intensity]) => intensity === null && reaction !== neutral)
  const lanes = [...intensities.map(String), ...(hasUnscored ? ['Sin nota'] : []), 'Neutral']
  const start = Math.floor(observations[0][1] / hour) * hour
  const end = Math.ceil(observations.at(-1)![1] / hour) * hour
  const ticks = Array.from({ length: (end - start) / hour + 1 }, (_, index) => start + index * hour)

  useEffect(() => {
    if (selectedIndex !== undefined) reveal(marks.current.get(selectedIndex), viewport.current)
  }, [selectedIndex])

  function select(index: number, focus = false) {
    setSelection(index)
    if (focus) marks.current.get(index)?.focus({ preventScroll: true })
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    const target = {
      ArrowLeft: position - 1, ArrowRight: position + 1,
      Home: 0, End: points.length - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    const next = points[target]
    if (next) select(next.index, true)
  }

  const x = (time: number) => `${100 * (time - start) / (end - start)}%`

  return <section className="panel timeline-card" aria-labelledby="timeline-title">
    <div className="panel-heading timeline-heading">
      <h2 id="timeline-title">Cronología de observaciones</h2>
      <p>Hora de registro · Madrid</p>
    </div>
    <ul className="context-legend" aria-label="Formas por grupo de contexto">
      {groups.map(([group, label]) => <li key={group}>
        <span className={`glyph ${group}`} aria-hidden="true" />{label}
      </li>)}
    </ul>
    <p className="mobile-hint">Desliza la gráfica para recorrer la jornada.</p>
    <p id={id + "-hint"} className="sr-only">Selecciona un punto para leer sus detalles. Usa las flechas izquierda y derecha para recorrer los registros visibles.</p>
    <div className="chart" role="group" aria-label="Cronología por intensidad y hora de registro" aria-describedby={id + "-hint"}>
      <div className="axis-label" aria-hidden="true">Intensidad</div>
      <div className="axis-lanes" aria-hidden="true">
        {lanes.map(lane => <span className={lane === 'Neutral' ? 'neutral-label' : ''} key={lane}>{lane}</span>)}
      </div>
      <div className="chart-scroll" ref={viewport}>
        <div className="chart-width">
          <div className="chart-grid" aria-hidden="true">
            {lanes.map(lane => <div className={lane === 'Neutral' ? 'neutral-grid' : ''} key={lane} />)}
          </div>
          <div className="chart-plot">
            {ticks.map(time => <div key={time} className="hour-line" style={{ left: x(time) }} aria-hidden="true">
              <span>{formatTime(time)}</span>
            </div>)}
            {points.map(({ observation, index }, position) => {
              const [, time, reaction, context, intensity] = observation
              const active = position === selectedPosition
              return <button type="button" key={index} ref={element => {
                if (element) marks.current.set(index, element)
                else marks.current.delete(index)
              }}
                className={`mark ${active ? 'selected' : ''}`}
                style={{ ...tone(reaction), left: x(time), top: `${100 * (laneFor(observation, hasUnscored) + 0.5) / lanes.length}%` }}
                aria-label={`${formatTime(time, 'seconds')}, ${reactionLabels[reaction]}, ${intensity === null ? 'sin puntuación' : `intensidad ${intensity}`}, ${contextLabels[context]}`}
                aria-pressed={active} tabIndex={active ? 0 : -1}
                onKeyDown={event => navigate(event, position)} onClick={() => select(index)}>
                <span className={`glyph ${contextGroup(context)}`} />
              </button>
            })}
          </div>
        </div>
      </div>
    </div>
    <ul className="reaction-legend" aria-label="Colores por tipo de reacción">
      {reactions.map(reaction => <li key={reaction} style={tone(reaction)}>
        <span className="swatch" aria-hidden="true" />{reactionLabels[reaction]}
      </li>)}
    </ul>

    <div className="inspector">
      {selected ? <>
        <div className="inspector-content" aria-live="polite">
          <p className="inspector-reading">
            <time dateTime={new Date(selected[1]).toISOString()}>{formatTime(selected[1], 'seconds')}</time>
            <strong>{reactionLabels[selected[2]]}</strong>
          </p>
          <p className="inspector-context">
            <b>{selected[4] === null ? 'Sin puntuación' : `Intensidad ${selected[4]} / 5`}</b>
            <span>{contextLabels[selected[3]]}
              {selected[3] !== 'Unknown' && ` · ${contextGroups[contextGroup(selected[3])].toLowerCase()}`}
            </span>
          </p>
          <p className="inspector-session">Sesión asociada · {sessions[selected[0] - 1].match}</p>
        </div>
        <div className="record-nav" aria-label="Recorrer los registros filtrados">
          <button type="button" aria-label="Registro anterior" disabled={selectedPosition === 0}
            onClick={() => select(points[selectedPosition - 1].index)}>←</button>
          <span>{selectedPosition + 1} / {points.length}</span>
          <button type="button" aria-label="Registro siguiente" disabled={selectedPosition === points.length - 1}
            onClick={() => select(points[selectedPosition + 1].index)}>→</button>
        </div>
      </> : <p role="status">No hay registros con estos filtros. Prueba otra combinación.</p>}
    </div>
  </section>
}
