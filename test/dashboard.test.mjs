import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanExport, prepareDashboard } from '../scripts/prepare-dashboard.mjs'
import { allFilters, comparePoints, contextGroup, filterObservations, formatTime, neutral, summarize } from '../src/dashboard/model.ts'
import { EVENT_NAME } from '../src/observations.ts'

const data = JSON.parse(await readFile(new URL('../src/dashboard/data.json', import.meta.url), 'utf8'))
const uuid = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
const sample = {
  id: uuid(1), session_id: uuid(1000), user_id: uuid(9000), notes: 'private text',
  event_name: EVENT_NAME, observed_at: '2026-12-11T14:57:55.980Z', reaction_type: 'Applause',
  intensity: 3, context: 'Point finished', observation_type: 'event', is_test: false, is_deleted: false,
}

test('reproduces the independently checked session sizes and Point finished distributions', () => {
  assert.equal(data.observations.length, 401)
  assert.deepEqual(data.sessions.map((_, index) =>
    data.observations.filter(([session]) => session === index + 1).length,
  ), [200, 122, 79])
  assert.deepEqual(data.sessions.map(({ match }) => match), [
    'Lebrón / Augsburger vs. Arce Simo / Tello',
    'Osoro / Virseda vs. Calvo / Fernández',
    'Alfonso / Libaak vs. Galán / Chingotto',
  ])
  assert.match(data.sessions[2].coverage, /2–1 en el segundo set/)
  assert.equal(data.observations.filter(([, , reaction]) => reaction === neutral).length, 48)
  assert.deepEqual(comparePoints(data.observations, 3), [
    { distribution: [33, 34, 18, 21, 11], scored: 117, strong: 32, neutral: 13, unscored: 0 },
    { distribution: [24, 20, 15, 7, 2], scored: 68, strong: 9, neutral: 14, unscored: 0 },
    { distribution: [10, 14, 8, 12, 4], scored: 48, strong: 16, neutral: 5, unscored: 0 },
  ])
})

test('normalizes timestamps, deduplicates and never resurrects a test or deleted ID', () => {
  const clean = cleanExport([
    sample, { ...sample, observed_at: '2026-12-11T15:57:55.980+01:00' },
    { ...sample, id: uuid(2) }, { ...sample, id: uuid(2), is_deleted: true },
    { ...sample, id: uuid(3), is_test: true }, { ...sample, id: uuid(3) },
  ])
  assert.deepEqual(clean, [{
    session: sample.session_id, time: Date.parse(sample.observed_at),
    reaction: 'Applause', context: 'Point finished', intensity: 3, type: 'event',
  }])
  assert.deepEqual(cleanExport([
    sample, { ...sample, intensity: 4 }, { ...sample, is_deleted: true },
  ]), [])
  assert.throws(() => cleanExport([sample, { ...sample, intensity: 4 }]), /incompatibles/)
})

test('rejects invalid input and a different export before labeling sessions', () => {
  assert.throws(() => cleanExport({}), /array/)
  assert.throws(() => cleanExport([{ ...sample, observed_at: '2026-12-11T15:00:00' }]), /observed_at/)
  assert.throws(() => cleanExport([{ ...sample, observed_at: '2026-11-31T15:00:00Z' }]), /observed_at/)
  assert.throws(() => cleanExport([{ ...sample, observed_at: '2026-12-11T23:30:00Z' }]), /fecha de Barcelona/)
  assert.throws(() => cleanExport([{ ...sample, intensity: 0 }]), /intensity/)
  assert.throws(() => cleanExport([{ ...sample, reaction_type: neutral }]), /intensity/)
  assert.throws(() => cleanExport([{ ...sample, context: 'invented' }]), /context/)
  assert.throws(() => prepareDashboard([sample]), /Se esperaban 401, 48 y 0/)
})

test('derives only the public fields, sorts by recorded time and checks order before assigning labels', () => {
  const input = data.observations.map(([session, time, reaction, context, intensity], index) => ({
    ...sample, id: uuid(index + 1), session_id: uuid(session + 1000),
    observed_at: new Date(time).toISOString(), reaction_type: reaction, context, intensity,
  })).reverse()
  assert.deepEqual(prepareDashboard(input), data)
  const firstOriginal = input.findLastIndex(row => row.session_id === uuid(1001))
  input[firstOriginal].session_id = uuid(1002)
  assert.throws(() => prepareDashboard(input), /Se esperaban 200, 122 y 79/)
})

test('keeps contextual groups and unscored observations distinct and shows Madrid local time', () => {
  for (const context of ['Music', 'Announcer', 'Sponsor activation', 'Break', 'Player entrance']) {
    assert.equal(contextGroup(context), 'offCourt')
  }
  assert.equal(contextGroup('Referee decision'), 'play')
  assert.equal(contextGroup('Unknown'), 'unknown')
  const rows = [
    [1, 0, 'Applause', 'Point finished', null],
    [1, 0, neutral, 'Point finished', null],
    [1, 0, 'Cheering', 'Player entrance', 5],
    [1, 0, 'Cheering', 'Unknown', 5],
  ]
  assert.deepEqual(comparePoints(rows, 1), [
    { distribution: [0, 0, 0, 0, 0], scored: 0, strong: 0, neutral: 1, unscored: 1 },
  ])
  assert.equal(formatTime(Date.parse(sample.observed_at), 'seconds'), '15:57:55')
})

test('applies shared filters to the BI charts and separates neutral records from scored intensity', () => {
  const aggregate = summarize(data.observations)
  assert.deepEqual(aggregate.contextCounts, { play: 312, offCourt: 74, unknown: 15 })
  assert.deepEqual(aggregate.distribution, [99, 105, 70, 57, 22])
  assert.equal(aggregate.scored, 353)
  assert.equal(aggregate.strong, 79)
  assert.equal(aggregate.neutral, 48)

  const filtered = filterObservations(data.observations, {
    session: '3', context: 'Point finished', reaction: neutral,
  })
  assert.equal(filtered.length, 5)
  assert.ok(filtered.every(point => point.observation === data.observations[point.index]))
  const selected = summarize(filtered.map(point => point.observation))
  assert.equal(selected.scored, 0)
  assert.equal(selected.neutral, 5)
  assert.equal(filterObservations(data.observations, { ...allFilters, context: 'offCourt' }).length, 74)
})
