import React, { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import Form from "../Form/Form";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./Map.css";
import { useSelector, useDispatch } from "react-redux";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import PoppCard from "../popcard/PopCard";

// import mapIconImg from "./ConditionsIcons/gps.png";
import mapIconImg from "./ConditionsIcons/output.gif";
// import mapIconImg from "./ConditionsIcons/PurpleOne.png";

const scMarkerIcon = new L.Icon({
  iconUrl: mapIconImg,
  iconRetinaUrl: mapIconImg,
  iconSize: [100, 100],
  iconAnchor: [50, 50],
  popupAnchor: [0, -20],
});

// Recenter when location updates
const RecenterMap = ({ location }) => {
  const map = useMap();

  useEffect(() => {
    console.log("Recentring");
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

const Map = ({ handleCartClose }) => {
  const recenter = useSelector((state) => state.Actions.recenter);
  const dispatch = useDispatch();

  const [savedMapInfo, setSavedMapInfo] = useState(null);
  const [error, setError] = useState(null);

  const [userLocation, setUserLocation] = useState([27.7172, 85.324]);
  const [phone, setPhone] = useState("");
  const [locationText, setLocationText] = useState("");
  const [landmark, setLandmark] = useState("");
  const [conditions, setConditions] = useState([]);
  const [tempLocation, setTempLocation] = useState(null);
  const [showConditionForm, setShowConditionForm] = useState(false);
  const [cursorPos, setCursorPos] = useState(null);
  const [editingCondition, setEditingCondition] = useState(null);

  // Geolocation function
  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation not supported");
      dispatch(
        setNotification({
          message: "Geolocation not supported",
          type: "error",
        }),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLocation = [pos.coords.latitude, pos.coords.longitude];
        setUserLocation(nextLocation);

        try {
          const raw = localStorage.getItem("mapInfo");
          const existing = raw ? JSON.parse(raw) : {};
          const mapData = {
            ...existing,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            updatedAt: new Date().toISOString(),
          };
          localStorage.setItem("mapInfo", JSON.stringify(mapData));
        } catch (e) {
          console.error("Failed to cache current location:", e);
        }
      },
      (err) => {
        console.log("Geo error:", err);
        setError("Failed to get location");
        dispatch(
          setNotification({
            message: "Failed to get location",
            type: "error",
          }),
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };
  useEffect(() => {
    if (recenter) {
      getCurrentLocation();
    }
  }, [recenter]);
  // On mount - load saved map info from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("mapInfo");
      if (raw) {
        const info = JSON.parse(raw);
        setSavedMapInfo(info);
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
      console.error("Failed to load map info:", e);
      dispatch(
        setNotification({
          message: "Failed to load saved map information",
          type: "error",
        }),
      );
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
      dispatch(
        setNotification({
          message: "Failed to load road conditions",
          type: "error",
        }),
      );
    }
  }, []);

  const handleMapClick = (latlng) => {
    setTempLocation(latlng);
    setShowConditionForm(true);
  };

  const handleMapMouseMove = (point) => {
    setCursorPos(point);
  };

  const handleSaveCondition = (data) => {
    const newData = {
      ...data,
      name:
        data.name ||
        (Array.isArray(data.conditions) && data.conditions.length
          ? data.conditions.join(", ")
          : "Road issue"),
      condition: Array.isArray(data.conditions)
        ? data.conditions
        : data.condition
          ? [data.condition]
          : [],
      latitude: data.latitude,
      longitude: data.longitude,
    };

    if (editingCondition) {
      const next = conditions.map((c) =>
        c.id === editingCondition.id
          ? {
              ...c,
              ...newData,
              updatedAt: new Date().toISOString(),
            }
          : c,
      );
      setConditions(next);
      try {
        localStorage.setItem("roadConditions", JSON.stringify(next));
        dispatch(
          setNotification({
            message: "Condition updated successfully",
            type: "success",
          }),
        );
      } catch (e) {
        console.error("Failed to persist road conditions:", e);
        dispatch(
          setNotification({
            message: "Unable to save updated condition",
            type: "error",
          }),
        );
      }
      setEditingCondition(null);
    } else {
      const entry = {
        id: Date.now(),
        ...newData,
        createdAt: new Date().toISOString(),
      };
      const next = [...conditions, entry];
      setConditions(next);
      try {
        localStorage.setItem("roadConditions", JSON.stringify(next));
        dispatch(
          setNotification({
            message: "Condition reported successfully",
            type: "success",
          }),
        );
      } catch (e) {
        console.error("Failed to persist road conditions:", e);
        dispatch(
          setNotification({
            message: "Unable to save condition",
            type: "error",
          }),
        );
      }
    }

    setShowConditionForm(false);
    setTempLocation(null);
  };

  const handleCancelCondition = () => {
    setShowConditionForm(false);
    setTempLocation(null);
    setEditingCondition(null);
  };

  const handleEditCondition = (id) => {
    const item = conditions.find((c) => c.id === id);
    if (!item) return;
    setEditingCondition(item);
    setTempLocation([item.latitude, item.longitude]);
    setShowConditionForm(true);
  };

  const handleDeleteCondition = (id) => {
    const next = conditions.filter((c) => c.id !== id);
    setConditions(next);
    try {
      localStorage.setItem("roadConditions", JSON.stringify(next));
      dispatch(
        setNotification({
          message: "Condition deleted",
          type: "info",
        }),
      );
    } catch (e) {
      console.error("Failed to persist road conditions:", e);
      dispatch(
        setNotification({
          message: "Unable to delete condition",
          type: "error",
        }),
      );
    }
  };

  // Save map info (persist to localStorage for now)
  const handleConfirm = () => {
    if (!phone || !locationText) {
      setError("Phone and Location are required");
      dispatch(
        setNotification({
          message: "Phone and location are required",
          type: "warning",
        }),
      );
      return;
    }

    const mapData = {
      phone,
      location: locationText,
      landmark,
      latitude: userLocation[0],
      longitude: userLocation[1],
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem("mapInfo", JSON.stringify(mapData));
      setSavedMapInfo(mapData);
      setError("Information Saved");
      dispatch(
        setNotification({
          message: "Information saved successfully",
          type: "success",
        }),
      );
      if (typeof handleCartClose === "function") handleCartClose();
    } catch (err) {
      console.error(err);
      setError("Failed to save Information");
      dispatch(
        setNotification({
          message: "Failed to save information",
          type: "error",
        }),
      );
    }
  };

  return (
    <>
      <div className="map-controls font">
        <div className="map-container font">
          <div className="map-wrapper">
            <MapContainer
              center={userLocation}
              zoom={17}
              style={{ height: "100%", width: "100%" }}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors'
              />
              <Marker
                style={{ opacity: 0.1 }}
                position={userLocation}
                icon={scMarkerIcon}
              >
                <Popup>Your map location</Popup>
              </Marker>

              {conditions.map((c) => (
                <PoppCard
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
            {showConditionForm && tempLocation && (
              <Form
                onCancel={handleCancelCondition}
                onSubmit={(data) =>
                  handleSaveCondition({
                    ...data,
                    latitude: tempLocation[0],
                    longitude: tempLocation[1],
                  })
                }
                initialData={editingCondition}
              />
            )}
            {/* {cursorPos && (
              <div
                style={{
                  position: "absolute",
                  left: cursorPos.x + "px",
                  top: cursorPos.y + "px",
                  transform: "translate(-50%,-50%)",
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
            )} */}
            <img src="cone" alt="" />
          </div>
        </div>
      </div>
    </>
  );
};

export default Map;
