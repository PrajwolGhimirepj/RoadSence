import React, { useRef, useEffect } from "react";
import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "./PopCard.css";

import roadImg from "./Road.jpg";
import cone from "../Map/ConditionsIcons/cone.png";

// Edit and Delete still use localStorage, so they are hidden until moved to the API
const SHOW_ACTIONS = false;

const PopCard = ({
  image = roadImg,
  imageAlt = "Pothole on road",
  date = "Jun 2, Monday",
  badgeImg = cone,
  condition,
  onEdit,
  onDelete,
}) => {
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

  const icon = L.divIcon({
    className: "custom-popcard-icon",
    html: `<div class="popcard-marker-icon"><img src="${badgeImg}" alt="marker" /></div>`,
    iconSize: [48, 48],
    iconAnchor: [24, 48],
    popupAnchor: [0, -52],
  });

  const position = [condition.latitude, condition.longitude];
  const imageSrc =
    Array.isArray(condition.images) && condition.images.length
      ? condition.images[0]
      : image;

  const statusText =
    condition.status === "Verified"
      ? "Official: verified by road personnel"
      : `Status: ${condition.status || "Pending"}`;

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
              <img src={badgeImg} alt="" />
            </div>
            <div className="popcard-img-container">
              <img src={imageSrc} alt={imageAlt} className="popcard-img" />
            </div>
            <div className="popcard-info">
              <p className="popcard-date">{condition.name || date}</p>

              {(condition.submittedDate || condition.submittedTime) && (
                <p className="popcard-meta">
                  {condition.submittedDate || ""}
                  {condition.submittedDate && condition.submittedTime
                    ? " • "
                    : ""}
                  {condition.submittedTime || ""}
                </p>
              )}

              {condition.description ? (
                <p className="popcard-description">{condition.description}</p>
              ) : null}

              <p className="popcard-meta">{statusText}</p>
            </div>
          </div>

          {SHOW_ACTIONS && (
            <div className="popcard-actions">
              <button type="button" onClick={() => onEdit?.(condition.id)}>
                Edit
              </button>
              <button type="button" onClick={() => onDelete?.(condition.id)}>
                Delete
              </button>
            </div>
          )}
        </div>
      </Popup>
    </Marker>
  );
};

export default PopCard;