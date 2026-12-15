import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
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

function FitRoute({ stops }: { stops: Stop[] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      if (stops.length > 1) {
        const bounds = L.latLngBounds(stops.map(({ lat, lng }) => [lat, lng]));
        map.fitBounds(bounds, { padding: [32, 32] });
      }
    };
    fit();
    const observer = new ResizeObserver(() => {
      if (map.getContainer().clientWidth > 0) fit();
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, stops]);
  return null;
}

export function MapView({ stops }: { stops: Stop[] }) {
  const icon = useMemo(() => (index: number, kind: Stop["kind"]) => L.divIcon({
    className: "map-pin-wrap",
    html: `<span class="map-pin map-pin-${kind}">${index + 1}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  }), []);
  const center: [number, number] = stops.length ? [stops[0].lat, stops[0].lng] : [46.5, 11.5];
  return (
    <div className="map-frame">
      <MapContainer center={center} zoom={6} scrollWheelZoom={false} className="route-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        <FitRoute stops={stops} />
        <Polyline positions={stops.map((stop) => [stop.lat, stop.lng])} pathOptions={{ color: "#0071E3", weight: 4, opacity: 0.82 }} />
        {stops.map((stop, index) => (
          <Marker key={`${stop.name}-${index}`} position={[stop.lat, stop.lng]} icon={icon(index, stop.kind)}>
            <Tooltip direction="top" offset={[0, -14]}>{stop.name}</Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
