import './StartScreen.css'

export default function StartScreen({ onStart, exampleLocation }) {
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
            <li>You'll be shown a <strong>Walter Lieth climate diagram</strong> and a <strong>mean June diurnal cycle</strong> for a mystery location.</li>
            <li>Study the temperature curve, precipitation pattern, and seasonal rhythm.</li>
            <li>Click on the world map to place your guess.</li>
            <li>Closer guesses score more points — up to <strong>5 000 pts</strong> for a perfect guess.</li>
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
                <span className="chart-label">Mean diurnal cycle — June</span>
                <img
                  src={exampleLocation.diurnal_june_chart}
                  alt={`Diurnal June chart for ${exampleLocation.name}`}
                />
              </div>
            </div>
            <p className="example-caption">
              This is <strong>{exampleLocation.name}</strong> ({exampleLocation.climate_zone}). During the game, you won't see the name — just the charts.
            </p>
          </div>
        )}

        <button className="btn-start" onClick={onStart}>
          Start Game
        </button>
      </div>
    </div>
  )
}
