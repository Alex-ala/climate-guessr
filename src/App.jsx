import { useState, useEffect, useCallback } from 'react'
import StartScreen from './components/StartScreen.jsx'
import GuessScreen from './components/GuessScreen.jsx'
import ResolutionScreen from './components/ResolutionScreen.jsx'

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function calcScore(distanceKm) {
  return Math.round(5000 * Math.exp(-distanceKm / 1500))
}

export default function App() {
  const [locations, setLocations] = useState([])
  const [stage, setStage] = useState('start')
  const [currentLocation, setCurrentLocation] = useState(null)
  const [usedIds, setUsedIds] = useState(new Set())
  const [guess, setGuess] = useState(null)
  const [result, setResult] = useState(null)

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
    setResult({
      guess: latlng,
      distanceKm: Math.round(distanceKm),
      score: calcScore(distanceKm),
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
    return <StartScreen onStart={handleStart} exampleLocation={locations[0] ?? null} />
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
