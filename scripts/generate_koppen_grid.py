"""
Climate Guessr — Köppen-Geiger grid for the "Climate Guru" scoring mode
Writes public/data/koppen.bin, which the browser uses to look up the climate
class of any point on the map.

Usage:
    cd <repo-root>
    pip install -r scripts/requirements.txt
    python scripts/generate_koppen_grid.py

Only needs to run once: it covers the whole world, whatever the location list.

File format: 1800 rows x 3600 columns (0.1° cells; row 0 is the northernmost,
column 0 starts at 180°W), one byte per cell: 0 is sea, 1-30 are the classes
in the order of src/koppen.js.

Source: Beck et al. (2023), "High-resolution (1 km) Köppen-Geiger maps for
1901–2099 based on constrained CMIP6 projections", Scientific Data 10, 724,
doi:10.1038/s41597-023-02549-6. Maps: doi:10.6084/m9.figshare.21789074,
CC BY 4.0. Uses the 1991–2020 map.
"""

import hashlib
import io
import re
import zipfile

import numpy as np
import tifffile

from generate_world_grid import ROOT, download

OUT_PATH = ROOT / "public" / "data" / "koppen.bin"
MAPS_URL = "https://ndownloader.figshare.com/files/61012822"
MAPS_MD5 = "7fc2f5a15d4f5fe0ce59c9a9b502aa09"
MAP_NAME = "1991_2020/koppen_geiger_0p1.tif"
ROWS, COLS = 1800, 3600

CLASSES = (
    "Af Am Aw BWh BWk BSh BSk Csa Csb Csc Cwa Cwb Cwc Cfa Cfb Cfc "
    "Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd Dfa Dfb Dfc Dfd ET EF"
).split()


def main():
    path = download(MAPS_URL, "koppen_geiger_tif.zip")
    if hashlib.md5(path.read_bytes()).hexdigest() != MAPS_MD5:
        raise SystemExit(f"{path} is damaged or a different version; delete it and retry")

    with zipfile.ZipFile(path) as archive:
        legend = archive.read("legend.txt").decode("utf-8", "replace")
        with tifffile.TiffFile(io.BytesIO(archive.read(MAP_NAME))) as tif:
            page = tif.pages[0]
            grid = page.asarray()
            origin = page.tags["ModelTiepointTag"].value[3:5]

    codes = re.findall(r"^\s*(\d+):\s+(\w+)", legend, re.MULTILINE)
    if codes != [(str(i), code) for i, code in enumerate(CLASSES, 1)]:
        raise SystemExit("The class numbers in legend.txt have changed")
    if grid.shape != (ROWS, COLS) or not np.allclose(origin, (-180, 90)):
        raise SystemExit(f"Unexpected map layout: {grid.shape}, origin {origin}")
    if grid.min() < 0 or grid.max() > len(CLASSES):
        raise SystemExit("Unexpected values in the map")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_bytes(grid.astype(np.uint8).tobytes())
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
