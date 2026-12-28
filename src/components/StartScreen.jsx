import Attributions from './Attributions.jsx'
import ScoringInfo from './ScoringInfo.jsx'
import { SCORING_MODES } from '../scoringModes.js'
import './StartScreen.css'

export default function StartScreen({
  onStart, exampleLocation, scoringMode, onScoringModeChange, gridStatus,
}) {
  const mode = SCORING_MODES.find(m => m.id === scoringMode)
  const canStart = !mode.loadGrid || gridStatus === 'ready'

  return (
    <div className="start-screen">
      <div className="start-hero">
        <h1 className="start-title">
          <span className="title-icon">🌍</span> Climate Guessr
        </h1>
        <p className="start-subtitle">
          Can you identify a place from its climate?
        </p>

        <div className="how-to-play">
          <h2>How to play</h2>
          <ol>
            <li>You'll be shown a <strong>Walter Lieth climate diagram</strong> and a <strong>mean June diurnal cycle</strong> (in local solar time) for a mystery location.</li>
            <li>Study the temperature curve, precipitation pattern, and seasonal rhythm.</li>
            <li>Click on the world map to place your guess.</li>
            <li>Score up to <strong>5 000 pts</strong> per round. What counts depends on the scoring mode you choose below.</li>
          </ol>
        </div>

        {exampleLocation && (
          <div className="start-example">
            <h2>Example — charts for <em>{exampleLocation.name}, {exampleLocation.country}</em></h2>
            <div className="example-charts">
              <div className="chart-card">
                <span className="chart-label">Walter Lieth climate diagram</span>
                <img
                  src={exampleLocation.walter_lieth_chart}
                  alt={`Walter Lieth chart for ${exampleLocation.name}`}
                />
              </div>
              <div className="chart-card">
                <span className="chart-label">Mean diurnal cycle — June, local solar time</span>
                <img
                  src={exampleLocation.diurnal_june_chart}
                  alt={`Diurnal June chart for ${exampleLocation.name}`}
                />
              </div>
            </div>
            <p className="example-caption">
              This is <strong>{exampleLocation.name}</strong> ({exampleLocation.climate_zone}). During the game, you won't see the name — just the charts.
            </p>
            <Attributions showMap={false} />
          </div>
        )}

        <fieldset className="mode-picker">
          <legend>Scoring</legend>
          <div className="mode-options">
            {SCORING_MODES.map(({ id, name, summary }) => (
              <label key={id} className={`mode-option ${scoringMode === id ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="scoring-mode"
                  value={id}
                  checked={scoringMode === id}
                  onChange={() => onScoringModeChange(id)}
                />
                <span className="mode-name">{name}</span>
                <span className="mode-description">{summary}</span>
              </label>
            ))}
          </div>
          <ScoringInfo mode={mode} />
          {gridStatus === 'error' && (
            <p className="mode-error" role="alert">
              Couldn't load the data for {mode.name}.{' '}
              <button type="button" onClick={() => onScoringModeChange(mode.id)}>Try again</button>
              {' '}or play {SCORING_MODES[0].name}.
            </p>
          )}
        </fieldset>

        <button className="btn-start" onClick={onStart} disabled={!canStart}>
          {gridStatus === 'loading' ? 'Loading…' : 'Start Game'}
        </button>
      </div>
    </div>
  )
}
