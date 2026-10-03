import { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { useSelector, useDispatch } from "react-redux";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./Map.css";
import Form from "../Form/Form";
import PopCard from "../popcard/PopCard";
import { locateUser } from "./locateUser";
import mapIconImg from "./ConditionsIcons/output.gif";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { callLogin, setReportLocationMode } from "../../Redux/slices/ActionsSlice";
import {
  reportsLoaded,
  reportsLoading,
  reportsFailed,
  reportSaved,
  reportDeleted,
} from "../../Redux/slices/ReportsSlice";
import {
  getReports,
  createReport,
  updateReport,
  deleteReport,
} from "../../../server/Reports/client/api.mjs";

const defaultCenter = [27.7172, 85.324];
const scMarkerIcon = new L.Icon({
  iconUrl: mapIconImg,
  iconSize: [100, 100],
  iconAnchor: [50, 50],
  popupAnchor: [0, -20],
});
const baseLayers = {
  street: {
    url: "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors',
  },
  satellite: {
    url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
  },
};
function RecenterMap({ location }) {
  const map = useMap();
  useEffect(() => {
    if (!location) return;
    map.fitBounds(
      L.latLng(location.coordinates).toBounds(
        Math.max(location.accuracy * 2, 100),
      ),
      { maxZoom: 17, padding: [30, 30], animate: true },
    );
  }, [location, map]);
  return null;
}
function LocationMarker({ onSelect, selecting }) {
  useMapEvents({
    click(event) {
      if (selecting) onSelect([event.latlng.lat, event.latlng.lng]);
    },
    dblclick(event) {
      onSelect([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}
export default function Map() {
  const dispatch = useDispatch();
  const recenter = useSelector((state) => state.Actions.recenter);
  const terrainMode = useSelector((state) => state.Actions.terrainMode);
  const user = useSelector((state) => state.auth.userinfo);
  const canReport = user?.Role === "citizen";
  const reports = useSelector((state) => state.reports);
  const [userLocation, setUserLocation] = useState(null);
  const [draft, setDraft] = useState(null);

  const [deleting, setDeleting] = useState(null);
  const reportLocationMode = useSelector((state) => state.Actions.reportLocationMode);
  const baseLayer = baseLayers[terrainMode] || baseLayers.street;

  useEffect(
    () =>
      locateUser(
        navigator.geolocation,
        (pos) => {
          setUserLocation({
            coordinates: [pos.coords.latitude, pos.coords.longitude],
            accuracy: pos.coords.accuracy,
          });
        },
        (error) => {
          const messages = {
            0: "Location is unavailable. Use HTTPS or localhost and enable location services.",
            1: "Location permission denied. Allow location access and try Recenter again.",
            2: "Unable to determine your location. Check location services and try Recenter again.",
            3: "Location lookup timed out. Try Recenter again.",
          };
          setUserLocation(null);
          dispatch(
            setNotification({
              message:
                messages[error.code] || "Unable to determine your location.",
              type: "error",
            }),
          );
        },
      ),
    [recenter, dispatch],
  );

  useEffect(() => {
    const controller = new AbortController();
    dispatch(reportsLoading());
    let timer;
    const refresh = () => getReports(controller.signal, user ? localStorage.getItem("token") : null)
      .then((items) => {
        if (!controller.signal.aborted) dispatch(reportsLoaded(items));
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          dispatch(reportsFailed(error.message));
          dispatch(setNotification({
            message: `${error.message} Refresh the page to retry loading reports.`,
            type: "error",
          }));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 60_000);
      });
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [dispatch, user, reports.version]);

  useEffect(() => {
    if (reportLocationMode !== "locating" || !user) return;
    if (!canReport) {
      dispatch(setReportLocationMode("idle"));
      return;
    }
    dispatch(setNotification({ message: "Finding your location…", type: "info" }));
    let settled = false;
    return locateUser(navigator.geolocation, (position) => {
      if (settled) return;
      settled = true;
      const { latitude, longitude, accuracy } = position.coords;
      setUserLocation({ coordinates: [latitude, longitude], accuracy });
      setDraft({ Latitude: latitude, Longitude: longitude });
      dispatch(setReportLocationMode("idle"));
    }, () => {
      if (settled) return;
      settled = true;
      dispatch(setReportLocationMode("selecting"));
      dispatch(setNotification({
        message: "Your location is unavailable. Tap the map where the road issue is.",
        type: "info",
      }));
    });
  }, [reportLocationMode, user, canReport, dispatch]);

  function selectLocation(coordinates) {
    if (user && !canReport) return;
    if (draft) return;
    if (!user) {
      dispatch(callLogin());
      dispatch(
        setNotification({
          message: "Log in to report a road issue.",
          type: "info",
        }),
      );
      return;
    }
    dispatch(setReportLocationMode("idle"));
    setDraft({ Latitude: coordinates[0], Longitude: coordinates[1] });
  }
  async function saveReport(data) {
    if (!canReport) throw new Error("Only citizen accounts can submit reports.");
    const token = localStorage.getItem("token");
    const saved = draft.Report_ID
      ? await updateReport(draft.Report_ID, data, token)
      : await createReport(data, token);
    dispatch(reportSaved(saved));
    dispatch(
      setNotification({
        message: draft.Report_ID ? "Report updated" : "Report submitted",
        type: "success",
      }),
    );
    setDraft(null);
  }
  async function removeReport(id) {
    if (deleting !== null) return;
    setDeleting(id);
    try {
      await deleteReport(id, localStorage.getItem("token"));
      dispatch(reportDeleted(id));
      dispatch(setNotification({ message: "Report deleted", type: "success" }));
    } catch (error) {
      dispatch(setNotification({ message: error.message, type: "error" }));
    } finally {
      setDeleting(null);
    }
  }
  return (
    <div className="map-controls font">
      <div className="map-container font">
        <div className="map-wrapper">
          <MapContainer
            center={defaultCenter}
            zoom={17}
            doubleClickZoom={false}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer key={terrainMode} {...baseLayer} maxZoom={19} />
            {userLocation && (
              <Marker position={userLocation.coordinates} icon={scMarkerIcon}>
                <Popup>
                  Your approximate location
                  <br />
                  Reported accuracy: {Math.ceil(userLocation.accuracy)} m
                </Popup>
              </Marker>
            )}
            {reports.items.map((report) => (
              <PopCard
                key={report.Report_ID}
                condition={report}
                viewerRole={user?.Role}
                isMine={Boolean(report.Is_Mine) || user?.User_ID === report.User_ID}
                canEdit={canReport && user?.User_ID === report.User_ID}
                deleting={deleting === report.Report_ID}
                onEdit={() => setDraft(report)}
                onDelete={() => removeReport(report.Report_ID)}
              />
            ))}
            <LocationMarker onSelect={selectLocation} selecting={reportLocationMode !== "idle"} />
            <RecenterMap location={userLocation} />
          </MapContainer>
          {draft && canReport && (
            <Form
              key={draft.Report_ID || `${draft.Latitude},${draft.Longitude}`}
              initialData={draft}
              onCancel={() => setDraft(null)}
              onSubmit={saveReport}
            />
          )}
        </div>
      </div>
    </div>
  );
}
