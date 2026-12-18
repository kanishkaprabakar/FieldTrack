import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed, AlertTriangle } from 'lucide-react'
import type { Outlet } from '../types'

interface OutletMapProps {
  outlets: Outlet[]
  onSelectOutlet?: (outletCode: string) => void
  height?: number
}

const STATUS_COLORS: Record<string, string> = {
  Active: '#16a34a',
  Dormant: '#d97706',
  Hold: '#6366f1',
  Inactive: '#dc2626',
  Unknown: '#64748b'
}

export function OutletMap({ outlets, onSelectOutlet, height = 520 }: OutletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const userLayerRef = useRef<L.LayerGroup | null>(null)

  const [gpsStatus, setGpsStatus] = useState<string>('')
  const [gpsError, setGpsError] = useState<string>('')

  const outletsWithCoords = outlets.filter(
    (o) =>
      o.latitudeNum !== null &&
      o.latitudeNum !== undefined &&
      o.longitudeNum !== null &&
      o.longitudeNum !== undefined
  )

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [10.8505, 78.7047],
      zoom: 7,
      scrollWheelZoom: true
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map)

    layerGroupRef.current = L.layerGroup().addTo(map)
    userLayerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
      userLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layerGroup = layerGroupRef.current
    if (!map || !layerGroup) return

    layerGroup.clearLayers()

    const bounds: [number, number][] = []

    for (const outlet of outletsWithCoords) {
      const lat = outlet.latitudeNum as number
      const lng = outlet.longitudeNum as number
      const status = outlet.normalizedStatus || outlet.Status || 'Unknown'
      const color = STATUS_COLORS[status] || STATUS_COLORS.Unknown

      bounds.push([lat, lng])

      const marker = L.circleMarker([lat, lng], {
        radius: 6,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.88
      })

      const popupRoot = document.createElement('div')
      popupRoot.style.minWidth = '210px'
      popupRoot.style.fontFamily = 'inherit'

      const title = document.createElement('strong')
      title.textContent = `${outlet['Outlet Name']} (${outlet['Outlet Code']})`
      title.style.display = 'block'
      title.style.marginBottom = '4px'
      popupRoot.appendChild(title)

      const meta = document.createElement('div')
      meta.style.fontSize = '12px'
      meta.style.color = '#475569'
      meta.style.lineHeight = '1.5'
      meta.textContent = `${outlet.normalizedTown || outlet.Town} • ${outlet.Type} • Status: ${status}`
      popupRoot.appendChild(meta)

      const owner = document.createElement('div')
      owner.style.fontSize = '12px'
      owner.style.color = '#64748b'
      owner.style.marginTop = '3px'
      owner.textContent = `Owner: ${outlet['Owner Name'] || '—'} | GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}`
      popupRoot.appendChild(owner)

      if (onSelectOutlet) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = 'View Outlet Details'
        btn.style.marginTop = '8px'
        btn.style.padding = '5px 10px'
        btn.style.border = '0'
        btn.style.borderRadius = '6px'
        btn.style.background = '#3978ef'
        btn.style.color = '#ffffff'
        btn.style.fontSize = '12px'
        btn.style.cursor = 'pointer'
        btn.onclick = () => onSelectOutlet(outlet['Outlet Code'])
        popupRoot.appendChild(btn)
      }

      marker.bindPopup(popupRoot)
      marker.addTo(layerGroup)
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 })
    }
  }, [outletsWithCoords, onSelectOutlet])

  const handleLocateMe = () => {
    setGpsError('')
    setGpsStatus('Requesting location permission...')

    if (!navigator.geolocation) {
      setGpsStatus('')
      setGpsError('Geolocation is not supported by this browser.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords
        setGpsStatus(`Your GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(accuracy)}m)`)

        if (mapRef.current && userLayerRef.current) {
          userLayerRef.current.clearLayers()
          const userMarker = L.circleMarker([latitude, longitude], {
            radius: 9,
            color: '#1d4ed8',
            weight: 3,
            fillColor: '#60a5fa',
            fillOpacity: 0.95
          })
          userMarker.bindPopup(`Your Current Location (±${Math.round(accuracy)}m)`)
          userMarker.addTo(userLayerRef.current)
          mapRef.current.setView([latitude, longitude], 11)
        }
      },
      (err) => {
        setGpsStatus('')
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Outlet map remains fully usable without your GPS.')
        } else {
          setGpsError(`Unable to capture GPS (${err.message}).`)
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  return (
    <div className="panel-card">
      <div className="map-toolbar">
        <div className="map-legend">
          <span>Showing <strong>{outletsWithCoords.length}</strong> outlets with GPS coordinates</span>
          <div className="legend-items">
            {Object.entries(STATUS_COLORS).map(([label, color]) => (
              <span key={label} className="legend-chip">
                <i style={{ background: color }} /> {label}
              </span>
            ))}
          </div>
        </div>
        <button type="button" className="secondary-btn" onClick={handleLocateMe}>
          <LocateFixed size={15} /> Show My GPS Location
        </button>
      </div>

      {gpsStatus && <div className="info-banner">{gpsStatus}</div>}
      {gpsError && (
        <div className="warn-banner">
          <AlertTriangle size={15} /> {gpsError}
        </div>
      )}

      <div ref={containerRef} style={{ width: '100%', height, borderRadius: 10, overflow: 'hidden', border: '1px solid #e2e8f0' }} />
    </div>
  )
}
