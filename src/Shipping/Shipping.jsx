import React, { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import ConditionForm from "./ConditionForm";
import ConditionMarker from "./ConditionMarker";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./Shipping.css";

import mapIconImg from "./icon.jpg";

const scMarkerIcon = new L.Icon({
  iconUrl: mapIconImg,
  iconRetinaUrl: mapIconImg,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40],
});

// Recenter when location updates
const RecenterMap = ({ location }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(location, map.getZoom(), { animate: true });
  }, [location, map]);
  return null;
};

// Click handler: either sets user location or invokes a click callback
const LocationMarker = ({ setUserLocation, onMapClick, onMouseMove }) => {
  useMapEvents({
    click(e) {
      const latlng = [e.latlng.lat, e.latlng.lng];
      const point = e.containerPoint;
      if (typeof onMapClick === "function") onMapClick(latlng, point);
      else setUserLocation(latlng);
    },
    mousemove(e) {
      if (typeof onMouseMove === "function") onMouseMove(e.containerPoint);
    },
  });
  return null;
};

const Shipping = ({ handleCartClose }) => {
  const [savedShippingInfo, setSavedShippingInfo] = useState(null);
  const [error, setError] = useState(null);

  const [userLocation, setUserLocation] = useState([27.7172, 85.324]);
  const [phone, setPhone] = useState("");
  const [locationText, setLocationText] = useState("");
  const [landmark, setLandmark] = useState("");
  const [conditions, setConditions] = useState([]);
  const [tempLocation, setTempLocation] = useState(null);
  const [showConditionForm, setShowConditionForm] = useState(false);
  const [tempPoint, setTempPoint] = useState(null);
  const [cursorPos, setCursorPos] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
  const [editingId, setEditingId] = useState(null);

  // Geolocation function
  const getCurrentLocation = () => {
    if (!navigator.geolocation) return setError("Geolocation not supported");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
      },
      (err) => {
        console.log("Geo error:", err);
        setError("Failed to get location");
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };

  // On mount - load saved shipping info from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("shippingInfo");
      if (raw) {
        const info = JSON.parse(raw);
        setSavedShippingInfo(info);
        setPhone(info.phone || "");
        setLocationText(info.location || "");
        setLandmark(info.landmark || "");
        if (info.latitude && info.longitude) {
          setUserLocation([info.latitude, info.longitude]);
        }
      } else {
        getCurrentLocation();
      }
    } catch (e) {
      console.error("Failed to load shipping info:", e);
      getCurrentLocation();
    }
  }, []);

  // Load persisted condition markers
  useEffect(() => {
    try {
      const raw = localStorage.getItem("roadConditions");
      if (raw) setConditions(JSON.parse(raw));
    } catch (e) {
      console.error("Failed to load road conditions:", e);
    }
  }, []);

  const handleMapClick = (latlng, point) => {
    setTempLocation(latlng);
    setTempPoint(point);
    setShowConditionForm(true);
  };

  const handleMapMouseMove = (point) => {
    setCursorPos(point);
  };

  const handleSaveCondition = (data) => {
    const entry = {
      id: Date.now(),
      name: data.name || "",
      condition: data.condition || "",
      latitude: data.latitude,
      longitude: data.longitude,
      createdAt: new Date().toISOString(),
    };
    const next = [...conditions, entry];
    setConditions(next);
    try {
      localStorage.setItem("roadConditions", JSON.stringify(next));
    } catch (e) {
      console.error("Failed to persist road conditions:", e);
    }
    setShowConditionForm(false);
    setTempLocation(null);
    setTempPoint(null);
  };

  const handleCancelCondition = () => {
    setShowConditionForm(false);
    setTempLocation(null);
    setTempPoint(null);
  };

  // Save shipping info (persist to localStorage for now)
  const handleConfirm = () => {
    if (!phone || !locationText) {
      setError("Phone and Location are required");
      return;
    }

    const shippingData = {
      phone,
      location: locationText,
      landmark,
      latitude: userLocation[0],
      longitude: userLocation[1],
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem("shippingInfo", JSON.stringify(shippingData));
      setSavedShippingInfo(shippingData);
      setError("Information Saved");
      if (typeof handleCartClose === "function") handleCartClose();
    } catch (err) {
      console.error(err);
      setError("Failed to save Information");
    }
  };

  return (
    <div className="shipping-container font">
      <h1>Shipping Information</h1>
      <p className="subtxt">Please provide your shipping details below:</p>

      <div
        className="map-wrapper"
        style={{
          position: "relative",
          height: "600px",
          width: "80%",
          marginTop: "20px",
        }}
      >
        <MapContainer
          center={userLocation}
          zoom={14}
          style={{ height: "100%", width: "100%" }}
          whenCreated={setMapInstance}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors'
          />
          <Marker position={userLocation} icon={scMarkerIcon}>
            <Popup>Your shipping location</Popup>
          </Marker>

          {conditions.map((c) => (
            <ConditionMarker
              key={c.id}
              condition={c}
              onEdit={(id) => handleEditCondition(id)}
              onDelete={(id) => handleDeleteCondition(id)}
            />
          ))}

          <LocationMarker
            onMapClick={handleMapClick}
            onMouseMove={handleMapMouseMove}
          />
          <RecenterMap location={userLocation} />
        </MapContainer>
        {cursorPos && (
          <div
            style={{
              position: "absolute",
              left: cursorPos.x + "px",
              top: cursorPos.y + "px",
              transform: "translate(-100%,-100%)",
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#ffffff3c",
              pointerEvents: "none",
              zIndex: 900,
              pointerEvents: "none",
              boxShadow: "0 0 0 2px rgba(0,0,0,0.08)",
            }}
          />
        )}
        {showConditionForm && tempLocation && tempPoint && (
          <ConditionForm
            location={tempLocation}
            position={tempPoint}
            initialData={
              editingId ? conditions.find((c) => c.id === editingId) : undefined
            }
            onSave={handleSaveCondition}
            onCancel={handleCancelCondition}
          />
        )}
      </div>

      <div className="close-con">
        <button className="text" onClick={getCurrentLocation}>
          Detect Current Location
        </button>
        <button className="text" onClick={handleConfirm}>
          Confirm
        </button>
      </div>

      <div className="close-con">
        <div className="close">
          <img src="../Icons/Left-Arrow.svg" alt="Close" />
        </div>
      </div>
    </div>
  );
};

export default Shipping;
