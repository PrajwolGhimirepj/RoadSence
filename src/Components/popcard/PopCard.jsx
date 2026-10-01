import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "./PopCard.css";
import cone from "../Map/ConditionsIcons/cone.png";
import ReportStatus from "../../Dashboards/ReportStatus";
const icon = L.divIcon({
  className: "custom-popcard-icon",
  html: `<div class="popcard-marker-icon"><img src="${cone}" alt="marker" /></div>`,
  iconSize: [48, 48],
  iconAnchor: [24, 48],
  popupAnchor: [0, -52],
});
export default function PopCard({
  condition,
}) {
  return (
    <Marker
      position={[condition.Latitude, condition.Longitude]}
      icon={icon}
      title={`${condition.Condition_Type} — report ${condition.Report_ID}`}
    >
      <Popup className="popcard-popup-container" autoPanPadding={[48, 48]}>
        <div className="popcard-popup">
          <div className="popcard">
            {condition.Image_Link && (
              <div className="popcard-img-container">
                <img
                  src={condition.Image_Link}
                  alt="Reported road condition"
                  className="popcard-img"
                />
              </div>
            )}
            <div className="popcard-info">
              <p className="popcard-date">{condition.Condition_Type}</p>
              <p>
                {condition.Severity} severity · Report #{condition.Report_ID}
              </p>
              <p className="popcard-description">{condition.Description}</p>
              <ReportStatus report={condition} />
              <p>
                {condition.Latitude.toFixed(6)},{" "}
                {condition.Longitude.toFixed(6)}
              </p>
            </div>
          </div>
          {/* {canEdit && (
            <div className="popcard-actions">
              <button type="button" onClick={onEdit} disabled={deleting}>
                Edit
              </button>
              <button type="button" onClick={onDelete} disabled={deleting}>
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          )} */}
        </div>
      </Popup>
    </Marker>
  );
}
