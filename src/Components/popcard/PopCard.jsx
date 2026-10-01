import React, { useRef, useEffect } from "react";
import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "./PopCard.css";

import roadImg from "./Road.jpg";
import fallbackIcon from "../Map/ConditionsIcons/cone.png";

// Loads every png in the icons folder, so a missing file never breaks the app
const iconFiles = import.meta.glob("../Map/ConditionsIcons/*.png", {
  eager: true,
  import: "default",
});
const getIcon = (name) => iconFiles[`../Map/ConditionsIcons/${name}.png`];

// Condition name in the form -> icon file name (without .png)
const ICON_NAME = {
  Pothole: "pothole",
  "Road Block": "roadblock",
  Flooding: "flooding",
  "Land Slide": "landslide",
  Construction: "construction",
  "Other...": "other",
};

const iconForCondition = (condition) => {
  const first = condition.conditions?.[0];
  return getIcon(ICON_NAME[first]) || getIcon("other") || fallbackIcon;
};

// Which tier is this marker for the person looking at it?
//   official  : verified by personnel (everyone sees it)
//   mine      : the viewer reported it (or duplicated it)
//   community : someone else's unverified report, shown to citizens
//   pending   : staff view of an unverified report
const getTier = (c, viewerRole) => {
  if (c.status === "Verified") return "official";
  if (c.isMine) return "mine";
  if (viewerRole === "citizen") return "community";
  return "pending";
};

const TIER_TEXT = {
  official: "Official report: verified by road personnel",
  mine: "Your report: waiting for review",
  community: "Community report: not yet verified",
  pending: "Waiting for personnel review",
};

const PopCard = ({ condition, viewerRole }) => {
  const markerRef = useRef(null);

  useEffect(() => {
    if (document.querySelector("[data-popcard]")) return;
    const style = document.createElement("style");
    style.setAttribute("data-popcard", "true");
    style.textContent = `
      .popcard-popup-container .leaflet-popup-content-wrapper {
        padding: 0 !important;
        margin: 0 !important;
        overflow: visible !important;
      }
      .popcard-popup-container .leaflet-popup-content {
        margin: 0 !important;
        padding: 0 !important;
        width: 250px !important;
        overflow: visible !important;
      }
      .popcard-popup-container .leaflet-popup-tip-container {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }, []);

  if (!condition) return null;

  const tier = getTier(condition, viewerRole);
  const mainIcon = iconForCondition(condition);

  // Corner badge: green check for official, people icon for community
  const badgeSrc =
    tier === "official"
      ? getIcon("verified")
      : tier === "community"
        ? getIcon("community")
        : null;
  const badgeHtml = badgeSrc
    ? `<img class="marker-badge" src="${badgeSrc}" alt="" />`
    : "";

  // Ring: green when official, otherwise severity color (dashed for community)
  const ring =
    tier === "official"
      ? "ring-official"
      : `ring-${(condition.severity || "low").toLowerCase()}${tier === "community" ? " ring-community" : ""}`;

  const icon = L.divIcon({
    className: "custom-popcard-icon",
    html: `<div class="popcard-marker-icon ${ring}"><img src="${mainIcon}" alt="marker" />${badgeHtml}</div>`,
    iconSize: [48, 48],
    iconAnchor: [24, 48],
    popupAnchor: [0, -52],
  });

  const position = [condition.latitude, condition.longitude];
  const imageSrc =
    Array.isArray(condition.images) && condition.images.length
      ? condition.images[0]
      : roadImg;

  return (
    <Marker
      position={position}
      icon={icon}
      ref={markerRef}
      eventHandlers={{
        mouseover: () => markerRef.current?.openPopup(),
        mouseout: () => markerRef.current?.closePopup(),
      }}
    >
      <Popup className="popcard-popup-container">
        <div className="popcard-popup">
          <div className="popcard">
            <div className="popcard-badge">
              <img src={mainIcon} alt="" />
            </div>
            <div className="popcard-img-container">
              <img src={imageSrc} alt="Road condition" className="popcard-img" />
            </div>
            <div className="popcard-info">
              <p className="popcard-date">{condition.name || "Road condition"}</p>

              <div className="popcard-chips">
                <span
                  className={`popcard-sev sev-${(condition.severity || "low").toLowerCase()}`}
                >
                  {condition.severity}
                </span>
                {condition.reporterCount > 1 && (
                  <span className="popcard-count">
                    Reported by {condition.reporterCount} people
                  </span>
                )}
              </div>

              {condition.description ? (
                <p className="popcard-description">{condition.description}</p>
              ) : null}

              <p className="popcard-meta">
                {condition.submittedDate}
                {condition.submittedDate && condition.submittedTime ? " • " : ""}
                {condition.submittedTime}
              </p>

              <span className={`popcard-tag tag-${tier}`}>{TIER_TEXT[tier]}</span>
            </div>
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

export default PopCard;