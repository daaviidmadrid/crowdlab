import { useState } from 'react'
import { Timeline } from './Timeline'
import {
  allFilters, comparePoints, contextGroup, contextGroups, contextLabels, filterObservations,
  formatShare, formatTime, groupColors, reactionColors, reactionLabels, scoreColors,
  scores, summarize, type Context, type ContextGroup, type Dataset, type Filters, type Reaction,
} from './model'

const groups = Object.entries(contextGroups) as [ContextGroup, string][]

function FiltersPanel({
  sessions, observations, contexts, reactions, filters, setFilter, reset, visible,
}: {
  sessions: Dataset['sessions']
  observations: Dataset['observations']
  contexts: Context[]
  reactions: Reaction[]
  filters: Filters
  setFilter: (field: keyof Filters, value: string) => void
  reset: () => void
  visible: number
}) {
  const [expanded, setExpanded] = useState(false)
  const filtered = Object.values(filters).some(Boolean)

  return <aside className="sidebar" aria-labelledby="filter-title">
    <div className="sidebar-head">
      <h2 id="filter-title">Filtros</h2>
      <button type="button" className="filter-toggle" aria-expanded={expanded}
        aria-controls="report-filters" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Ocultar' : 'Mostrar filtros'}
      </button>
    </div>
    <div id="report-filters" className={expanded ? 'filter-body expanded' : 'filter-body'}>
      <div className="filter">
        <label htmlFor="filter-session">Sesión</label>
        <select id="filter-session" value={filters.session} onChange={event => setFilter('session', event.target.value)}>
          <option value="">Todas las sesiones</option>
          {sessions.map(({ match }, index) => <option key={match} value={index + 1}>{match}</option>)}
        </select>
      </div>
      <div className="filter">
        <label htmlFor="filter-context">Contexto</label>
        <select id="filter-context" value={filters.context} onChange={event => setFilter('context', event.target.value)}>
          <option value="">Todos los contextos</option>
          {groups.map(([group, label]) => <optgroup key={group} label={label}>
            <option value={group}>{group === 'unknown' ? label : `Todo · ${label}`}</option>
            {group !== 'unknown' && contexts.filter(context => contextGroup(context) === group)
              .map(context => <option key={context} value={context}>{contextLabels[context]}</option>)}
          </optgroup>)}
        </select>
      </div>
      <div className="filter">
        <label htmlFor="filter-reaction">Tipo de reacción</label>
        <select id="filter-reaction" value={filters.reaction} onChange={event => setFilter('reaction', event.target.value)}>
          <option value="">Todas las reacciones</option>
          {reactions.map(reaction => <option key={reaction} value={reaction}>{reactionLabels[reaction]}</option>)}
        </select>
      </div>
      <button type="button" className="reset-button" disabled={!filtered} onClick={reset}>Restablecer filtros</button>
    </div>
    <p className="filter-count" role="status"><span>{visible}</span> de {observations.length} registros visibles</p>
    <div className={expanded ? 'session-windows expanded' : 'session-windows'}>
      <h3>Ventanas de observación</h3>
      <ul>
        {sessions.map(({ match }, index) => {
          const records = observations.filter(([session]) => session === index + 1)
          const value = String(index + 1)
          return <li key={match}>
            <button type="button" aria-pressed={filters.session === value} title={match}
              onClick={() => setFilter('session', filters.session === value ? '' : value)}>
              <b>Sesión {value}</b><span>{records.length} registros</span>
              <span>{formatTime(records[0][1])}–{formatTime(records.at(-1)![1])}</span>
            </button>
          </li>
        })}
      </ul>
    </div>
  </aside>
}

function Comparison({ sessions, observations }: Dataset) {
  const matches = comparePoints(observations, sessions.length)
  return <section className="panel comparison-panel" aria-labelledby="comparison-title">
    <div className="panel-heading">
      <h2 id="comparison-title">Después de un punto</h2>
      <p>Todas las sesiones · distribución entre reacciones puntuadas</p>
    </div>
    <ol className="match-list">
      {sessions.map(({ match, coverage }, index) => {
        const { distribution, scored, strong, neutral, unscored } = matches[index]
        return <li className="match" key={match}>
          <div className="match-name">
            <h3>{match}</h3>
            {coverage && <p className="coverage">{coverage}</p>}
          </div>
          <div className="stacked" role="img" aria-label={distribution.map((count, i) => `Intensidad ${i + 1}: ${count}`).join(', ')}>
            {distribution.map((count, i) => count > 0 && <span key={i}
              style={{ flex: count, background: scoreColors[i] }}
              title={`Intensidad ${i + 1} · ${count} registros`} />)}
          </div>
          <div className="distribution-counts" aria-hidden="true">
            {distribution.map((count, i) => <span key={i}>
              <i style={{ background: scoreColors[i] }} />{count}
            </span>)}
          </div>
          <div className="match-stats">
            <span><strong>{formatShare(strong, scored)}</strong> · {strong}/{scored} de 4–5</span>
            <span>{neutral} neutrales{unscored > 0 && ` · ${unscored} sin nota`}</span>
          </div>
        </li>
      })}
    </ol>
    <div className="score-key" aria-label="Colores por intensidad">
      <span>Intensidad</span>
      {scores.map(score => <span key={score}><i style={{ background: scoreColors[score - 1] }} />{score}</span>)}
    </div>
  </section>
}

function ContextChart({ counts, total, selected, toggle }: {
  counts: Record<ContextGroup, number>
  total: number
  selected: string
  toggle: (group: ContextGroup) => void
}) {
  const playEnd = 100 * counts.play / (total || 1)
  const breakEnd = playEnd + 100 * counts.offCourt / (total || 1)
  const fill = total ? `conic-gradient(${groupColors.play} 0 ${playEnd}%, ${groupColors.offCourt} ${playEnd}% ${breakEnd}%, ${groupColors.unknown} ${breakEnd}% 100%)` : undefined

  return <section className="panel context-panel" aria-labelledby="context-title">
    <div className="panel-heading"><h2 id="context-title">Contexto de los registros</h2></div>
    <div className="donut-wrap">
      <div className="donut" style={{ backgroundImage: fill }} aria-hidden="true">
        <div><strong>{total}</strong><span>registros</span></div>
      </div>
    </div>
    <ul className="context-rows">
      {groups.map(([group, label]) => <li key={group}>
        <button type="button" onClick={() => toggle(group)} aria-pressed={selected === group}>
          <i className="swatch" style={{ background: groupColors[group] }} />
          <span>{label}</span><b>{counts[group]}</b><span>{formatShare(counts[group], total)}</span>
        </button>
      </li>)}
    </ul>
  </section>
}

function ReactionChart({ reactions, counts, selected, toggle }: {
  reactions: Reaction[]
  counts: Partial<Record<Reaction, number>>
  selected: string
  toggle: (reaction: Reaction) => void
}) {
  const max = Math.max(1, ...Object.values(counts))
  const ordered = [...reactions].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
  return <section className="panel reaction-panel" aria-labelledby="reaction-title">
    <div className="panel-heading"><h2 id="reaction-title">Tipos de reacción</h2></div>
    <ul className="reaction-bars">
      {ordered.map(reaction => {
        const count = counts[reaction] ?? 0
        return <li key={reaction}>
          <button type="button" aria-pressed={selected === reaction} onClick={() => toggle(reaction)}>
            <span>{reactionLabels[reaction]}</span>
            <span className="reaction-track" aria-hidden="true">
              <i style={{ width: `${100 * count / max}%`, background: reactionColors[reaction] }} />
            </span>
            <strong>{count}</strong>
          </button>
        </li>
      })}
    </ul>
  </section>
}

function IntensityChart({ distribution, scored }: { distribution: number[]; scored: number }) {
  const max = Math.max(1, ...distribution)
  return <section className="panel intensity-panel" aria-labelledby="intensity-title">
    <div className="panel-heading">
      <h2 id="intensity-title">Intensidad percibida</h2>
      <p>{scored} reacciones puntuadas · escala 1–5</p>
    </div>
    <ol className="intensity-columns">
      {scores.map((score, i) => <li key={score}>
        <div className="intensity-column" style={{ height: `${100 * distribution[i] / max}%`, background: scoreColors[i] }}>
          <strong><span className="sr-only">Registros: </span>{distribution[i]}</strong>
        </div>
        <span className="column-tick"><span className="sr-only">Intensidad </span>{score}</span>
      </li>)}
    </ol>
    <p className="intensity-note">Los neutrales quedan fuera de la escala.</p>
  </section>
}

export function Dashboard({ dataset }: { dataset: Dataset }) {
  const [filters, setFilters] = useState(allFilters)
  const { observations, sessions } = dataset
  const points = filterObservations(observations, filters)
  const summary = summarize(points.map(({ observation }) => observation))
  const contexts = [...new Set(observations.map(([, , , context]) => context))]
    .sort((a, b) => contextLabels[a].localeCompare(contextLabels[b], 'es'))
  const reactions = [...new Set(observations.map(([, , reaction]) => reaction))]
    .sort((a, b) => reactionLabels[a].localeCompare(reactionLabels[b], 'es'))
  const first = observations[0][1]
  const last = observations.at(-1)![1]

  function setFilter(field: keyof Filters, value: string) {
    setFilters(current => ({ ...current, [field]: value }))
  }

  function toggleFilter(field: 'reaction' | 'context', value: string) {
    setFilters(current => ({ ...current, [field]: current[field] === value ? '' : value }))
  }

  return <>
    <header className="site-header">
      <a className="brand" href="/dashboard/" aria-label="CrowdLab, inicio del análisis">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>CrowdLab
      </a>
      <span className="report-label">Análisis de público</span>
      <a className="capture-link" href="/">Captura</a>
    </header>
    <div className="workspace">
      <FiltersPanel sessions={sessions} observations={observations} contexts={contexts} reactions={reactions}
        filters={filters} setFilter={setFilter} reset={() => setFilters(allFilters)} visible={points.length} />

      <main className="report">
        <div className="report-heading">
          <div>
            <p className="eyebrow">Premier Padel Finals</p>
            <h1>Reacciones de la grada</h1>
          </div>
          <div className="edition">
            <b>Cuartos de final · Barcelona</b>
            <span><time dateTime="2026-12-11">11 dic 2026</time> · {formatTime(first)}–{formatTime(last)} (Madrid)</span>
          </div>
        </div>

        <dl className="metrics" aria-label="Resumen de los registros filtrados">
          <div className="panel metric"><dt>Observaciones</dt><dd>{points.length}</dd><dd className="metric-note">de {observations.length} en la jornada</dd></div>
          <div className="panel metric"><dt>Reacciones puntuadas</dt><dd>{summary.scored}</dd><dd className="metric-note">intensidad de 1 a 5</dd></div>
          <div className="panel metric"><dt>Intensidad 4–5</dt><dd>{formatShare(summary.strong, summary.scored)}</dd>
            <dd className="metric-note">{summary.strong} de {summary.scored} puntuadas</dd>
          </div>
          <div className="panel metric"><dt>Neutrales</dt><dd>{summary.neutral}</dd><dd className="metric-note">{points.length
            ? `${formatShare(summary.neutral, points.length)} de los registros`
            : 'Sin registros filtrados'}</dd></div>
        </dl>

        <div className="overview">
          <ContextChart counts={summary.contextCounts} total={points.length} selected={filters.context}
            toggle={group => toggleFilter('context', group)} />
          <ReactionChart reactions={reactions} counts={summary.reactionCounts} selected={filters.reaction}
            toggle={reaction => toggleFilter('reaction', reaction)} />
          <IntensityChart distribution={summary.distribution} scored={summary.scored} />
        </div>

        <div className="detail-grid">
          <Timeline observations={observations} sessions={sessions} points={points} />
          <Comparison {...dataset} />
        </div>

        <details className="panel method">
          <summary>Metodología y alcance</summary>
          <div className="method-content">
            <p><b>Captura propia.</b> Un solo observador registró a mano 401 eventos. No hubo muestras programadas. La hora se refiere al registro en la app; el inicio de la reacción puede haber sido anterior.</p>
            <p><b>Limpieza reproducible.</b> Validé el export, dedupliqué por ID y excluí pruebas y borrados. Las etiquetas se asignaron por el orden del primer registro y tras comprobar el tamaño de cada sesión. La sesión incluye contextos fuera de juego.</p>
            <p><b>Escala y cobertura.</b> La intensidad combina cuánto sonó la reacción y cuánto se mantuvo según mi percepción. No mide decibelios ni segundos. Los neutrales quedan sin puntuación y los huecos representan intervalos sin observaciones. La muestra describe los registros recogidos.</p>
          </div>
        </details>
      </main>
    </div>
  </>
}
