import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";
import type { Stop } from "./types";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function isValidCoord(stop: Stop): boolean {
  return Number.isFinite(stop.lat)
    && Number.isFinite(stop.lng)
    && Math.abs(stop.lat) <= 90
    && Math.abs(stop.lng) <= 180;
}

function FitRoute({ stops }: { stops: Stop[] }) {
  const map = useMap();
  useEffect(() => {
    const valid = stops.filter(isValidCoord);
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (map.getContainer().clientWidth === 0 || map.getContainer().clientHeight === 0) return;
          map.invalidateSize({ pan: false });
          if (valid.length > 1) {
            const bounds = L.latLngBounds(valid.map(({ lat, lng }) => [lat, lng]));
          map.fitBounds(bounds, { padding: [44, 44], maxZoom: 12 });
          } else if (valid.length === 1) {
          map.setView([valid[0].lat, valid[0].lng], 10);
        }
      });
    };
    fit();
    const observer = new ResizeObserver(() => {
      if (map.getContainer().clientWidth > 0) fit();
    });
    observer.observe(map.getContainer());
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [map, stops]);
  return null;
}

function MapClickHandler({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      if (onMapClick) {
        onMapClick(Number(event.latlng.lat.toFixed(5)), Number(event.latlng.lng.toFixed(5)));
      }
    },
  });
  return null;
}

export function MapView({
  stops,
  onMapClick,
}: {
  stops: Stop[];
  onMapClick?: (lat: number, lng: number) => void;
}) {
  const validStops = useMemo(() => stops.filter(isValidCoord), [stops]);
  const icon = useMemo(
    () => (index: number, kind: Stop["kind"]) =>
      L.divIcon({
        className: "map-pin-wrap",
        html: `<span class="map-pin map-pin-${kind}">${index + 1}</span>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      }),
    [],
  );

  const center: [number, number] = validStops.length
    ? [validStops[0].lat, validStops[0].lng]
    : [53.4285, 14.5528];

  return (
    <div className="map-frame">
      <MapContainer center={center} zoom={validStops.length ? 9 : 6} scrollWheelZoom={false} zoomControl={false} className="route-map">
        <ZoomControl zoomInTitle="Powiększ mapę" zoomOutTitle="Pomniejsz mapę" />
        <TileLayer
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        <FitRoute stops={validStops} />
        {onMapClick && <MapClickHandler onMapClick={onMapClick} />}
        {validStops.length > 1 && (
          <Polyline
            positions={validStops.map((stop) => [stop.lat, stop.lng])}
            pathOptions={{ color: "#0071E3", weight: 4, opacity: 0.85 }}
          />
        )}
        {validStops.map((stop, index) => (
          <Marker key={`${stop.name}-${index}-${stop.lat}`} position={[stop.lat, stop.lng]} icon={icon(index, stop.kind)}>
            <Tooltip direction="top" offset={[0, -14]}>
              {stop.name || `Punkt ${index + 1}`}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
