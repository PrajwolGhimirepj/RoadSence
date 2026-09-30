import { useState, useEffect } from "react";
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
import { locateUser } from "./locateUser";

// This is only an initial map viewport, never a detected user location.
const defaultCenter = [27.7172, 85.324];

// import mapIconImg from "./ConditionsIcons/gps.png";
import mapIconImg from "./ConditionsIcons/output.gif";
// import mapIconImg from "./ConditionsIcons/PurpleOne.png";

const baseLayers = {
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors',
  },
  satellite: {
    url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
  },
};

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
    if (!location) return;
    const bounds = L.latLng(location.coordinates).toBounds(
      Math.max(location.accuracy * 2, 100),
    );
    map.fitBounds(bounds, { maxZoom: 17, padding: [30, 30], animate: true });
  }, [location, map]);
  return null;
};

// Double-click handler: either sets user location or invokes a report callback
const LocationMarker = ({ setUserLocation, onMapDoubleClick, onMouseMove }) => {
  useMapEvents({
    dblclick(e) {
      const latlng = [e.latlng.lat, e.latlng.lng];
      const point = e.containerPoint;
      if (typeof onMapDoubleClick === "function") {
        onMapDoubleClick(latlng, point);
      } else setUserLocation(latlng);
    },
    mousemove(e) {
      if (typeof onMouseMove === "function") onMouseMove(e.containerPoint);
    },
  });
  return null;
};

const Map = ({ handleCartClose }) => {
  const recenter = useSelector((state) => state.Actions.recenter);
  const terrainMode = useSelector((state) => state.Actions.terrainMode);
  const baseLayer = baseLayers[terrainMode] || baseLayers.street;
  const dispatch = useDispatch();

  const [savedMapInfo, setSavedMapInfo] = useState(null);
  const [error, setError] = useState(null);

  const [userLocation, setUserLocation] = useState(null);
  const [phone, setPhone] = useState("");
  const [locationText, setLocationText] = useState("");
  const [landmark, setLandmark] = useState("");
  const [conditions, setConditions] = useState([]);
  const [tempLocation, setTempLocation] = useState(null);
  const [showConditionForm, setShowConditionForm] = useState(false);
  const [cursorPos, setCursorPos] = useState(null);
  const [editingCondition, setEditingCondition] = useState(null);

  // Refresh on every visit and every recenter click, even with saved map info.
  // Cleanup also prevents an older request from overwriting a newer location.
  useEffect(() => {
    return locateUser(
      navigator.geolocation,
      (pos) => {
        setUserLocation({
          coordinates: [pos.coords.latitude, pos.coords.longitude],
          accuracy: pos.coords.accuracy,
        });

        try {
          const raw = localStorage.getItem("mapInfo");
          const existing = raw ? JSON.parse(raw) : {};
          const mapData = {
            ...existing,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            updatedAt: new Date().toISOString(),
          };
          localStorage.setItem("mapInfo", JSON.stringify(mapData));
        } catch (e) {
          console.error("Failed to cache current location:", e);
        }
      },
      (err) => {
        const messages = {
          0: "Location is unavailable. Use HTTPS or localhost and enable location services.",
          1: "Location permission denied. Allow location access in your browser and try Recenter again.",
          2: "Unable to determine your location. Check device location services and try Recenter again.",
          3: "Location lookup timed out. Try Recenter again.",
        };
        setUserLocation(null);
        dispatch(
          setNotification({
            message: messages[err.code] || "Unable to determine your location. Try Recenter again.",
            type: "error",
          }),
        );
      },
    );
  }, [recenter, dispatch]);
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
      }
    } catch (e) {
      console.error("Failed to load map info:", e);
      dispatch(
        setNotification({
          message: "Failed to load saved map information",
          type: "error",
        }),
      );
    }
  }, [dispatch]);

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
    if (!userLocation) {
      dispatch(setNotification({ message: "Find your location before saving.", type: "warning" }));
      return;
    }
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
      latitude: userLocation.coordinates[0],
      longitude: userLocation.coordinates[1],
      accuracy: userLocation.accuracy,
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
              center={defaultCenter}
              zoom={17}
              doubleClickZoom={false}
              style={{ height: "100%", width: "100%" }}
            >
              <TileLayer
                key={terrainMode}
                url={baseLayer.url}
                attribution={baseLayer.attribution}
                maxZoom={19}
              />
              {userLocation && (
                <Marker
                  position={userLocation.coordinates}
                  icon={scMarkerIcon}
                  title={`Your approximate location (accuracy: ${Math.ceil(userLocation.accuracy)} m)`}
                >
                  <Popup className="location-popup" autoPanPadding={[24, 24]}>
                    Your approximate location<br />
                    Reported accuracy: {Math.ceil(userLocation.accuracy)} m
                  </Popup>
                </Marker>
              )}

              {conditions.map((c) => (
                <PoppCard
                  key={c.id}
                  condition={c}
                  onEdit={(id) => handleEditCondition(id)}
                  onDelete={(id) => handleDeleteCondition(id)}
                />
              ))}
              <LocationMarker
                onMapDoubleClick={handleMapClick}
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
            <img src="cone" alt="" />
          </div>
        </div>
      </div>
    </>
  );
};

export default Map;
