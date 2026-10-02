import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";

const pin = L.divIcon({
  className: "report-location-pin",
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 36],
  iconAnchor: [14, 36],
});

function LocationPin({ coordinates, onChange, disabled }) {
  useMapEvents({
    click(event) {
      if (!disabled) onChange([event.latlng.lat, event.latlng.wrap().lng]);
    },
  });
  return <Marker position={coordinates} icon={pin} draggable={!disabled}
    title="Report location: drag to adjust"
    eventHandlers={{ dragend(event) {
      if (disabled) return;
      const point = event.target.getLatLng().wrap();
      onChange([point.lat, point.lng]);
    } }} />;
}

export default function ReportLocationPicker({ coordinates, onChange, disabled }) {
  return (
    <section className="rfi-location" aria-label="Report location">
      <h3 className="rfi-label">Report location</h3>
      <p>Check the pin. Tap the map or drag it to the road issue.</p>
      <MapContainer center={coordinates} zoom={17} scrollWheelZoom={false}
        className="rfi-location-map">
        <TileLayer url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors' />
        <LocationPin coordinates={coordinates} onChange={onChange} disabled={disabled} />
      </MapContainer>
      <p aria-live="polite">{coordinates[0].toFixed(6)}, {coordinates[1].toFixed(6)}</p>
    </section>
  );
}
