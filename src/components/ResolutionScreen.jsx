import { useMemo, useState } from 'react'
import Attributions from './Attributions.jsx'
import GameMap from './GameMap.jsx'
import './GameScreen.css'
import { drawKoppenOverlay } from '../koppenOverlay.js'
import { MAX_SCORE } from '../scoring.js'
import './ResolutionScreen.css'

function ScoreBar({ score, max = MAX_SCORE }) {
  const pct = Math.round((score / max) * 100)
  return (
    <div className="score-bar-wrap">
      <div className="score-bar-track">
        <div className="score-bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function formatLatitude(lat) {
  return `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}`
}

const METRICS = {
  latitude: { label: 'Latitude', format: formatLatitude },
  sea: { label: 'Distance from sea or large lake', format: km => `${km.toLocaleString()} km` },
  elevation: { label: 'Elevation', format: m => `${m.toLocaleString()} m` },
}

function GeographyBreakdown({ geography }) {
  return (
    <div className="metric-list">
      {geography.metrics.map(({ id, guess, actual, points, max }) => {
        const { label, format } = METRICS[id]
        const inOcean = geography.openOcean && id !== 'latitude'
        return (
          <div key={id} className="metric">
            <div className="metric-head">
              <span>{label}</span>
              <span className="metric-points">{points.toLocaleString()} / {max.toLocaleString()}</span>
            </div>
            <ScoreBar score={points} max={max} />
            <div className="metric-values">
              <span>You: {inOcean ? 'open ocean' : format(guess)}</span>
              <span>Real: {format(actual)}</span>
            </div>
          </div>
        )
      })}
      <p className="metric-note">Sea distance and elevation are approximate values for the surrounding area (about 25 km).</p>
    </div>
  )
}

function describeSteps({ guess, steps }) {
  if (!guess) return 'Your pin is in the open ocean, which has no climate class.'
  if (steps === 0) return 'Exactly right: both places are in the same class.'
  if (steps === 1) return '1 step apart: neighbouring classes.'
  return `${steps} steps apart.`
}

function KoppenClassCard({ title, koppenClass }) {
  return (
    <div className="koppen-class">
      <span className="stat-label">{title}</span>
      <div className="koppen-class-head">
        <span className="koppen-swatch" style={{ background: `rgb(${koppenClass.color.join(' ')})` }} />
        <strong>{koppenClass.code}</strong>
        <span>{koppenClass.name}</span>
      </div>
      <p>{koppenClass.definition}</p>
    </div>
  )
}

function KoppenBreakdown({ koppen }) {
  const { guess, actual, steps } = koppen
  return (
    <div className="koppen-breakdown">
      <p>{describeSteps(koppen)}</p>
      {guess && steps > 0 && <KoppenClassCard title="Your guess" koppenClass={guess} />}
      <KoppenClassCard
        title={steps === 0 ? 'Your guess and real location' : 'Real location'}
        koppenClass={actual}
      />
    </div>
  )
}

export default function ResolutionScreen({ location, result, koppenGrid, onNextRound }) {
  const { guess, distanceKm, score, geography, koppen } = result
  const [showZones, setShowZones] = useState(true)
  const overlayUrl = useMemo(() => {
    if (!koppen) return null
    const ids = [koppen.guess, koppen.actual].filter(Boolean).map(c => c.id)
    return drawKoppenOverlay(koppenGrid, ids)
  }, [koppen, koppenGrid])

  return (
    <div className="game-screen">
      <aside className="charts-panel">
        <div className="panel-header">
          <span className="panel-tag resolution">Round Result</span>
        </div>

        <div className="result-card">
          <div className="result-location">
            <span className="result-name">{location.name}</span>
            <span className="result-country">{location.country}</span>
            {/* Climate Guru shows the class in its own card below */}
            {!koppen && <span className="result-zone">{location.climate_zone}</span>}
          </div>

          <div className="result-stats">
            <div className="stat">
              <span className="stat-value">{distanceKm.toLocaleString()} km</span>
              <span className="stat-label">from the real location</span>
            </div>
            <div className="stat">
              <span className="stat-value score-value">{score.toLocaleString()}</span>
              <span className="stat-label">points</span>
            </div>
          </div>

          <ScoreBar score={score} />

          {geography && <GeographyBreakdown geography={geography} />}
          {koppen && <KoppenBreakdown koppen={koppen} />}

          <div className="legend">
            <span className="legend-dot guess-dot" /> Your guess
            <span className="legend-dot real-dot" /> Real location
          </div>
        </div>

        <div className="charts-scroll">
          <div className="chart-block">
            <span className="chart-label">Walter Lieth Climate Diagram</span>
            <img
              src={location.walter_lieth_chart}
              alt="Walter Lieth climate chart"
              className="chart-img"
            />
          </div>

          <div className="chart-block">
            <span className="chart-label">Mean Diurnal Cycle — June, Local Solar Time</span>
            <img
              src={location.diurnal_june_chart}
              alt="Diurnal June climate chart"
              className="chart-img"
            />
          </div>

          <Attributions showGrid={Boolean(geography)} showKoppen={Boolean(koppen)} />
        </div>

        <div className="panel-footer">
          <button className="btn-next" onClick={onNextRound}>
            Next Round →
          </button>
        </div>
      </aside>

      <div className="map-area">
        <GameMap
          mode="resolve"
          guessPin={guess}
          realPin={location}
          overlayUrl={showZones ? overlayUrl : null}
        />
        {overlayUrl && (
          <button
            type="button"
            className="btn-zones"
            aria-pressed={showZones}
            onClick={() => setShowZones(!showZones)}
          >
            {showZones ? 'Hide climate zones' : 'Show climate zones'}
          </button>
        )}
      </div>
    </div>
  )
}
