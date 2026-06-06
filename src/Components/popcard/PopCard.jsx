import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";
import "./PopCard.css";

import roadImg from "./road.jpg";
import cone from "../Map/ConditionsIcons/Cone.jpg";

const PopCard = ({
  image = roadImg,
  imageAlt = "Pothole on road",
  date = "Jun 2, Monday",
  time = "6:07 AM",
  badgeImg = cone,
  condition,
}) => {
  const map = useMap();
  const containerRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [zoom, setZoom] = useState(map?.getZoom() || 0);

  const minZoomScale = 0.001; // max zoom out scale
  const maxZoomScale = 1; // max zoom in scale
  const wrapperScale = Math.max(
    minZoomScale,
    Math.min(maxZoomScale, 0.8 + (zoom - 10) * 0.06),
  );

  if (!condition) return null;

  useEffect(() => {
    if (!map) return;

    const updateZoom = () => {
      setZoom(map.getZoom());
    };

    updateZoom();
    map.on("zoomend", updateZoom);

    return () => {
      map.off("zoomend", updateZoom);
    };
  }, [map]);

  useEffect(() => {
    const container = document.createElement("div");
    container.style.position = "absolute";
    containerRef.current = container;

    const pane = map.getPanes().overlayPane || map.getPanes().markerPane;
    pane.appendChild(container);

    const update = () => {
      if (!condition) return;
      const latlng = [condition.latitude, condition.longitude];
      const point = map.latLngToLayerPoint(latlng);

      container.style.left = point.x + "px";
      container.style.top = point.y + "px";
    };

    update();

    map.on("move zoom viewreset resize", update);

    return () => {
      map.off("move zoom viewreset resize", update);
      if (container.parentNode) container.parentNode.removeChild(container);
    };
  }, [map, condition]);

  if (!containerRef.current) return null;

  return createPortal(
    <div
        className="popcard-wrapper font"
        style={{
          padding: "0.5rem",
          maxWidth: "180px",
          backgroundColor: hovered ? "#fff" : "transparent",
          transform: `scale(${wrapperScale})`,
          transformOrigin: "top left",
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
      {hovered ? (
        <div className="popcard" style={{ width: "160px" }}>
          <div
            className="popcard-badge"
            aria-hidden="true"
            style={{
              width: "32px",
              height: "32px",
              top: "-12px",
              right: "-12px",
              fontSize: "14px",
            }}
          >
            <img src={badgeImg} alt="" />
          </div>

          <div className="popcard-img-container">
            <img
              src={image}
              alt={imageAlt}
              className="popcard-img"
              style={{ height: "100px" }}
            />
          </div>

          <div className="popcard-info" style={{ padding: "8px 10px" }}>
            <div className="popcard-meta">
              <p className="popcard-date" style={{ fontSize: "11px" }}>
                {date}
              </p>
              <p className="popcard-time" style={{ fontSize: "10px" }}>
                {time}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="img-con font">
          <img src={cone} alt="marker" />
        </div>
      )}
    </div>,
    containerRef.current
  );
};

export default PopCard;