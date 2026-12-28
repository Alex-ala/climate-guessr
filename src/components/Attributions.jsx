import './Attributions.css'

function Link({ href, children }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>
}

export default function Attributions({ showMap = true, showGrid = false, showKoppen = false }) {
  return (
    <div className="chart-attributions">
      Charts: <Link href="https://open-meteo.com/">Weather data by Open-Meteo.com</Link>
      {' '}(<Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>), averaged and redrawn.
      {' '}Based on ERA5 / Copernicus C3S and ECMWF IFS.
      {showMap && (
        <>
          <br />
          Map: © <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> contributors
        </>
      )}
      {showGrid && (
        <>
          <br />
          Elevation: <Link href="https://doi.org/10.25921/fd45-gt74">NOAA ETOPO 2022</Link>
          {' '}· Shorelines: <Link href="https://www.naturalearthdata.com">Natural Earth</Link>
        </>
      )}
      {showKoppen && (
        <>
          <br />
          Climate classes: <Link href="https://doi.org/10.1038/s41597-023-02549-6">Beck et al. (2023)</Link>
          {' '}(<Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>), 1991–2020 map, recoloured.
        </>
      )}
    </div>
  )
}
