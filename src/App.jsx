import { useState, useEffect, useCallback } from 'react'
import StartScreen from './components/StartScreen.jsx'
import GuessScreen from './components/GuessScreen.jsx'
import ResolutionScreen from './components/ResolutionScreen.jsx'
import { calcKoppenScore } from './koppen.js'
import { calcGeographyScore, calcScore, haversineKm } from './scoring.js'
import { SCORING_MODES } from './scoringModes.js'

export default function App() {
  const [locations, setLocations] = useState([])
  const [stage, setStage] = useState('start')
  const [currentLocation, setCurrentLocation] = useState(null)
  const [usedIds, setUsedIds] = useState(new Set())
  const [guess, setGuess] = useState(null)
  const [result, setResult] = useState(null)
  const [scoringMode, setScoringMode] = useState('distance')
  // By mode id: { status: 'loading' | 'ready' | 'error', data }
  const [grids, setGrids] = useState({})

  useEffect(() => {
    fetch('/data/locations.json')
      .then(r => r.json())
      .then(setLocations)
      .catch(err => console.error('Failed to load locations:', err))
  }, [])

  const pickLocation = useCallback((exclude = usedIds) => {
    if (locations.length === 0) return null
    const available = locations.filter(l => !exclude.has(l.id))
    if (available.length === 0) {
      // All locations used, reset
      const fresh = locations[Math.floor(Math.random() * locations.length)]
      setUsedIds(new Set([fresh.id]))
      return fresh
    }
    return available[Math.floor(Math.random() * available.length)]
  }, [locations, usedIds])

  function handleScoringModeChange(mode) {
    setScoringMode(mode)
    const { loadGrid } = SCORING_MODES.find(m => m.id === mode)
    const status = grids[mode]?.status
    // Selecting a mode again retries a failed load
    if (!loadGrid || status === 'loading' || status === 'ready') return
    const setGrid = grid => setGrids(previous => ({ ...previous, [mode]: grid }))
    setGrid({ status: 'loading' })
    loadGrid()
      .then(data => setGrid({ status: 'ready', data }))
      .catch(err => {
        console.error(`Failed to load data for ${mode} scoring:`, err)
        setGrid({ status: 'error' })
      })
  }

  function handleStart() {
    const loc = pickLocation(new Set())
    if (!loc) return
    setCurrentLocation(loc)
    setUsedIds(new Set([loc.id]))
    setGuess(null)
    setResult(null)
    setStage('guessing')
  }

  function handleGuess(latlng) {
    const distanceKm = haversineKm(
      latlng.lat, latlng.lng,
      currentLocation.lat, currentLocation.lon
    )
    const grid = grids[scoringMode]?.data
    const geography = scoringMode === 'geography'
      ? calcGeographyScore(grid, latlng, currentLocation)
      : null
    const koppen = scoringMode === 'koppen'
      ? calcKoppenScore(grid, latlng, currentLocation)
      : null
    setResult({
      guess: latlng,
      distanceKm: Math.round(distanceKm),
      score: (geography ?? koppen)?.score ?? calcScore(distanceKm),
      geography,
      koppen,
    })
    setStage('resolved')
  }

  function handleNextRound() {
    const newUsed = new Set(usedIds)
    const loc = pickLocation(newUsed)
    if (!loc) return
    setCurrentLocation(loc)
    newUsed.add(loc.id)
    setUsedIds(newUsed)
    setGuess(null)
    setResult(null)
    setStage('guessing')
  }

  if (stage === 'start') {
    return (
      <StartScreen
        onStart={handleStart}
        exampleLocation={locations[0] ?? null}
        scoringMode={scoringMode}
        onScoringModeChange={handleScoringModeChange}
        gridStatus={grids[scoringMode]?.status}
      />
    )
  }

  if (stage === 'guessing') {
    return (
      <GuessScreen
        location={currentLocation}
        onGuess={handleGuess}
        guess={guess}
        onGuessChange={setGuess}
      />
    )
  }

  return (
    <ResolutionScreen
      location={currentLocation}
      result={result}
      koppenGrid={grids.koppen?.data}
      onNextRound={handleNextRound}
    />
  )
}
