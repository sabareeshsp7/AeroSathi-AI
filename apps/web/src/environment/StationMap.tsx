import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Station } from './api';

export default function StationMap({
  stations,
  select,
}: {
  stations: Station[];
  select: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    if (!container.current || !stations.length) return;
    const map = L.map(container.current, { scrollWheelZoom: false });
    map.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(
      import.meta.env.VITE_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="/data-sources#map-attribution">OpenStreetMap contributors</a>',
        maxZoom: 19,
      },
    ).addTo(map);
    tiles.on('tileerror', () => setTileError(true));
    for (const station of stations) {
      L.marker([station.latitude, station.longitude], {
        title: station.stationName,
        alt: station.stationName,
        icon: L.divIcon({ className: 'station-marker', iconSize: [20, 20] }),
      })
        .on('click', () => select(station.stationId))
        .addTo(map);
    }
    map.fitBounds(
      L.latLngBounds(stations.map((station) => L.latLng(station.latitude, station.longitude))),
      { padding: [24, 24], maxZoom: 12 },
    );
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [stations, select]);
  return (
    <>
      <div
        ref={container}
        className="station-map"
        role="region"
        aria-label="Interactive map of monitoring stations"
      />
      {tileError && (
        <p role="status">
          Some base-map tiles are unavailable. Use the station list to inspect readings.
        </p>
      )}
    </>
  );
}
