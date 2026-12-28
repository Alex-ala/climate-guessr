import test from 'node:test'
import assert from 'node:assert/strict'
import { calcKoppenScore, KOPPEN_CLASSES, koppenSteps, parseKoppenGrid, sampleKoppen } from './koppen.js'

const codes = KOPPEN_CLASSES.map(c => c.code)
const idOf = code => codes.indexOf(code) + 1

// All water, except for the given cells
function makeGrid(cells) {
  const data = new Uint8Array(1800 * 3600)
  for (const [lat, lng, code] of cells) {
    data[Math.floor((90 - lat) * 10) * 3600 + Math.floor((lng + 180) * 10)] = idOf(code)
  }
  return parseKoppenGrid(data.buffer)
}

test('there are 30 distinct classes, all with a name and definition', () => {
  assert.equal(new Set(codes).size, 30)
  assert.equal(new Set(KOPPEN_CLASSES.map(c => c.definition)).size, 30)
  for (const c of KOPPEN_CLASSES) assert.doesNotMatch(c.name + c.definition, /undefined/)
})

test('steps are symmetric and connect all classes', () => {
  for (const a of codes) {
    for (const b of codes) {
      const steps = koppenSteps(a, b)
      assert.ok(Number.isFinite(steps), `${a}-${b}`)
      assert.equal(steps, koppenSteps(b, a))
      assert.equal(steps === 0, a === b)
    }
  }
})

test('known pairs', () => {
  const expected = {
    'Cfa Cfb': 1, 'Cfb Dfb': 1, 'Aw BSh': 1, 'BWh BWk': 1, 'Dfc ET': 1, 'Dfc Dfd': 1,
    'Csa Cwa': 2, 'Af Aw': 2, 'BWh BSk': 2, 'Cfa Dfb': 2, 'Dfb ET': 2, 'BWk Cfb': 2,
    'Cfb ET': 2, 'Cfa ET': 3,
  }
  for (const [pair, steps] of Object.entries(expected)) {
    assert.equal(koppenSteps(...pair.split(' ')), steps, pair)
  }
  assert.ok(koppenSteps('Af', 'EF') >= 4)
  assert.ok(koppenSteps('BWh', 'EF') >= 4)
})

test('points fall with the number of steps', () => {
  const grid = makeGrid([[0, 0, 'Cfa'], [0, 10, 'Cfb'], [0, 20, 'Cfc'], [0, 30, 'ET'], [0, 40, 'EF']])
  const score = lng => calcKoppenScore(grid, { lat: 0, lng }, { lat: 0, lon: 0 }).score
  assert.deepEqual([0, 10, 20, 30, 40].map(score), [5000, 3000, 1500, 500, 0])
})

test('water near land uses the nearest land, open water scores nothing', () => {
  const grid = makeGrid([[0.05, 0.05, 'Af'], [0.05, 0.95, 'Aw']])
  assert.equal(sampleKoppen(grid, 0.05, 0.35).code, 'Af')
  assert.equal(sampleKoppen(grid, 0.05, 0.75).code, 'Aw')
  assert.equal(sampleKoppen(grid, 0.05, -0.35).code, 'Af')
  assert.equal(sampleKoppen(grid, 0.05, -0.5), null)
  const result = calcKoppenScore(grid, { lat: 20, lng: 0 }, { lat: 0.05, lon: 0.05 })
  assert.deepEqual([result.score, result.guess, result.steps], [0, null, null])
})

test('longitudes wrap, also when looking for land', () => {
  const grid = makeGrid([[10.05, 179.95, 'ET'], [80.05, -179.95, 'EF']])
  assert.equal(sampleKoppen(grid, 10.05, -180.05).code, 'ET')
  assert.equal(sampleKoppen(grid, 10.05, -179.8).code, 'ET')
  assert.equal(sampleKoppen(grid, 80.05, 178.5).code, 'EF')
  assert.equal(sampleKoppen(grid, 90, 0), null)
  assert.equal(sampleKoppen(grid, -90, 540), null)
})

test('a truncated grid is rejected', () => {
  assert.throws(() => parseKoppenGrid(new ArrayBuffer(10)), /Unexpected Köppen-Geiger grid size/)
})
