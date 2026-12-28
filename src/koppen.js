import { gridCell, haversineKm, MAX_SCORE } from './scoring.js'

// ── Climate Guru: Köppen-Geiger classes ────────────────────────────────────
// Thresholds, names and colours follow Beck et al. (2023),
// doi:10.1038/s41597-023-02549-6. Temperatures are monthly means.

// Points by number of steps between the two classes; more steps earn nothing
export const STEP_POINTS = [MAX_SCORE, 3000, 1500, 500]

const DRY_SEASON = {
  s: ['dry summer', 'The driest summer month gets less than 40 mm of rain, and less than a third of the wettest winter month.'],
  w: ['dry winter', 'The driest winter month gets less than a tenth of the rain of the wettest summer month.'],
  f: ['no dry season', 'Rain falls all year, without a marked dry season.'],
}
const SUMMER = {
  a: ['hot summer', 'The warmest month averages 22 °C or more.'],
  b: ['warm summer', 'No month averages 22 °C or more, but at least four are above 10 °C.'],
  c: ['cold summer', 'Only one to three months average above 10 °C.'],
  d: ['very cold winter', 'Fewer than four months average above 10 °C, and the coldest is below −38 °C.'],
}
const GROUPS = {
  C: ['Temperate', 'The coldest month averages between 0 and 18 °C.'],
  D: ['Cold', 'The coldest month averages 0 °C or less, the warmest above 10 °C.'],
}
const TROPICAL = 'Every month averages 18 °C or more.'
const ARID = {
  W: ['Desert', 'Extremely dry: less than half the rain that separates dry from humid climates at this temperature.'],
  S: ['Steppe', 'Dry, but not a desert: between half and all of the rain that separates dry from humid climates at this temperature.'],
}

const FIXED = {
  Af: ['Tropical, rainforest', `${TROPICAL} Even the driest month gets at least 60 mm of rain.`],
  Am: ['Tropical, monsoon', `${TROPICAL} There is a short dry season, but very heavy rain in the rest of the year makes up for it.`],
  Aw: ['Tropical, savannah', `${TROPICAL} There is a distinct dry season: the driest month gets less than 60 mm, and the rest of the year doesn't make up for it.`],
  ET: ['Polar, tundra', 'The warmest month averages between 0 and 10 °C, too cold for trees.'],
  EF: ['Polar, frost', 'No month averages above 0 °C. Ice and snow stay all year.'],
}

function describe(code) {
  if (FIXED[code]) return FIXED[code]
  const [group, second, third] = code
  if (group === 'B') {
    const [name, definition] = ARID[second]
    return third === 'h'
      ? [`Arid, ${name.toLowerCase()}, hot`, `${definition} The yearly average is 18 °C or more.`]
      : [`Arid, ${name.toLowerCase()}, cold`, `${definition} The yearly average is below 18 °C.`]
  }
  const parts = [GROUPS[group], DRY_SEASON[second], SUMMER[third]]
  return [parts.map(p => p[0]).join(', '), parts.map(p => p[1]).join(' ')]
}

// In the order of the grid values: the first class is 1, because 0 is water
export const KOPPEN_CLASSES = [
  ['Af', [0, 0, 255]], ['Am', [0, 120, 255]], ['Aw', [70, 170, 250]],
  ['BWh', [255, 0, 0]], ['BWk', [255, 150, 150]], ['BSh', [245, 165, 0]], ['BSk', [255, 220, 100]],
  ['Csa', [255, 255, 0]], ['Csb', [200, 200, 0]], ['Csc', [150, 150, 0]],
  ['Cwa', [150, 255, 150]], ['Cwb', [100, 200, 100]], ['Cwc', [50, 150, 50]],
  ['Cfa', [200, 255, 80]], ['Cfb', [100, 255, 80]], ['Cfc', [50, 200, 0]],
  ['Dsa', [255, 0, 255]], ['Dsb', [200, 0, 200]], ['Dsc', [150, 50, 150]], ['Dsd', [150, 100, 150]],
  ['Dwa', [170, 175, 255]], ['Dwb', [90, 120, 220]], ['Dwc', [75, 80, 180]], ['Dwd', [50, 0, 135]],
  ['Dfa', [0, 255, 255]], ['Dfb', [55, 200, 255]], ['Dfc', [0, 125, 125]], ['Dfd', [0, 70, 95]],
  ['ET', [178, 178, 178]], ['EF', [102, 102, 102]],
].map(([code, color], i) => {
  const [name, definition] = describe(code)
  return { id: i + 1, code, color, name, definition }
})

// ── Steps between classes ──────────────────────────────────────────────────
// Two classes are neighbours if crossing one threshold leads from one to the
// other.

function buildNeighbours() {
  const neighbours = new Map(KOPPEN_CLASSES.map(c => [c.code, new Set()]))
  const link = (a, ...others) => {
    for (const b of others) {
      // The rules below also produce combinations that don't exist, like Csd
      if (!neighbours.has(a) || !neighbours.has(b)) continue
      neighbours.get(a).add(b)
      neighbours.get(b).add(a)
    }
  }

  link('Am', 'Af', 'Aw', 'Cfa', 'Cwa')
  link('Af', 'Cfa')
  link('Aw', 'Cwa', 'BSh')
  link('BWh', 'BWk', 'BSh')
  link('BSk', 'BWk', 'BSh')
  link('BSh', 'Cfa', 'Csa', 'Cwa')
  link('ET', 'EF')

  for (const season of 'swf') {
    for (const summer of 'abcd') {
      const suffix = season + summer
      link(`C${suffix}`, `D${suffix}`)
      for (const group of 'CD') {
        const code = group + suffix
        if (season !== 'f') link(code, `${group}f${summer}`)
        if (summer !== 'd') link(code, group + season + { a: 'b', b: 'c', c: 'd' }[summer])
        link(code, summer < 'c' ? 'BSk' : 'ET')
      }
    }
  }
  return neighbours
}

const NEIGHBOURS = buildNeighbours()

export function koppenSteps(from, to) {
  const visited = new Set([from])
  let frontier = [from]
  for (let steps = 0; frontier.length > 0; steps++) {
    if (frontier.includes(to)) return steps
    const next = new Set(frontier.flatMap(code => [...NEIGHBOURS.get(code)]))
    frontier = [...next].filter(code => !visited.has(code))
    frontier.forEach(code => visited.add(code))
  }
  return Infinity
}

// ── World grid ─────────────────────────────────────────────────────────────

// Must match scripts/generate_koppen_grid.py
export const CELLS_PER_DEGREE = 10
const GRID_ROWS = 180 * CELLS_PER_DEGREE
export const GRID_COLS = 360 * CELLS_PER_DEGREE
// Water further than this from land counts as open water
const NEAR_LAND_KM = 50

export function parseKoppenGrid(buffer) {
  if (buffer.byteLength !== GRID_ROWS * GRID_COLS) {
    throw new Error(`Unexpected Köppen-Geiger grid size: ${buffer.byteLength} bytes`)
  }
  return new Uint8Array(buffer)
}

export async function loadKoppenGrid() {
  const response = await fetch('/data/koppen.bin')
  if (!response.ok) throw new Error(`Köppen-Geiger grid: HTTP ${response.status}`)
  return parseKoppenGrid(await response.arrayBuffer())
}

// Class at a point; just off the coast, that of the nearest land.
// Returns null in open water.
export function sampleKoppen(grid, lat, lng) {
  const { row, col } = gridCell(lat, lng, CELLS_PER_DEGREE)
  let id = grid[row * GRID_COLS + col]

  if (id === 0) {
    const kmPerCell = 111.2 / CELLS_PER_DEGREE
    const rowReach = Math.ceil(NEAR_LAND_KM / kmPerCell)
    let nearestKm = NEAR_LAND_KM
    for (let r = Math.max(row - rowReach, 0); r <= Math.min(row + rowReach, GRID_ROWS - 1); r++) {
      const cellLat = 90 - (r + 0.5) / CELLS_PER_DEGREE
      // Columns get narrower towards the poles
      const colReach = Math.min(
        Math.ceil(rowReach / Math.cos(cellLat * Math.PI / 180)) + 1,
        GRID_COLS / 2
      )
      for (let c = col - colReach; c <= col + colReach; c++) {
        const candidate = grid[r * GRID_COLS + (c + GRID_COLS) % GRID_COLS]
        if (candidate === 0) continue
        const km = haversineKm(lat, lng, cellLat, (c + 0.5) / CELLS_PER_DEGREE - 180)
        if (km <= nearestKm) {
          nearestKm = km
          id = candidate
        }
      }
    }
  }
  return id === 0 ? null : KOPPEN_CLASSES[id - 1]
}

export function calcKoppenScore(grid, guess, location) {
  const guessed = sampleKoppen(grid, guess.lat, guess.lng)
  const actual = sampleKoppen(grid, location.lat, location.lon)
  const steps = guessed && actual ? koppenSteps(guessed.code, actual.code) : null
  return {
    score: steps === null ? 0 : STEP_POINTS[steps] ?? 0,
    steps,
    guess: guessed,
    actual,
  }
}
