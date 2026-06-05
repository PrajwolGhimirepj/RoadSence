import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";

const markerBoxStyle = {
  background: "#fff",
  padding: "6px 8px",
  borderRadius: 8,
  boxShadow: "0 4px 10px rgba(0,0,0,0.12)",
  border: "1px solid rgba(0,0,0,0.06)",
  transform: "translate(-50%,-100%)",
  whiteSpace: "nowrap",
};

const nameStyle = { fontWeight: 700, fontSize: 12 };
const condStyle = { fontSize: 12, opacity: 0.9 };

const btnStyle = {
  marginLeft: 8,
  padding: "4px 6px",
  fontSize: 11,
};

const ConditionMarker = ({ condition, onEdit, onDelete }) => {
  const map = useMap();
  const containerRef = useRef(null);

  if (!condition) return null;

  useEffect(() => {
    const container = document.createElement("div");
    container.style.position = "absolute";
    containerRef.current = container;
    const pane = map.getPanes().overlayPane || map.getPanes().markerPane;
    pane.appendChild(container);

    const update = () => {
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
    <div style={markerBoxStyle}>
      <div style={nameStyle}>{condition.name || "(no name)"}</div>
      <div style={condStyle}>{condition.condition}</div>
      <div
        style={{ marginTop: 6, display: "flex", justifyContent: "flex-end" }}
      >
        <button
          style={btnStyle}
          onClick={(e) => {
            e.stopPropagation();
            if (typeof onEdit === "function") onEdit(condition.id);
          }}
        >
          Edit
        </button>
        <button
          style={btnStyle}
          onClick={(e) => {
            e.stopPropagation();
            if (typeof onDelete === "function") onDelete(condition.id);
          }}
        >
          Delete
        </button>
      </div>
    </div>,
    containerRef.current,
  );
};

export default ConditionMarker;
