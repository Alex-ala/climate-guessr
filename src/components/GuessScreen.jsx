import { useState } from 'react'
import GameMap from './GameMap.jsx'
import './GameScreen.css'

export default function GuessScreen({ location, onGuess, guess, onGuessChange }) {
  function handleMapClick(latlng) {
    onGuessChange(latlng)
  }

  function handleGuess() {
    if (!guess) return
    onGuess(guess)
  }

  return (
    <div className="game-screen">
      <aside className="charts-panel">
        <div className="panel-header">
          <span className="panel-tag">Where is this place?</span>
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
          <button
            className="btn-guess"
            onClick={handleGuess}
            disabled={!guess}
          >
            {guess ? 'Confirm Guess' : 'Click the map to place your pin'}
          </button>
        </div>
      </aside>

      <div className="map-area">
        <GameMap
          mode="guess"
          guessPin={guess}
          onMapClick={handleMapClick}
        />
      </div>
    </div>
  )
}
