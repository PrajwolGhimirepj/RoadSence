import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useDispatch } from "react-redux";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import "./Form.css";

const CONDITIONS = [
  "Pothole",
  "Road Block",
  "Flooding",
  "Land Slide",
  "Construction",
  "Other...",
];
const SEVERITIES = ["Low", "Moderate", "High"];

export default function Form({ onCancel, onSubmit, initialData }) {
  const [images, setImages] = useState(initialData?.images || []);
  const [conditions, setConditions] = useState(initialData?.conditions || []);
  const [severity, setSeverity] = useState(initialData?.severity || null);
  const [description, setDescription] = useState(
    initialData?.description || "",
  );
  const dispatch = useDispatch();
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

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
      setImages((prev) => [...prev, url]);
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
    return () => {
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

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => setImages((prev) => [...prev, ev.target.result]);
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const removeImage = (idx) =>
    setImages((prev) => prev.filter((_, i) => i !== idx));

  useEffect(() => {
    if (!initialData) return;
    setImages(initialData.images || []);
    setConditions(initialData.conditions || []);
    setSeverity(initialData.severity || null);
    setDescription(initialData.description || "");
  }, [initialData]);

  // --- Condition multi-select ---
  const toggleCondition = (c) =>
    setConditions((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );

  // --- Submit ---
  const handleSubmit = () => {
    const now = new Date();
    const submittedDate = now.toLocaleDateString();
    const submittedTime = now.toLocaleTimeString();
    if (onSubmit)
      onSubmit({
        images,
        conditions,
        severity,
        description,
        submittedAt: now.toISOString(),
        submittedDate,
        submittedTime,
      });
  };

  return createPortal(
    <div className="rfi-overlay">
      <div className="rfi-panel">
        <div className="rfi-card">
          <h2 className="rfi-title">Report a Issue</h2>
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
                  <span className="rfi-photo-hint">Tap to add photo</span>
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
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          {/* Conditions — multi-select */}
          <div className="rfi-section">
            <label className="rfi-label">Conditions type:</label>
            <div className="rfi-chips">
              {CONDITIONS.map((c) => (
                <button
                  key={c}
                  className={`rfi-chip ${conditions.includes(c) ? "active" : ""}`}
                  onClick={() => toggleCondition(c)}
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
                  onClick={() => setSeverity(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div className="rfi-section">
            <label className="rfi-label">Description:</label>
            <textarea
              className="rfi-textarea"
              placeholder="Example: Can cross by waking and accessible through bike, avoid cars"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          {/* Actions */}
          <div className="rfi-actions">
            <button className="rfi-btn-cancel" onClick={onCancel}>
              Cancel
            </button>
            <button className="rfi-btn-submit" onClick={handleSubmit}>
              Submit
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
