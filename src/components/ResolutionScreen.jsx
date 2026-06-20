import GameMap from './GameMap.jsx'
import './GameScreen.css'
import './ResolutionScreen.css'

function ScoreBar({ score }) {
  const pct = Math.round((score / 5000) * 100)
  return (
    <div className="score-bar-wrap">
      <div className="score-bar-track">
        <div className="score-bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export default function ResolutionScreen({ location, result, onNextRound }) {
  const { guess, distanceKm, score } = result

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
            <span className="result-zone">{location.climate_zone}</span>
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
            <span className="chart-label">Mean Diurnal Cycle — June</span>
            <img
              src={location.diurnal_june_chart}
              alt="Diurnal June climate chart"
              className="chart-img"
            />
          </div>

          <div className="chart-attributions">
            Climate data: <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo.com</a> · ERA5 / Copernicus C3S<br />
            Map: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors
          </div>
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
        />
      </div>
    </div>
  )
}
