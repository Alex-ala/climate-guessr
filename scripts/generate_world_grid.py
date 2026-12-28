"""
Climate Guessr — world grid for the "Geography Class" scoring mode
Writes public/data/world_grid.bin, which the browser uses to look up elevation
and distance from the sea (or a large lake) for any point on the map.

Usage:
    cd <repo-root>
    pip install -r scripts/requirements.txt
    python scripts/generate_world_grid.py

Only needs to run once: it covers the whole world, whatever the location list.

File format: two consecutive little-endian Int16 layers of 720 rows x 1440
columns (0.25° cells; row 0 is the northernmost, column 0 starts at 180°W):
  1. mean elevation of the land in the cell, in metres (0 if there is no land)
  2. distance to the nearest shoreline in km, negative if the cell is water

Sources:
  - ETOPO 2022, NOAA NCEI, doi:10.25921/fd45-gt74
  - Natural Earth 1:10m land and lakes (public domain)
"""

from pathlib import Path

import numpy as np
import requests
import shapefile
import tifffile
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

ROOT = Path(__file__).parent.parent
CACHE_DIR = ROOT / ".cache" / "grid"
OUT_PATH = ROOT / "public" / "data" / "world_grid.bin"

ETOPO_URL = (
    "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/"
    "60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif"
)
NATURAL_EARTH_URL = "https://naciscdn.org/naturalearth/10m/physical/{}.zip"

ROWS, COLS = 720, 1440
BLOCK = 15  # 1 arc-minute pixels per 0.25° cell
FINE_ROWS, FINE_COLS = ROWS * BLOCK, COLS * BLOCK
MIN_LAKE_KM2 = 10_000
LOWEST_LAND_M = -450  # Dead Sea shore; anything deeper is seabed
EARTH_RADIUS_KM = 6371
KM_PER_DEGREE = 111.2


def download(url, name=None):
    """Download url into the cache unless it is already there."""
    path = CACHE_DIR / (name or url.rsplit("/", 1)[1])
    if not path.exists():
        print(f"Downloading {path.name} …", flush=True)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        with requests.get(url, stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(part, "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        part.rename(path)
    return path


def read_rings(path):
    """Yield (signed area in km², points) per ring; outer rings are positive."""
    with shapefile.Reader(str(path)) as reader:
        for shape in reader.iterShapes():
            points = np.array(shape.points)
            for start, end in zip(shape.parts, [*shape.parts[1:], len(points)]):
                ring = points[start:end]
                x, y = ring[:, 0], ring[:, 1]
                # Shapefile outer rings run clockwise, hence the order of terms
                area = 0.5 * np.sum(np.roll(x, -1) * y - x * np.roll(y, -1))
                area *= KM_PER_DEGREE**2 * np.cos(np.radians(y.mean()))
                yield area, ring


def rasterize_land():
    """Boolean land mask at 1 arc-minute; large lakes count as water."""
    img = Image.new("L", (FINE_COLS, FINE_ROWS), 0)
    draw = ImageDraw.Draw(img)

    def fill(rings, outer, inner):
        # Largest first, so islands in lakes or inland seas end up on top
        for area, ring in sorted(rings, key=lambda r: -abs(r[0])):
            pixels = np.column_stack([
                (ring[:, 0] + 180) * 60 - 0.5,
                (90 - ring[:, 1]) * 60 - 0.5,
            ])
            draw.polygon(pixels.ravel().tolist(), fill=outer if area > 0 else inner)

    fill(read_rings(download(NATURAL_EARTH_URL.format("ne_10m_land"))), 1, 0)

    lakes = []
    keep = False
    for area, ring in read_rings(download(NATURAL_EARTH_URL.format("ne_10m_lakes"))):
        if area > 0:
            keep = area >= MIN_LAKE_KM2
        if keep:  # an island ring follows the lake it belongs to
            lakes.append((area, ring))
    print(f"Lakes over {MIN_LAKE_KM2:,} km²: {sum(a > 0 for a, _ in lakes)}")
    fill(lakes, 0, 1)

    return np.array(img, dtype=bool)


def unit_vectors(lat, lon):
    lat, lon = np.radians(lat), np.radians(lon)
    return np.column_stack([
        np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat),
    ])


def block_sum(a):
    return a.reshape(ROWS, BLOCK, COLS, BLOCK).sum(axis=(1, 3))


def shoreline_distance(land, is_land_cell):
    """Signed great-circle km from each cell centre to the nearest shoreline."""
    shore = land & ~np.roll(land, 1, axis=1)
    shore |= land & ~np.roll(land, -1, axis=1)
    shore[1:] |= land[1:] & ~land[:-1]
    shore[:-1] |= land[:-1] & ~land[1:]
    r, c = np.nonzero(shore)
    tree = cKDTree(unit_vectors(90 - (r + 0.5) / 60, (c + 0.5) / 60 - 180))

    lat = 90 - (np.arange(ROWS) + 0.5) * 0.25
    lon = (np.arange(COLS) + 0.5) * 0.25 - 180
    lat, lon = np.meshgrid(lat, lon, indexing="ij")
    chord, _ = tree.query(unit_vectors(lat.ravel(), lon.ravel()), workers=-1)
    km = 2 * EARTH_RADIUS_KM * np.arcsin(chord / 2)
    return np.where(is_land_cell, 1, -1) * km.reshape(ROWS, COLS)


def main():
    land = rasterize_land()
    elevation = tifffile.imread(download(ETOPO_URL))
    if elevation.shape != land.shape:
        raise SystemExit(f"Unexpected ETOPO size {elevation.shape}")

    # The simplified shoreline overlaps deep water in places; leave that out
    dry = land & (elevation > LOWEST_LAND_M)
    total = block_sum(np.where(dry, elevation, 0).astype(np.float64))
    mean_elevation = total / np.maximum(block_sum(dry), 1)
    distance = shoreline_distance(land, block_sum(land) * 2 >= BLOCK**2)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "wb") as f:
        for layer in (mean_elevation, distance):
            f.write(np.rint(layer).astype("<i2").tobytes())
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
