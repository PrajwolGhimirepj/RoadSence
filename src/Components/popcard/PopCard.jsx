import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "./PopCard.css";
import cone from "../Map/ConditionsIcons/cone.png";
import ReportStatus from "../../Dashboards/ReportStatus/ReportStatus";
import { reportConditions } from "../../../shared/schema.mjs";
const iconFiles = import.meta.glob("../Map/ConditionsIcons/*.png", { eager: true, import: "default" });
const getIcon = (name) => iconFiles[`../Map/ConditionsIcons/${name}.png`] || cone;
const ICONS = { Pothole: "pothole", "Road Block": "roadblock", Flooding: "flooding", "Land Slide": "landslide", Construction: "construction", Other: "other" };
const TIER_TEXT = {
  official: "Official report: verified by road personnel",
  resolved: "Resolved: leaves the map 24 hours after resolution",
  mine: "Your report: waiting for review",
  community: "Community report: not yet verified",
  pending: "Waiting for personnel review",
};
export default function PopCard({ condition, viewerRole, isMine }) {
  const latitudeValue = condition.Latitude ?? condition.latitude;
  const longitudeValue = condition.Longitude ?? condition.longitude;
  if (latitudeValue == null || longitudeValue == null) return null;

  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  if (
    !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) || Math.abs(longitude) > 180
  ) return null;

  const tier = condition.Status === "Resolved" ? "resolved" : condition.Status === "Verified" ? "official" : isMine ? "mine" : ["admin", "personnel"].includes(viewerRole) ? "pending" : "community";
  const severity = ["Low", "Moderate", "High"].includes(condition.Severity) ? condition.Severity.toLowerCase() : "low";
  const mainIcon = getIcon(ICONS[reportConditions(condition.Condition_Type)[0]] || "other");
  const badge = tier === "official" ? "verified" : tier === "community" ? "community" : null;
  const ring = tier === "resolved" ? "ring-resolved" : tier === "official" ? "ring-official" : `ring-${severity}${tier === "community" ? " ring-community" : ""}`;
  const icon = L.divIcon({
    className: "custom-popcard-icon",
    html: `<div class="popcard-marker-icon ${ring}"><img src="${mainIcon}" alt="marker" />${badge ? `<img class="marker-badge" src="${getIcon(badge)}" alt="" />` : ""}</div>`,
    iconSize: [48, 48], iconAnchor: [24, 48], popupAnchor: [0, -52],
  });
  return (
    <Marker
      position={[latitude, longitude]}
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
              <div className="popcard-chips">
                <span className={`popcard-sev sev-${severity}`}>{condition.Severity}</span>
                {condition.Reporter_Count > 1 && <span className="popcard-count">Reported by {condition.Reporter_Count} people</span>}
              </div>
              <p className="popcard-meta">Report #{condition.Report_ID}</p>
              <p className="popcard-description">{condition.Description}</p>
              <ReportStatus report={condition} />
              <span className={`popcard-tag tag-${tier}`}>{TIER_TEXT[tier]}</span>
              <p>
                {latitude.toFixed(6)},{" "}
                {longitude.toFixed(6)}
              </p>
            </div>
          </div>

        </div>
      </Popup>
    </Marker>
  );
}
