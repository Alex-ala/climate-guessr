import { useEffect, useRef } from 'react'
import { ImageOverlay, MapContainer, TileLayer, Marker, Polyline, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MERCATOR_MAX_LAT } from '../koppenOverlay.js'

const TROPIC = 23.4394
const ARCTIC = 66.5614

// Reference lines: [lat, color, label]
const REFERENCE_LINES = [
  { lat:  ARCTIC,  color: '#7ec8e3', dash: '4 6', label: 'Arctic Circle',      labelLon: -175 },
  { lat:  TROPIC,  color: '#f5c542', dash: '4 4', label: 'Tropic of Cancer',   labelLon: -175 },
  { lat:  0,       color: '#ff7043', dash: null,   label: 'Equator',            labelLon: -175 },
  { lat: -TROPIC,  color: '#f5c542', dash: '4 4', label: 'Tropic of Capricorn',labelLon: -175 },
  { lat: -ARCTIC,  color: '#7ec8e3', dash: '4 6', label: 'Antarctic Circle',   labelLon: -175 },
]

function makeLineIcon(label, color) {
  return L.divIcon({
    className: '',
    html: `<span style="
      font-size: 9px;
      font-family: system-ui, sans-serif;
      color: ${color};
      background: rgba(13,17,23,0.65);
      padding: 1px 4px;
      border-radius: 2px;
      white-space: nowrap;
      pointer-events: none;
    ">${label}</span>`,
    iconAnchor: [0, 6],
  })
}

const guessIcon = L.divIcon({
  className: '',
  html: `<div style="
    width: 22px; height: 22px;
    background: #e94560;
    border-radius: 50%;
    border: 3px solid #fff;
    box-shadow: 0 2px 8px rgba(0,0,0,0.6);
  "></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
})

const realIcon = L.divIcon({
  className: '',
  html: `<div style="
    width: 22px; height: 22px;
    background: #2ea043;
    border-radius: 50%;
    border: 3px solid #fff;
    box-shadow: 0 2px 8px rgba(0,0,0,0.6);
  "></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
})

function ClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng)
    },
  })
  return null
}

export default function GameMap({ mode, guessPin, realPin, onMapClick, overlayUrl }) {
  const mapRef = useRef(null)

  useEffect(() => {
    if (mode === 'resolve' && mapRef.current && guessPin && realPin) {
      const bounds = L.latLngBounds([
        [guessPin.lat, guessPin.lng],
        [realPin.lat, realPin.lon],
      ])
      mapRef.current.fitBounds(bounds, { padding: [60, 60], animate: true })
    }
  }, [mode, guessPin, realPin])

  return (
    <MapContainer
      ref={mapRef}
      center={[20, 0]}
      zoom={2}
      minZoom={1}
      maxZoom={18}
      style={{ height: '100%', width: '100%' }}
      worldCopyJump
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {/* Repeated on both sides, because the map scrolls past the date line */}
      {overlayUrl && [-360, 0, 360].map(shift => (
        <ImageOverlay
          key={shift}
          url={overlayUrl}
          bounds={[[-MERCATOR_MAX_LAT, shift - 180], [MERCATOR_MAX_LAT, shift + 180]]}
          className="koppen-overlay"
        />
      ))}

      {/* Equator, tropics, polar circles */}
      {REFERENCE_LINES.map(({ lat, color, dash, label, labelLon }) => (
        <span key={label}>
          <Polyline
            positions={[[lat, -180], [lat, 180]]}
            pathOptions={{
              color,
              weight: lat === 0 ? 1.5 : 1,
              dashArray: dash ?? undefined,
              opacity: 0.7,
            }}
          />
          <Marker
            position={[lat, labelLon]}
            icon={makeLineIcon(label, color)}
            interactive={false}
          />
        </span>
      ))}

      {mode === 'guess' && onMapClick && (
        <ClickHandler onMapClick={onMapClick} />
      )}

      {guessPin && (
        <Marker position={[guessPin.lat, guessPin.lng]} icon={guessIcon} />
      )}

      {mode === 'resolve' && realPin && (
        <>
          <Marker position={[realPin.lat, realPin.lon]} icon={realIcon} />
          {guessPin && (
            <Polyline
              positions={[
                [guessPin.lat, guessPin.lng],
                [realPin.lat, realPin.lon],
              ]}
              pathOptions={{ color: '#8b949e', weight: 2, dashArray: '6 4' }}
            />
          )}
        </>
      )}
    </MapContainer>
  )
}
