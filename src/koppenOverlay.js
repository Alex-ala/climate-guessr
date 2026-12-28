import { CELLS_PER_DEGREE, GRID_COLS, KOPPEN_CLASSES } from './koppen.js'

const SIZE = 2048
const HIGHLIGHT_ALPHA = 215
const FAINT_ALPHA = 45
// Latitude at which the square Web Mercator world map ends
export const MERCATOR_MAX_LAT = 85.0511

// Draws the grid as a square Web Mercator image, the projection of the map.
// The highlighted classes stand out, all others are faint.
export function drawKoppenOverlay(grid, highlightedIds) {
  const colors = [[0, 0, 0, 0], ...KOPPEN_CLASSES.map(({ id, color }) => (
    [...color, highlightedIds.includes(id) ? HIGHLIGHT_ALPHA : FAINT_ALPHA]
  ))]

  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')
  const image = context.createImageData(SIZE, SIZE)
  for (let y = 0; y < SIZE; y++) {
    const mercatorY = Math.PI * (1 - 2 * (y + 0.5) / SIZE)
    const lat = Math.atan(Math.sinh(mercatorY)) * 180 / Math.PI
    const row = Math.floor((90 - lat) * CELLS_PER_DEGREE)
    for (let x = 0; x < SIZE; x++) {
      const col = Math.floor((x + 0.5) / SIZE * GRID_COLS)
      image.data.set(colors[grid[row * GRID_COLS + col]], (y * SIZE + x) * 4)
    }
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL()
}
