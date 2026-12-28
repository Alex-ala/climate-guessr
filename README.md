# Climate Guessr

Guess a place on the world map from its climate charts.

## Run locally

```bash
docker compose up --build
```

Then open http://localhost:8080. For another port, use
`PORT=9000 docker compose up --build`. Stop it with `Ctrl+C`.

## Data sources

The files in `public/charts/` and `public/data/` are derived from the sources
below. Values were averaged, converted to local solar time, resampled, converted to
other formats and drawn as charts, so they differ from the originals.

| Used for | Source | Licence |
|---|---|---|
| Climate charts | [Weather data by Open-Meteo.com](https://open-meteo.com/), based on ERA5 / ERA5-Land (Copernicus Climate Change Service) and ECMWF IFS | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Köppen-Geiger classes | [Beck et al. (2023)](https://doi.org/10.1038/s41597-023-02549-6), 1991–2020 map at 0.1°, [version 2 of the dataset](https://doi.org/10.6084/m9.figshare.21789074.v2) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Elevation | [NOAA NCEI, ETOPO 2022](https://doi.org/10.25921/fd45-gt74) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Shorelines and lakes | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Background map (loaded live, not included here) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL](https://opendatacommons.org/licenses/odbl/) |

If you reuse the climate charts or the Köppen-Geiger grid, keep the credit and
licence link above.

Contains modified Copernicus Climate Change Service information. Neither the
European Commission nor ECMWF is responsible for any use of it. The data is
provided for a game, without warranty, and none of the sources endorse this
project.
