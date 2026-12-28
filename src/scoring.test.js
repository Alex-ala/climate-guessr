import test from 'node:test'
import assert from 'node:assert/strict'
import { calcGeographyScore, calcScore, haversineKm, parseWorldGrid, sampleGrid } from './scoring.js'

const CELLS = 720 * 1440
const cell = (lat, lng) => Math.floor((90 - lat) * 4) * 1440 + Math.floor((lng + 180) * 4)

// Synthetic world: 100 m high and 200 km inland everywhere unless overridden
function makeGrid(overrides = []) {
  const data = new Int16Array(CELLS * 2)
  data.fill(100, 0, CELLS)
  data.fill(200, CELLS)
  for (const { lat, lng, elevation, shoreKm } of overrides) {
    data[cell(lat, lng)] = elevation
    data[CELLS + cell(lat, lng)] = shoreKm
  }
  return parseWorldGrid(data.buffer)
}
const points = (result, id) => result.metrics.find(m => m.id === id).points

test('distance scoring', () => {
  assert.equal(calcScore(0), 5000)
  assert.equal(calcScore(1500), 1839)
  assert.ok(Math.abs(haversineKm(0, 0, 0, 90) - 10007.5) < 1)
})

test('an exact guess scores full points, also on the coast', () => {
  const grid = makeGrid([{ lat: 10, lng: 20, elevation: 0, shoreKm: -5 }])
  assert.equal(calcGeographyScore(grid, { lat: 40, lng: 20 }, { lat: 40, lon: 20 }).score, 5000)
  assert.equal(calcGeographyScore(grid, { lat: 10, lng: 20 }, { lat: 10, lon: 20 }).score, 5000)
})

test('longitude does not matter', () => {
  const result = calcGeographyScore(makeGrid(), { lat: 40, lng: -120 }, { lat: 40, lon: 100 })
  assert.equal(result.score, 5000)
})

test('the wrong hemisphere earns no latitude points', () => {
  const result = calcGeographyScore(makeGrid(), { lat: -35, lng: 20 }, { lat: 35, lon: 20 })
  assert.equal(points(result, 'latitude'), 0)
  assert.equal(result.score, 2500)
})

test('open ocean earns nothing for sea and elevation, near-shore water counts as coast', () => {
  const grid = makeGrid([
    { lat: 0, lng: 0, elevation: 0, shoreKm: 3 },
    { lat: 0, lng: 50, elevation: 0, shoreKm: -51 },
    { lat: 0, lng: 60, elevation: 0, shoreKm: -50 },
  ])
  const target = { lat: 0, lon: 0 }
  const ocean = calcGeographyScore(grid, { lat: 0, lng: 50 }, target)
  assert.equal(ocean.openOcean, true)
  assert.equal(ocean.score, 2500)
  assert.ok(calcGeographyScore(grid, { lat: 0, lng: 60 }, target).score > 4900)
})

test('longitudes wrap and latitudes are clamped', () => {
  const grid = makeGrid([
    { lat: 5, lng: -170, elevation: 777, shoreKm: 9 },
    { lat: -89.9, lng: 0, elevation: 2800, shoreKm: 1200 },
  ])
  for (const lng of [-170, 190, -530]) assert.equal(sampleGrid(grid, 5, lng).elevation, 777)
  assert.equal(sampleGrid(grid, -90, 0).elevation, 2800)
  assert.equal(sampleGrid(grid, 90, 180).elevation, 100)
})

test('a truncated grid is rejected', () => {
  assert.throws(() => parseWorldGrid(new ArrayBuffer(100)), /Unexpected world grid size/)
})
