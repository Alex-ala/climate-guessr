import { KOPPEN_CLASSES, STEP_POINTS } from '../koppen.js'
import { calcScore, ELEVATION, LATITUDE, SEA } from '../scoring.js'
import './ScoringInfo.css'

const EXAMPLE_CLASS = KOPPEN_CLASSES.find(c => c.code === 'Cfb')

function PointsTable({ rows }) {
  return (
    <table className="points-table">
      <tbody>
        {rows.map(([label, points]) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{points.toLocaleString()} pts</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DistanceInfo() {
  return (
    <>
      <p>Based on the <strong>distance in km</strong> between your pin and the real place. The right climate on the wrong continent earns next to nothing.</p>
      <PointsTable rows={[0, 500, 1500, 3000, 6000].map(km => [`${km.toLocaleString()} km away`, calcScore(km)])} />
    </>
  )
}

function GeographyInfo() {
  return (
    <>
      <p>Based on <strong>three features that shape a climate</strong>. Longitude doesn't count, so a similar spot on another continent can earn full points.</p>
      <PointsTable
        rows={[
          ['Latitude (north or south of the equator matters)', LATITUDE.max],
          ['Distance from the sea or a large lake', SEA.max],
          ['Elevation', ELEVATION.max],
        ]}
      />
      <p>These are the maximum points. They drop as the difference grows. A pin in the open ocean only earns points for latitude.</p>
    </>
  )
}

function KoppenInfo() {
  const stepRows = STEP_POINTS.map((points, steps) => [
    steps === 0 ? 'Same class' : `${steps} ${steps === 1 ? 'step' : 'steps'} apart`,
    points,
  ])
  return (
    <>
      <p>Based on the <strong>Köppen-Geiger classification</strong>, which sorts the world's climates into 30 classes by temperature and rainfall. Only the class at your pin counts, not where on Earth it is.</p>
      <p>The code is read letter by letter. For example, <strong>{EXAMPLE_CLASS.code}</strong> is “{EXAMPLE_CLASS.name}”. The first letter is the main group: A tropical, B arid, C temperate, D cold, E polar.</p>
      <PointsTable rows={[...stepRows, [`${STEP_POINTS.length} or more steps apart, or open ocean`, 0]]} />
      <p>One step means crossing a single threshold: Cfa and Cfb differ only in summer heat, so they are neighbours. Zones can be narrow, so zoom in before placing your pin.</p>
    </>
  )
}

const INFO = { distance: DistanceInfo, geography: GeographyInfo, koppen: KoppenInfo }

export default function ScoringInfo({ mode }) {
  const Info = INFO[mode.id]
  return (
    <section className="scoring-info" aria-live="polite">
      <h3>How {mode.name} is scored</h3>
      <Info />
    </section>
  )
}
