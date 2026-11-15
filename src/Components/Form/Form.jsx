import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useDispatch } from "react-redux";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import "./Form.css";
import ReportLocationPicker from "./ReportLocationPicker";

import {
  CONDITIONS,
  SEVERITIES,
  validateReport,
  reportConditions,
} from "../../../shared/schema.mjs";
import { persistImage } from "../../../server/Reports/client/api.mjs";
import { readImage } from "../../../server/Reports/client/images.mjs";

export default function Form({ onCancel, onSubmit, initialData }) {
  const [coordinates, setCoordinates] = useState([initialData.Latitude, initialData.Longitude]);
  const [images, setImages] = useState(
    initialData?.Image_Link ? [initialData.Image_Link] : [],
  );
  const [conditionType, setConditionType] = useState(
    reportConditions(initialData?.Condition_Type),
  );
  const [severity, setSeverity] = useState(initialData?.Severity || "");
  const [description, setDescription] = useState(
    initialData?.Description || "",
  );
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const dispatch = useDispatch();
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const mounted = useRef(false);

  // --- Camera ---
  const openCamera = async () => {
    setShowMediaMenu(false);
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera not supported on this device.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      setCameraError("Camera access denied or unavailable.");
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    // Ensure video dimensions are loaded
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      const message = "Camera not ready. Please wait a moment and try again.";
      setCameraError(message);
      dispatch(setNotification({ message, type: "warning" }));
      return;
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setCameraError("Failed to capture photo.");
        return;
      }
      ctx.drawImage(video, 0, 0);
      const url = canvas.toDataURL("image/jpeg");
      setImages([url]);
      closeCamera();
    } catch (err) {
      const message = "Failed to capture photo. Please try again.";
      setCameraError(message);
      dispatch(setNotification({ message, type: "error" }));
      console.error("Capture error:", err);
    }
  };

  const closeCamera = () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    } catch (err) {
      console.error("Error stopping camera stream:", err);
    }
    setCameraActive(false);
    setCameraError("");
  };

  // Cleanup camera stream on unmount
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // --- File picker ---
  const chooseFromDevice = () => {
    setShowMediaMenu(false);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setReading(true);
    setCameraError("");
    try {
      setImages([await readImage(file)]);
    } catch (error) {
      setCameraError(error.message);
    } finally {
      setReading(false);
    }
  };

  const removeImage = (idx) =>
    setImages((prev) => prev.filter((_, i) => i !== idx));

  const handleSubmit = async () => {
    if (saving || reading) return;
    const image = images[0] || null;
    const { value, errors } = validateReport({
      Latitude: coordinates[0],
      Longitude: coordinates[1],
      Description: description,
      Severity: severity,
      Condition_Type: conditionType,
      Image_Link: image?.startsWith("data:") ? null : image,
    });
    if (Object.keys(errors).length) {
      setSubmitError(Object.values(errors)[0]);
      return;
    }
    setSaving(true);
    setSubmitError("");
    try {
      value.Image_Link = await persistImage(
        image,
        localStorage.getItem("token"),
      );
      // Retain the uploaded URL if saving the report fails, so retry does not upload again.
      setImages(value.Image_Link ? [value.Image_Link] : []);
      await onSubmit(value);
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="rfi-overlay">
      <div className="rfi-panel">
        <div
          className="rfi-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-title"
        >
          <h2 className="rfi-title" id="report-title">
            {initialData.Report_ID ? "Edit report" : "Report a road issue"}
          </h2>
          <ReportLocationPicker coordinates={coordinates} onChange={setCoordinates}
           disabled={saving || reading} />
          <fieldset className="rfi-fields" disabled={saving || reading}>
            {/* Photo Zone */}
            <div
              className={`rfi-photo-zone ${images.length ? "has-images" : ""}`}
              onClick={() => !cameraActive && setShowMediaMenu((s) => !s)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (!cameraActive) setShowMediaMenu((s) => !s);
                }
              }}
            >
              {cameraActive ? (
                <div className="rfi-camera-view">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="rfi-video"
                  />
                  <div className="rfi-camera-controls">
                    <button
                      className="rfi-btn-capture"
                      onClick={(e) => {
                        e.stopPropagation();
                        capturePhoto();
                      }}
                      type="button"
                    >
                      Capture
                    </button>
                    <button
                      className="rfi-btn-cancel-cam"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeCamera();
                      }}
                      type="button"
                    >
                      ✕ Close
                    </button>
                  </div>
                </div>
              ) : images.length > 0 ? (
                <div className="rfi-thumbnails">
                  {images.map((src, i) => (
                    <div key={i} className="rfi-thumb-wrap">
                      <img src={src} alt={`img-${i}`} className="rfi-thumb" />
                      <button
                        className="rfi-thumb-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(i);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <div className="rfi-thumb-add">＋</div>
                </div>
              ) : (
                <div className="rfi-photo-placeholder">
                  <span className="rfi-camera-icon">
                    <svg width="38" height="32" viewBox="0 0 38 32" fill="none">
                      <rect
                        x="1"
                        y="7"
                        width="36"
                        height="24"
                        rx="4"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <circle
                        cx="19"
                        cy="19"
                        r="6"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <path
                        d="M13 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    </svg>
                  </span>
                  {showMediaMenu ? (
                    <div
                      className="rfi-media-menu"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button className="rfi-media-btn" onClick={openCamera}>
                        Open Camera
                      </button>
                      <button
                        className="rfi-media-btn"
                        onClick={chooseFromDevice}
                      >
                        Choose From Device
                      </button>
                    </div>
                  ) : (
                    <span className="rfi-photo-hint">
                      Tap to add one photo (optional)
                    </span>
                  )}
                </div>
              )}

              {/* Persistent media menu when images exist */}
              {showMediaMenu && images.length > 0 && (
                <div
                  className="rfi-media-menu floating"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button className="rfi-media-btn" onClick={openCamera}>
                    Open Camera
                  </button>
                  <button className="rfi-media-btn" onClick={chooseFromDevice}>
                    Choose From Device
                  </button>
                </div>
              )}
            </div>
            {cameraError && <p className="rfi-error">{cameraError}</p>}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
            {/* Conditions — multi-select */}
            <div className="rfi-section">
              <label className="rfi-label">Condition types (choose all that apply):</label>
              <div className="rfi-chips">
                {CONDITIONS.map((c) => (
                  <button
                    key={c}
                    className={`rfi-chip ${conditionType.includes(c) ? "active" : ""}`}
                    aria-pressed={conditionType.includes(c)}
                    onClick={() => setConditionType((previous) => previous.includes(c) ? previous.filter((item) => item !== c) : [...previous, c])}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Severity — single select */}
            <div className="rfi-section">
              <label className="rfi-label">Severity:</label>
              <div className="rfi-chips">
                {SEVERITIES.map((s) => (
                  <button
                    key={s}
                    className={`rfi-chip ${severity === s ? "active severity-" + s.toLowerCase() : ""}`}
                    aria-pressed={severity === s}
                    onClick={() => setSeverity(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Description */}
            <div className="rfi-section">
              <label className="rfi-label" htmlFor="report-description">
                Description:
              </label>
              <textarea
                className="rfi-textarea"
                id="report-description"
                maxLength={2000}
                required
                placeholder="Describe the road issue and how it affects travel."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
          </fieldset>
          {submitError && (
            <p className="rfi-error" role="alert">
              {submitError}
            </p>
          )}
          {/* Actions */}
          <div className="rfi-actions">
            <button
              className="rfi-btn-cancel"
              disabled={saving}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              className="rfi-btn-submit"
              disabled={saving || reading || cameraActive}
              onClick={handleSubmit}
            >
              {saving
                ? "Saving..."
                : reading
                  ? "Reading image..."
                  : initialData.Report_ID
                    ? "Save changes"
                    : "Submit report"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
