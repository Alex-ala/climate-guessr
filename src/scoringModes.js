import { loadKoppenGrid } from './koppen.js'
import { loadWorldGrid } from './scoring.js'

// loadGrid: fetches the data the mode needs for scoring, if any
export const SCORING_MODES = [
  { id: 'distance', name: 'Classic Guessr', summary: 'Get your pin as close to the real place as you can.' },
  { id: 'geography', name: 'Geography Class', summary: 'Match latitude, distance from the sea and elevation.', loadGrid: loadWorldGrid },
  { id: 'koppen', name: 'Climate Guru', summary: 'For experts: find the right Köppen-Geiger climate class.', loadGrid: loadKoppenGrid },
]
