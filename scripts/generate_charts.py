"""
Climate Guessr — data pipeline
Fetches climate data from Open-Meteo (free, no API key) for 120 locations,
generates Walter Lieth diagrams and mean June diurnal cycle charts,
and writes public/data/locations.json.

Usage:
    cd <repo-root>
    pip install -r scripts/requirements.txt
    python scripts/generate_charts.py
    python scripts/generate_charts.py --only manaus tokyo   # just these

Charts are saved to public/charts/
Fetched values are kept in .cache/climate/, so charts can be redrawn offline
(delete the chart files and run again)
Metadata is saved to public/data/locations.json
"""

import argparse
import json
import time
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import requests
from tqdm import tqdm

# ── Paths ──────────────────────────────────────────────────────────────────
ROOT = Path(__file__).parent.parent
CHARTS_DIR = ROOT / 'public' / 'charts'
DATA_DIR = ROOT / 'public' / 'data'
CACHE_DIR = ROOT / '.cache' / 'climate'
CHARTS_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

# ── Location catalogue ─────────────────────────────────────────────────────
# climate_zone is the class on the Köppen-Geiger map used for scoring (see
# generate_koppen_grid.py). The headings are only a rough grouping.
LOCATIONS = [
    # Tropical Rainforest (Af)
    {"id": "manaus",        "name": "Manaus",         "country": "Brazil",      "lat": -3.10,  "lon": -60.02, "climate_zone": "Af"},
    {"id": "singapore",     "name": "Singapore",      "country": "Singapore",   "lat":  1.35,  "lon": 103.82, "climate_zone": "Af"},
    {"id": "lagos",         "name": "Lagos",          "country": "Nigeria",     "lat":  6.52,  "lon":  3.38,  "climate_zone": "Aw"},
    {"id": "iquitos",       "name": "Iquitos",        "country": "Peru",        "lat": -3.75,  "lon": -73.25, "climate_zone": "Af"},
    {"id": "kuala_lumpur",  "name": "Kuala Lumpur",   "country": "Malaysia",    "lat":  3.14,  "lon": 101.69, "climate_zone": "Af"},
    {"id": "libreville",    "name": "Libreville",     "country": "Gabon",       "lat":  0.39,  "lon":  9.45,  "climate_zone": "Am"},
    {"id": "belem",         "name": "Belém",          "country": "Brazil",      "lat": -1.46,  "lon": -48.50, "climate_zone": "Af"},
    {"id": "colombo",       "name": "Colombo",        "country": "Sri Lanka",   "lat":  6.93,  "lon":  79.85, "climate_zone": "Af"},
    # Tropical Monsoon (Am)
    {"id": "yangon",        "name": "Yangon",         "country": "Myanmar",     "lat": 16.87,  "lon":  96.19, "climate_zone": "Am"},
    {"id": "mumbai",        "name": "Mumbai",         "country": "India",       "lat": 19.07,  "lon":  72.88, "climate_zone": "Am"},
    {"id": "conakry",       "name": "Conakry",        "country": "Guinea",      "lat":  9.54,  "lon": -13.68, "climate_zone": "Am"},
    # Tropical Savanna (Aw)
    {"id": "nairobi",       "name": "Nairobi",        "country": "Kenya",       "lat": -1.29,  "lon":  36.82, "climate_zone": "Aw"},
    {"id": "darwin",        "name": "Darwin",         "country": "Australia",   "lat": -12.46, "lon": 130.84, "climate_zone": "Aw"},
    {"id": "havana",        "name": "Havana",         "country": "Cuba",        "lat": 23.13,  "lon": -82.38, "climate_zone": "Aw"},
    {"id": "bangkok",       "name": "Bangkok",        "country": "Thailand",    "lat": 13.75,  "lon": 100.52, "climate_zone": "Aw"},
    {"id": "ouagadougou",   "name": "Ouagadougou",    "country": "Burkina Faso","lat": 12.36,  "lon": -1.53,  "climate_zone": "BSh"},
    {"id": "caracas",       "name": "Caracas",        "country": "Venezuela",   "lat": 10.48,  "lon": -66.88, "climate_zone": "Aw"},
    {"id": "harare",        "name": "Harare",         "country": "Zimbabwe",    "lat": -17.83, "lon":  31.05, "climate_zone": "Cwb"},
    {"id": "bamako",        "name": "Bamako",         "country": "Mali",        "lat": 12.65,  "lon": -8.00,  "climate_zone": "Aw"},
    {"id": "accra",         "name": "Accra",          "country": "Ghana",       "lat":  5.56,  "lon": -0.20,  "climate_zone": "Aw"},
    # Hot Desert (BWh)
    {"id": "cairo",         "name": "Cairo",          "country": "Egypt",       "lat": 30.06,  "lon":  31.25, "climate_zone": "BWh"},
    {"id": "riyadh",        "name": "Riyadh",         "country": "Saudi Arabia","lat": 24.69,  "lon":  46.72, "climate_zone": "BWh"},
    {"id": "phoenix",       "name": "Phoenix",        "country": "USA",         "lat": 33.45,  "lon": -112.07,"climate_zone": "BWh"},
    {"id": "lima",          "name": "Lima",           "country": "Peru",        "lat": -12.05, "lon": -77.04, "climate_zone": "BWh"},
    {"id": "khartoum",      "name": "Khartoum",       "country": "Sudan",       "lat": 15.56,  "lon":  32.53, "climate_zone": "BWh"},
    {"id": "muscat",        "name": "Muscat",         "country": "Oman",        "lat": 23.59,  "lon":  58.59, "climate_zone": "BWh"},
    {"id": "alice_springs", "name": "Alice Springs",  "country": "Australia",   "lat": -23.70, "lon": 133.88, "climate_zone": "BWh"},
    {"id": "kuwait_city",   "name": "Kuwait City",    "country": "Kuwait",      "lat": 29.37,  "lon":  47.98, "climate_zone": "BWh"},
    # Cold Desert / Semi-arid (BWk / BSk)
    {"id": "ulaanbaatar",   "name": "Ulaanbaatar",    "country": "Mongolia",    "lat": 47.91,  "lon": 106.88, "climate_zone": "BSk"},
    {"id": "reno",          "name": "Reno",           "country": "USA",         "lat": 39.53,  "lon": -119.81,"climate_zone": "Csa"},
    {"id": "almaty",        "name": "Almaty",         "country": "Kazakhstan",  "lat": 43.24,  "lon":  76.89, "climate_zone": "Dfa"},
    {"id": "astana",        "name": "Astana",         "country": "Kazakhstan",  "lat": 51.18,  "lon":  71.45, "climate_zone": "Dfb"},
    {"id": "ankara",        "name": "Ankara",         "country": "Turkey",      "lat": 39.93,  "lon":  32.87, "climate_zone": "Csa"},
    # Hot Semi-arid (BSh)
    {"id": "delhi",         "name": "Delhi",          "country": "India",       "lat": 28.65,  "lon":  77.23, "climate_zone": "BSh"},
    {"id": "johannesburg",  "name": "Johannesburg",   "country": "South Africa","lat": -26.20, "lon":  28.04, "climate_zone": "Cwb"},
    {"id": "marrakech",     "name": "Marrakech",      "country": "Morocco",     "lat": 31.63,  "lon": -7.99,  "climate_zone": "BSh"},
    {"id": "dakar",         "name": "Dakar",          "country": "Senegal",     "lat": 14.72,  "lon": -17.47, "climate_zone": "BSh"},
    {"id": "tehran",        "name": "Tehran",         "country": "Iran",        "lat": 35.69,  "lon":  51.39, "climate_zone": "BSk"},
    # Mediterranean Hot (Csa)
    {"id": "rome",          "name": "Rome",           "country": "Italy",       "lat": 41.90,  "lon":  12.50, "climate_zone": "Csa"},
    {"id": "athens",        "name": "Athens",         "country": "Greece",      "lat": 37.98,  "lon":  23.73, "climate_zone": "Csa"},
    {"id": "los_angeles",   "name": "Los Angeles",    "country": "USA",         "lat": 34.05,  "lon": -118.24,"climate_zone": "Csa"},
    {"id": "cape_town",     "name": "Cape Town",      "country": "South Africa","lat": -33.93, "lon":  18.42, "climate_zone": "Csb"},
    {"id": "santiago",      "name": "Santiago",       "country": "Chile",       "lat": -33.46, "lon": -70.65, "climate_zone": "BSk"},
    {"id": "perth",         "name": "Perth",          "country": "Australia",   "lat": -31.95, "lon": 115.86, "climate_zone": "Csa"},
    {"id": "seville",       "name": "Seville",        "country": "Spain",       "lat": 37.39,  "lon": -5.99,  "climate_zone": "Csa"},
    {"id": "jerusalem",     "name": "Jerusalem",      "country": "Israel",      "lat": 31.78,  "lon":  35.22, "climate_zone": "Csa"},
    {"id": "algiers",       "name": "Algiers",        "country": "Algeria",     "lat": 36.74,  "lon":  3.06,  "climate_zone": "Csa"},
    # Mediterranean Warm (Csb)
    {"id": "san_francisco", "name": "San Francisco",  "country": "USA",         "lat": 37.77,  "lon": -122.42,"climate_zone": "Csb"},
    {"id": "lisbon",        "name": "Lisbon",         "country": "Portugal",    "lat": 38.72,  "lon": -9.14,  "climate_zone": "Csb"},
    {"id": "casablanca",    "name": "Casablanca",     "country": "Morocco",     "lat": 33.59,  "lon": -7.62,  "climate_zone": "Csa"},
    # Humid Subtropical (Cfa)
    {"id": "new_york",      "name": "New York",       "country": "USA",         "lat": 40.71,  "lon": -74.01, "climate_zone": "Cfa"},
    {"id": "tokyo",         "name": "Tokyo",          "country": "Japan",       "lat": 35.68,  "lon": 139.69, "climate_zone": "Cfa"},
    {"id": "sydney",        "name": "Sydney",         "country": "Australia",   "lat": -33.87, "lon": 151.21, "climate_zone": "Cfa"},
    {"id": "buenos_aires",  "name": "Buenos Aires",   "country": "Argentina",   "lat": -34.61, "lon": -58.38, "climate_zone": "Cfa"},
    {"id": "shanghai",      "name": "Shanghai",       "country": "China",       "lat": 31.23,  "lon": 121.47, "climate_zone": "Cfa"},
    {"id": "new_orleans",   "name": "New Orleans",    "country": "USA",         "lat": 29.95,  "lon": -90.07, "climate_zone": "Cfa"},
    {"id": "sao_paulo",     "name": "São Paulo",      "country": "Brazil",      "lat": -23.55, "lon": -46.63, "climate_zone": "Cfa"},
    {"id": "brisbane",      "name": "Brisbane",       "country": "Australia",   "lat": -27.47, "lon": 153.02, "climate_zone": "Cfa"},
    {"id": "montevideo",    "name": "Montevideo",     "country": "Uruguay",     "lat": -34.90, "lon": -56.19, "climate_zone": "Cfa"},
    {"id": "osaka",         "name": "Osaka",          "country": "Japan",       "lat": 34.69,  "lon": 135.50, "climate_zone": "Cfa"},
    {"id": "chengdu",       "name": "Chengdu",        "country": "China",       "lat": 30.57,  "lon": 104.07, "climate_zone": "Cwa"},
    {"id": "tbilisi",       "name": "Tbilisi",        "country": "Georgia",     "lat": 41.69,  "lon":  44.83, "climate_zone": "Cfa"},
    # Oceanic / Marine West Coast (Cfb)
    {"id": "london",        "name": "London",         "country": "UK",          "lat": 51.51,  "lon": -0.13,  "climate_zone": "Cfb"},
    {"id": "paris",         "name": "Paris",          "country": "France",      "lat": 48.86,  "lon":  2.35,  "climate_zone": "Cfb"},
    {"id": "berlin",        "name": "Berlin",         "country": "Germany",     "lat": 52.52,  "lon":  13.41, "climate_zone": "Cfb"},
    {"id": "amsterdam",     "name": "Amsterdam",      "country": "Netherlands", "lat": 52.37,  "lon":  4.89,  "climate_zone": "Cfb"},
    {"id": "melbourne",     "name": "Melbourne",      "country": "Australia",   "lat": -37.81, "lon": 144.96, "climate_zone": "Cfb"},
    {"id": "auckland",      "name": "Auckland",       "country": "New Zealand", "lat": -36.87, "lon": 174.76, "climate_zone": "Cfb"},
    {"id": "vancouver",     "name": "Vancouver",      "country": "Canada",      "lat": 49.28,  "lon": -123.12,"climate_zone": "Cfb"},
    {"id": "dublin",        "name": "Dublin",         "country": "Ireland",     "lat": 53.33,  "lon": -6.25,  "climate_zone": "Cfb"},
    {"id": "edinburgh",     "name": "Edinburgh",      "country": "UK",          "lat": 55.95,  "lon": -3.19,  "climate_zone": "Cfb"},
    {"id": "bordeaux",      "name": "Bordeaux",       "country": "France",      "lat": 44.84,  "lon": -0.58,  "climate_zone": "Cfb"},
    {"id": "bern",          "name": "Bern",           "country": "Switzerland", "lat": 46.95,  "lon":  7.44,  "climate_zone": "Cfb"},
    {"id": "brussels",      "name": "Brussels",       "country": "Belgium",     "lat": 50.85,  "lon":  4.35,  "climate_zone": "Cfb"},
    {"id": "porto",         "name": "Porto",          "country": "Portugal",    "lat": 41.16,  "lon": -8.63,  "climate_zone": "Csb"},
    # Humid Continental (Dfa / Dfb)
    {"id": "chicago",       "name": "Chicago",        "country": "USA",         "lat": 41.88,  "lon": -87.63, "climate_zone": "Dfa"},
    {"id": "warsaw",        "name": "Warsaw",         "country": "Poland",      "lat": 52.23,  "lon":  21.01, "climate_zone": "Dfb"},
    {"id": "bucharest",     "name": "Bucharest",      "country": "Romania",     "lat": 44.43,  "lon":  26.10, "climate_zone": "Dfa"},
    {"id": "kyiv",          "name": "Kyiv",           "country": "Ukraine",     "lat": 50.45,  "lon":  30.52, "climate_zone": "Dfb"},
    {"id": "minsk",         "name": "Minsk",          "country": "Belarus",     "lat": 53.90,  "lon":  27.57, "climate_zone": "Dfb"},
    {"id": "seoul",         "name": "Seoul",          "country": "South Korea", "lat": 37.57,  "lon": 127.00, "climate_zone": "Dwa"},
    {"id": "harbin",        "name": "Harbin",         "country": "China",       "lat": 45.75,  "lon": 126.64, "climate_zone": "Dwa"},
    {"id": "minneapolis",   "name": "Minneapolis",    "country": "USA",         "lat": 44.98,  "lon": -93.27, "climate_zone": "Dfa"},
    {"id": "toronto",       "name": "Toronto",        "country": "Canada",      "lat": 43.65,  "lon": -79.38, "climate_zone": "Dfa"},
    {"id": "montreal",      "name": "Montreal",       "country": "Canada",      "lat": 45.51,  "lon": -73.55, "climate_zone": "Dfb"},
    {"id": "riga",          "name": "Riga",           "country": "Latvia",      "lat": 56.95,  "lon":  24.11, "climate_zone": "Dfb"},
    {"id": "stockholm",     "name": "Stockholm",      "country": "Sweden",      "lat": 59.33,  "lon":  18.07, "climate_zone": "Dfb"},
    {"id": "helsinki",      "name": "Helsinki",       "country": "Finland",     "lat": 60.17,  "lon":  24.93, "climate_zone": "Dfb"},
    {"id": "oslo",          "name": "Oslo",           "country": "Norway",      "lat": 59.91,  "lon":  10.75, "climate_zone": "Dfb"},
    {"id": "moscow",        "name": "Moscow",         "country": "Russia",      "lat": 55.75,  "lon":  37.62, "climate_zone": "Dfb"},
    {"id": "vladivostok",   "name": "Vladivostok",    "country": "Russia",      "lat": 43.12,  "lon": 131.89, "climate_zone": "Dwb"},
    {"id": "sapporo",       "name": "Sapporo",        "country": "Japan",       "lat": 43.06,  "lon": 141.35, "climate_zone": "Dfb"},
    # Subarctic (Dfc)
    {"id": "fairbanks",     "name": "Fairbanks",      "country": "USA",         "lat": 64.84,  "lon": -147.72,"climate_zone": "Dfb"},
    {"id": "anchorage",     "name": "Anchorage",      "country": "USA",         "lat": 61.22,  "lon": -149.90,"climate_zone": "Dsc"},
    {"id": "yellowknife",   "name": "Yellowknife",    "country": "Canada",      "lat": 62.45,  "lon": -114.37,"climate_zone": "Dfc"},
    {"id": "oulu",          "name": "Oulu",           "country": "Finland",     "lat": 65.01,  "lon":  25.47, "climate_zone": "Dfc"},
    {"id": "murmansk",      "name": "Murmansk",       "country": "Russia",      "lat": 68.97,  "lon":  33.07, "climate_zone": "Dfc"},
    {"id": "yakutsk",       "name": "Yakutsk",        "country": "Russia",      "lat": 62.03,  "lon": 129.73, "climate_zone": "Dfc"},
    # Tundra / Polar (ET / EF)
    {"id": "reykjavik",     "name": "Reykjavik",      "country": "Iceland",     "lat": 64.13,  "lon": -21.82, "climate_zone": "Cfc"},
    {"id": "tromso",        "name": "Tromsø",         "country": "Norway",      "lat": 69.65,  "lon":  18.96, "climate_zone": "Dfc"},
    {"id": "barrow",        "name": "Utqiagvik",      "country": "USA",         "lat": 71.29,  "lon": -156.79,"climate_zone": "ET"},
    {"id": "longyearbyen",  "name": "Longyearbyen",   "country": "Norway",      "lat": 78.22,  "lon":  15.63, "climate_zone": "ET"},
    {"id": "nuuk",          "name": "Nuuk",           "country": "Greenland",   "lat": 64.18,  "lon": -51.74, "climate_zone": "ET"},
    {"id": "ushuaia",       "name": "Ushuaia",        "country": "Argentina",   "lat": -54.81, "lon": -68.31, "climate_zone": "ET"},
    # Highland / Mountain (H / Cwb / Cfb)
    {"id": "addis_ababa",   "name": "Addis Ababa",    "country": "Ethiopia",    "lat":  9.03,  "lon":  38.74, "climate_zone": "Cwb"},
    {"id": "mexico_city",   "name": "Mexico City",    "country": "Mexico",      "lat": 19.43,  "lon": -99.13, "climate_zone": "Cwb"},
    {"id": "bogota",        "name": "Bogotá",         "country": "Colombia",    "lat":  4.71,  "lon": -74.07, "climate_zone": "Cfb"},
    {"id": "quito",         "name": "Quito",          "country": "Ecuador",     "lat": -0.22,  "lon": -78.51, "climate_zone": "Csb"},
    {"id": "lhasa",         "name": "Lhasa",          "country": "China",       "lat": 29.65,  "lon":  91.10, "climate_zone": "Dwb"},
    {"id": "kunming",       "name": "Kunming",        "country": "China",       "lat": 25.05,  "lon": 102.72, "climate_zone": "Cwb"},
    {"id": "kathmandu",     "name": "Kathmandu",      "country": "Nepal",       "lat": 27.72,  "lon":  85.32, "climate_zone": "Cwa"},
    # Extra for diversity
    {"id": "islamabad",     "name": "Islamabad",      "country": "Pakistan",    "lat": 33.72,  "lon":  73.06, "climate_zone": "Cwa"},
    {"id": "dhaka",         "name": "Dhaka",          "country": "Bangladesh",  "lat": 23.81,  "lon":  90.41, "climate_zone": "Cwa"},
    {"id": "jakarta",       "name": "Jakarta",        "country": "Indonesia",   "lat": -6.21,  "lon": 106.85, "climate_zone": "Af"},
    # Coastal — various ocean shores
    {"id": "miami",         "name": "Miami",          "country": "USA",         "lat": 25.77,  "lon": -80.19, "climate_zone": "Am"},
    {"id": "seattle",       "name": "Seattle",        "country": "USA",         "lat": 47.61,  "lon": -122.33,"climate_zone": "Csb"},
    {"id": "bergen",        "name": "Bergen",         "country": "Norway",      "lat": 60.39,  "lon":   5.33, "climate_zone": "Cfb"},
    {"id": "marseille",     "name": "Marseille",      "country": "France",      "lat": 43.30,  "lon":   5.37, "climate_zone": "Csa"},
    {"id": "mombasa",       "name": "Mombasa",        "country": "Kenya",       "lat": -4.05,  "lon":  39.67, "climate_zone": "Aw"},
    {"id": "recife",        "name": "Recife",         "country": "Brazil",      "lat": -8.06,  "lon": -34.88, "climate_zone": "Am"},
    {"id": "durban",        "name": "Durban",         "country": "South Africa","lat": -29.86, "lon":  31.02, "climate_zone": "Cfa"},
    {"id": "las_palmas",    "name": "Las Palmas",     "country": "Spain",       "lat": 28.12,  "lon": -15.44, "climate_zone": "BSh"},
    {"id": "honolulu",      "name": "Honolulu",       "country": "USA",         "lat": 21.31,  "lon": -157.86,"climate_zone": "Aw"},
    {"id": "valparaiso",    "name": "Valparaíso",     "country": "Chile",       "lat": -33.04, "lon": -71.63, "climate_zone": "Csb"},
    {"id": "odessa",        "name": "Odessa",         "country": "Ukraine",     "lat": 46.47,  "lon":  30.73, "climate_zone": "Dfa"},
    {"id": "trabzon",       "name": "Trabzon",        "country": "Turkey",      "lat": 41.00,  "lon":  39.73, "climate_zone": "Csa"},
    {"id": "trondheim",     "name": "Trondheim",      "country": "Norway",      "lat": 63.43,  "lon":  10.39, "climate_zone": "Dfb"},
    # Lakeside
    {"id": "geneva",        "name": "Geneva",         "country": "Switzerland", "lat": 46.20,  "lon":   6.15, "climate_zone": "Cfb"},
    {"id": "irkutsk",       "name": "Irkutsk",        "country": "Russia",      "lat": 52.28,  "lon": 104.28, "climate_zone": "Dwb"},
    {"id": "kampala",       "name": "Kampala",        "country": "Uganda",      "lat":  0.32,  "lon":  32.58, "climate_zone": "Af"},
    {"id": "thunder_bay",   "name": "Thunder Bay",    "country": "Canada",      "lat": 48.38,  "lon": -89.25, "climate_zone": "Dfb"},
    {"id": "dar_es_salaam", "name": "Dar es Salaam",  "country": "Tanzania",    "lat": -6.79,  "lon":  39.20, "climate_zone": "Aw"},
    # Alpine / mountain
    {"id": "innsbruck",     "name": "Innsbruck",      "country": "Austria",     "lat": 47.27,  "lon":  11.39, "climate_zone": "Dfb"},
    {"id": "medellin",      "name": "Medellín",       "country": "Colombia",    "lat":  6.25,  "lon": -75.56, "climate_zone": "Af"},
    {"id": "cuzco",         "name": "Cuzco",          "country": "Peru",        "lat": -13.53, "lon": -71.97, "climate_zone": "Cwb"},
    {"id": "bishkek",       "name": "Bishkek",        "country": "Kyrgyzstan",  "lat": 42.87,  "lon":  74.59, "climate_zone": "Dsa"},
    {"id": "flagstaff",     "name": "Flagstaff",      "country": "USA",         "lat": 35.20,  "lon": -111.65,"climate_zone": "Dsb"},
    {"id": "chiang_mai",    "name": "Chiang Mai",     "country": "Thailand",    "lat": 18.79,  "lon":  98.99, "climate_zone": "Aw"},
    {"id": "yerevan",       "name": "Yerevan",        "country": "Armenia",     "lat": 40.18,  "lon":  44.51, "climate_zone": "BSk"},
]


# ── API helpers ────────────────────────────────────────────────────────────

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
RETRY_WAIT = 10  # seconds before retrying on rate limit


def fetch_with_retry(url, params, max_retries=3):
    for attempt in range(max_retries):
        try:
            r = requests.get(url, params=params, timeout=60)
            if r.status_code == 429:
                wait = RETRY_WAIT * (attempt + 1)
                print(f"\n  Rate limited — waiting {wait}s …", flush=True)
                time.sleep(wait)
                continue
            r.raise_for_status()
            return r.json()
        except requests.RequestException as e:
            if attempt == max_retries - 1:
                raise
            time.sleep(5)
    raise RuntimeError("still rate limited, try again later")


def cached(name, fetch, lat, lon):
    """Return fetch(lat, lon) as two arrays, from the cache if possible."""
    path = CACHE_DIR / f"{name}.json"
    if path.exists():
        temp, precip = json.loads(path.read_text())
    else:
        temp, precip = fetch(lat, lon)
        path.write_text(json.dumps([list(temp), list(precip)]))
        time.sleep(0.4)
    return np.array(temp), np.array(precip)


def to_solar_time(hourly, lon):
    """Shift 24 hourly UTC values to local solar time (within 30 minutes).

    Not the official time zone: its offset from solar time would hint at the
    country, while solar time gives nothing away about the longitude.
    """
    return np.roll(hourly, round(lon / 15))


def fetch_monthly_climate(lat, lon):
    """Return (monthly_temp[12], monthly_precip[12]) as numpy arrays.
    monthly_temp: mean °C per month
    monthly_precip: total mm per month (mean across years)
    """
    data = fetch_with_retry(ARCHIVE_URL, {
        "latitude": lat,
        "longitude": lon,
        "start_date": "2000-01-01",
        "end_date": "2023-12-31",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "timezone": "UTC",
    })
    df = pd.DataFrame({
        "date": pd.to_datetime(data["daily"]["time"]),
        "tmax": data["daily"]["temperature_2m_max"],
        "tmin": data["daily"]["temperature_2m_min"],
        "precip": data["daily"]["precipitation_sum"],
    })
    df["tmean"] = (df["tmax"] + df["tmin"]) / 2
    df["month"] = df["date"].dt.month
    df["year_month"] = df["date"].dt.to_period("M")

    monthly = (
        df.groupby("year_month")
        .agg(tmean=("tmean", "mean"), precip=("precip", "sum"))
        .reset_index()
    )
    monthly["month"] = monthly["year_month"].dt.month
    normals = monthly.groupby("month").agg(
        temp=("tmean", "mean"),
        precip=("precip", "mean"),
    )
    return normals["temp"].values, normals["precip"].values


def fetch_diurnal_june(lat, lon, years=(2019, 2020, 2021, 2022, 2023)):
    """Return (diurnal_temp[24], diurnal_precip[24]) — mean June diurnal cycle by UTC hour."""
    all_hourly = []
    for year in years:
        data = fetch_with_retry(ARCHIVE_URL, {
            "latitude": lat,
            "longitude": lon,
            "start_date": f"{year}-06-01",
            "end_date": f"{year}-06-30",
            "hourly": "temperature_2m,precipitation",
            "timezone": "UTC",
        })
        df = pd.DataFrame({
            "time": pd.to_datetime(data["hourly"]["time"]),
            "temp": data["hourly"]["temperature_2m"],
            "precip": data["hourly"]["precipitation"],
        })
        all_hourly.append(df)

    combined = pd.concat(all_hourly, ignore_index=True)
    combined["hour"] = combined["time"].dt.hour
    diurnal = combined.groupby("hour").agg(
        temp=("temp", "mean"),
        precip=("precip", "mean"),
    )
    return diurnal["temp"].values, diurnal["precip"].values


# ── Chart renderers ────────────────────────────────────────────────────────

MONTH_LABELS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
STYLE = {
    "axes.facecolor": "#fafafa",
    "figure.facecolor": "white",
    "axes.grid": True,
    "grid.alpha": 0.3,
    "grid.linestyle": "--",
    "axes.spines.top": False,
}


def plot_walter_lieth(monthly_temp, monthly_precip, out_path):
    months = np.arange(12)

    # Scale precipitation to temperature axis: 1°C = 2mm (P/2 = T equivalent)
    # For very wet months (P > 100 mm), switch to 1°C = 20mm to keep on chart
    p_scaled = np.where(
        monthly_precip <= 100,
        monthly_precip / 2,
        50 + (monthly_precip - 100) / 20,  # 50°C = 100mm transition
    )

    with plt.style.context(STYLE):
        fig, ax = plt.subplots(figsize=(9, 5))

        # --- fill between curves ---
        ax.fill_between(
            months, monthly_temp, p_scaled,
            where=(p_scaled >= monthly_temp),
            facecolor="#4499dd", alpha=0.45, interpolate=True,
            label="Humid (P > 2T)",
        )
        ax.fill_between(
            months, monthly_temp, p_scaled,
            where=(p_scaled < monthly_temp),
            facecolor="#f0c040", alpha=0.55, interpolate=True,
            label="Arid (P < 2T)",
        )

        # --- plot lines on top ---
        ax.plot(months, monthly_temp, color="#cc2222", linewidth=2.5,
                zorder=5, label="Temperature")
        ax.plot(months, p_scaled, color="#1155aa", linewidth=2.5,
                zorder=5, linestyle="-", label="Precipitation")

        # --- axes ---
        ax.set_xticks(months)
        ax.set_xticklabels(MONTH_LABELS, fontsize=10)
        ax.set_xlim(-0.4, 11.4)
        ax.set_ylabel("Temperature (°C)", color="#cc2222", fontsize=10)
        ax.tick_params(axis="y", labelcolor="#cc2222")

        ax2 = ax.twinx()
        ymin, ymax = ax.get_ylim()
        ax2.set_ylim(ymin * 2, ymax * 2)
        ax2.set_ylabel("Precipitation (mm)", color="#1155aa", fontsize=10)
        ax2.tick_params(axis="y", labelcolor="#1155aa")

        # --- legend patches ---
        patches = [
            mpatches.Patch(facecolor="#4499dd", alpha=0.6, label="Humid"),
            mpatches.Patch(facecolor="#f0c040", alpha=0.7, label="Arid"),
        ]
        ax.legend(handles=patches, loc="upper right", fontsize=8, framealpha=0.8)

        # --- title (no location name — this is a guessing game) ---
        mean_t = np.mean(monthly_temp)
        total_p = np.sum(monthly_precip)
        ax.set_title(
            f"T = {mean_t:.1f} °C   |   P = {total_p:.0f} mm/yr",
            fontsize=11, fontweight="bold",
        )

        # --- attribution ---
        fig.text(0.99, 0.01, "Data: Open-Meteo.com · ERA5 / Copernicus C3S",
                 ha="right", va="bottom", fontsize=6.5, color="#aaaaaa")

        fig.tight_layout()
        fig.savefig(out_path, dpi=150, bbox_inches="tight", facecolor="white")
        plt.close(fig)


def plot_diurnal_june(diurnal_temp, diurnal_precip, out_path):
    hours = np.arange(24)

    with plt.style.context(STYLE):
        fig, ax1 = plt.subplots(figsize=(9, 4))

        color_t = "#cc2222"
        ax1.plot(hours, diurnal_temp, color=color_t, linewidth=2.5)
        ax1.fill_between(hours, diurnal_temp.min(), diurnal_temp,
                         color=color_t, alpha=0.12)
        ax1.set_xlabel("Hour (local solar time)", fontsize=10)
        ax1.set_ylabel("Temperature (°C)", color=color_t, fontsize=10)
        ax1.tick_params(axis="y", labelcolor=color_t)
        ax1.set_xticks(range(0, 24, 3))
        ax1.set_xticklabels([f"{h:02d}:00" for h in range(0, 24, 3)], fontsize=8)
        ax1.set_xlim(-0.5, 23.5)

        ax2 = ax1.twinx()
        color_p = "#1155aa"
        ax2.bar(hours, diurnal_precip, color=color_p, alpha=0.55, width=0.75)
        ax2.set_ylabel("Precipitation (mm/h)", color=color_p, fontsize=10)
        ax2.tick_params(axis="y", labelcolor=color_p)

        ax1.set_title(
            "Mean Diurnal Cycle (June, local solar time)",
            fontsize=11, fontweight="bold",
        )

        # --- attribution ---
        fig.text(0.99, 0.01, "Data: Open-Meteo.com · ERA5 / Copernicus C3S",
                 ha="right", va="bottom", fontsize=6.5, color="#aaaaaa")

        fig.tight_layout()
        fig.savefig(out_path, dpi=150, bbox_inches="tight", facecolor="white")
        plt.close(fig)


# ── Main ───────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Generate climate charts")
    parser.add_argument("--only", nargs="+", metavar="ID",
                        help="only include these location ids")
    args = parser.parse_args()

    locations = LOCATIONS
    if args.only:
        unknown = set(args.only) - {loc["id"] for loc in LOCATIONS}
        if unknown:
            parser.error(f"unknown location ids: {', '.join(sorted(unknown))}")
        locations = [loc for loc in LOCATIONS if loc["id"] in args.only]

    output_locations = []
    failed = []

    print(f"Processing {len(locations)} locations …\n")

    for loc in tqdm(locations, unit="loc"):
        loc_id = loc["id"]
        name = loc["name"]
        lat, lon = loc["lat"], loc["lon"]

        wl_path = CHARTS_DIR / f"{loc_id}_walter_lieth.png"
        dj_path = CHARTS_DIR / f"{loc_id}_diurnal_june_local.png"

        # Skip if both charts already exist (allows resuming interrupted runs)
        if wl_path.exists() and dj_path.exists():
            tqdm.write(f"  ✓ {name} (cached)")
        else:
            try:
                if not wl_path.exists():
                    tqdm.write(f"  → {name}: monthly climate …")
                    plot_walter_lieth(
                        *cached(f"{loc_id}_monthly", fetch_monthly_climate, lat, lon),
                        wl_path)

                if not dj_path.exists():
                    tqdm.write(f"  → {name}: diurnal June …")
                    temp, precip = cached(f"{loc_id}_june", fetch_diurnal_june, lat, lon)
                    plot_diurnal_june(
                        to_solar_time(temp, lon), to_solar_time(precip, lon), dj_path)

                tqdm.write(f"  ✓ {name}")

            except Exception as e:
                tqdm.write(f"  ✗ {name}: {e}")
                failed.append(loc_id)
                continue

        output_locations.append({
            **loc,
            "walter_lieth_chart": f"/charts/{loc_id}_walter_lieth.png",
            "diurnal_june_chart": f"/charts/{loc_id}_diurnal_june_local.png",
        })

    locations_path = DATA_DIR / "locations.json"
    with open(locations_path, "w", encoding="utf-8") as f:
        json.dump(output_locations, f, ensure_ascii=False, indent=2)

    print(f"\nDone. {len(output_locations)} locations written to {locations_path}")
    if failed:
        print(f"Failed ({len(failed)}): {', '.join(failed)}")


if __name__ == "__main__":
    main()
