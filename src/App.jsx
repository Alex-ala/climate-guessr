import { useState, useEffect, useCallback } from 'react'
import StartScreen from './components/StartScreen.jsx'
import GuessScreen from './components/GuessScreen.jsx'
import ResolutionScreen from './components/ResolutionScreen.jsx'
import { calcClimateScore, calcScore, haversineKm, loadWorldGrid } from './scoring.js'

export default function App() {
  const [locations, setLocations] = useState([])
  const [stage, setStage] = useState('start')
  const [currentLocation, setCurrentLocation] = useState(null)
  const [usedIds, setUsedIds] = useState(new Set())
  const [guess, setGuess] = useState(null)
  const [result, setResult] = useState(null)
  const [scoringMode, setScoringMode] = useState('distance')
  const [worldGrid, setWorldGrid] = useState(null)
  const [gridStatus, setGridStatus] = useState('idle') // idle | loading | ready | error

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
    // Only Climate mode needs the grid. Selecting it again retries a failed load.
    if (mode !== 'climate' || gridStatus === 'loading' || gridStatus === 'ready') return
    setGridStatus('loading')
    loadWorldGrid()
      .then(grid => {
        setWorldGrid(grid)
        setGridStatus('ready')
      })
      .catch(err => {
        console.error('Failed to load world grid:', err)
        setGridStatus('error')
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
    const climate = scoringMode === 'climate'
      ? calcClimateScore(worldGrid, latlng, currentLocation)
      : null
    setResult({
      guess: latlng,
      distanceKm: Math.round(distanceKm),
      score: climate ? climate.score : calcScore(distanceKm),
      climate,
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
        gridStatus={gridStatus}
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
      onNextRound={handleNextRound}
    />
  )
}
