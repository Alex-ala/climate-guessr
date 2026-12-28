export const MAX_SCORE = 5000

// ── Distance mode ──────────────────────────────────────────────────────────

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function calcScore(distanceKm) {
  return Math.round(MAX_SCORE * Math.exp(-distanceKm / 1500))
}

// ── Climate mode ───────────────────────────────────────────────────────────
// Each metric earns max * exp(-(difference / scale)²) points.

const LATITUDE = { max: 2500, scale: 12 }     // degrees
const SEA = { max: 1250, scale: 0.8 }         // difference in ln(1 + km / SEA_LOG_KM)
const ELEVATION = { max: 1250, scale: 600 }   // metres
const SEA_LOG_KM = 50
// Water further than this from land counts as open ocean
const OPEN_OCEAN_KM = 50

// Must match scripts/generate_world_grid.py
const GRID_ROWS = 720
const GRID_COLS = 1440
const GRID_CELLS = GRID_ROWS * GRID_COLS
const CELLS_PER_DEGREE = 4

export function parseWorldGrid(buffer) {
  if (buffer.byteLength !== GRID_CELLS * 2 * 2) {
    throw new Error(`Unexpected world grid size: ${buffer.byteLength} bytes`)
  }
  return {
    elevation: new Int16Array(buffer, 0, GRID_CELLS),
    shoreKm: new Int16Array(buffer, GRID_CELLS * 2, GRID_CELLS),
  }
}

export async function loadWorldGrid() {
  const response = await fetch('/data/world_grid.bin')
  if (!response.ok) throw new Error(`World grid: HTTP ${response.status}`)
  return parseWorldGrid(await response.arrayBuffer())
}

// The map repeats sideways, so longitudes outside ±180 are valid input
export function sampleGrid(grid, lat, lng) {
  const row = Math.floor((90 - lat) * CELLS_PER_DEGREE)
  const col = Math.floor((lng + 180) * CELLS_PER_DEGREE)
  const clampedRow = Math.min(Math.max(row, 0), GRID_ROWS - 1)
  const wrappedCol = ((col % GRID_COLS) + GRID_COLS) % GRID_COLS
  const index = clampedRow * GRID_COLS + wrappedCol

  const shoreKm = grid.shoreKm[index]
  if (shoreKm < 0) {
    return { seaKm: 0, elevation: 0, openOcean: shoreKm < -OPEN_OCEAN_KM }
  }
  return { seaKm: shoreKm, elevation: grid.elevation[index], openOcean: false }
}

function metricPoints({ max, scale }, difference) {
  return Math.round(max * Math.exp(-((difference / scale) ** 2)))
}

export function calcClimateScore(grid, guess, location) {
  const guessed = sampleGrid(grid, guess.lat, guess.lng)
  const actual = sampleGrid(grid, location.lat, location.lon)
  const seaLog = km => Math.log(1 + km / SEA_LOG_KM)

  const latitude = metricPoints(LATITUDE, guess.lat - location.lat)
  // Otherwise any mid-ocean click would pass for a perfect coastal guess
  const sea = guessed.openOcean
    ? 0
    : metricPoints(SEA, seaLog(guessed.seaKm) - seaLog(actual.seaKm))
  const elevation = guessed.openOcean
    ? 0
    : metricPoints(ELEVATION, guessed.elevation - actual.elevation)

  return {
    score: latitude + sea + elevation,
    openOcean: guessed.openOcean,
    metrics: [
      { id: 'latitude', guess: guess.lat, actual: location.lat, points: latitude, max: LATITUDE.max },
      { id: 'sea', guess: guessed.seaKm, actual: actual.seaKm, points: sea, max: SEA.max },
      { id: 'elevation', guess: guessed.elevation, actual: actual.elevation, points: elevation, max: ELEVATION.max },
    ],
  }
}
