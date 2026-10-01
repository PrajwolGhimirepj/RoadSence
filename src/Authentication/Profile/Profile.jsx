import "./Profile.css";
import avatarImg from "./Assets/Default.jpg";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { openProfile, closeProfile } from "../../Redux/slices/ActionsSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import StaffTools from "../../Dashboards/StaffTools";
import ReportStatus from "../../Dashboards/ReportStatus";
import ReportBlockNotice from "../../Dashboards/ReportBlockNotice";
import {
  updateProfile,
  persistImage,
} from "../../../server/Reports/client/api.mjs";
import { readImage } from "../../../server/Reports/client/images.mjs";
import { validateUser } from "../../../shared/schema.mjs";

function ProfileEditor({ user, onSaved }) {
  const dispatch = useDispatch();
  const [values, setValues] = useState({
    UserName: user.UserName,
    Email: user.Email,
    Profile_Image: user.Profile_Image || "",
  });
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  function change(event) {
    setValues((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  }
  async function selectImage(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setReading(true);
    try {
      const image = await readImage(file);
      setValues((previous) => ({ ...previous, Profile_Image: image }));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setReading(false);
    }
  }
  async function save(event) {
    event.preventDefault();
    if (saving || reading) return;
    const token = localStorage.getItem("token");
    const { value, errors } = validateUser({
      ...values,
      Profile_Image: values.Profile_Image.startsWith("data:")
        ? null
        : values.Profile_Image,
    });
    if (Object.keys(errors).length) {
      setError(Object.values(errors)[0]);
      return;
    }
    setSaving(true);
    setError("");
    try {
      value.Profile_Image = await persistImage(values.Profile_Image, token, "profile");
      setValues((previous) => ({
        ...previous,
        Profile_Image: value.Profile_Image || "",
      }));
      const updated = await updateProfile(value, token);
      if (localStorage.getItem("token") !== token) return;
      dispatch(setUserinfo(updated));
      localStorage.setItem("userinfo", JSON.stringify(updated));
      dispatch(setNotification({ message: "Profile saved", type: "success" }));
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="profile-edit" onSubmit={save}>
      <fieldset disabled={saving || reading}>
        <label>
          User name
          <input
            name="UserName"
            value={values.UserName}
            onChange={change}
            maxLength={100}
            autoComplete="username"
            required
          />
        </label>
        <label>
          Email
          <input
            name="Email"
            type="email"
            value={values.Email}
            onChange={change}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Profile image URL
          <input
            name="Profile_Image"
            type="url"
            placeholder="https://example.com/photo.jpg"
            value={
              values.Profile_Image.startsWith("data:") ||
              values.Profile_Image.startsWith("/api/")
                ? ""
                : values.Profile_Image
            }
            onChange={change}
          />
        </label>
        <label>
          Or choose a photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={selectImage}
          />
        </label>
        {values.Profile_Image && (
          <div className="profile-image-preview">
            <img
              src={values.Profile_Image}
              alt="Profile preview"
              className="profile-avatar"
            />
            <button
              type="button"
              onClick={() =>
                setValues((previous) => ({ ...previous, Profile_Image: "" }))
              }
            >
              Remove photo
            </button>
          </div>
        )}
        <button type="submit" className="profile-close">
          {saving ? "Saving…" : reading ? "Reading image…" : "Save profile"}
        </button>
      </fieldset>
      {error && (
        <p className="profile-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function ProfileSettings({ user }) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <button
        className="profile-close"
        type="button"
        aria-expanded={editing}
        aria-controls="profile-edit-panel"
        onClick={() => setEditing((previous) => !previous)}
      >
        {editing ? "Cancel" : "Edit"}
      </button>
      {editing && (
        <div id="profile-edit-panel">
          <ProfileEditor
            key={`${user.User_ID}:${user.UserName}:${user.Email}:${user.Profile_Image}`}
            user={user}
            onSaved={() => setEditing(false)}
          />
        </div>
      )}
    </>
  );
}

export default function Profile({ onLogin }) {
  const user = useSelector((state) => state.auth.userinfo);
  const isOpen = useSelector((state) => state.Actions.isProfileOpen);
  const reports = useSelector((state) => state.reports);
  const dispatch = useDispatch();
  const myReports = reports.items.filter(
    (report) => report.User_ID === user?.User_ID && report.Status !== "Rejected",
  );
  return (
    <div className={`profile-card ${isOpen ? "profile-expanded" : ""}`}>
      <div className="profile-header">
        <button
          className="profile-user"
          type="button"
          aria-label="Open profile"
          onClick={() => dispatch(openProfile())}
        >
          <img
            src={user?.Profile_Image || avatarImg}
            alt="Avatar"
            className="profile-avatar"
          />
          {isOpen && (
            <span className="profile-user-text">
              <span className="profile-name">{user?.UserName || "Guest"}</span>
              <span className="profile-email">
                {user?.Email || "Log in to submit reports"}
              </span>
            </span>
          )}
        </button>
        {isOpen && (
          <>
            <div className="profile-buttons">
              {/* {user ?   (sdd 0  } */}
              {user ? (
                <ProfileSettings user={user} />
              ) : (
                <button className="profile-close" onClick={onLogin}>
                  Login
                </button>
              )}

              <button
                className="profile-close"
                onClick={() => dispatch(closeProfile())}
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
      {isOpen && (
        <>
          <h2 className="profile-section-title">
            {user ? `My reports (${myReports.length})` : "Verified reports"}
          </h2>
          <div className="profile-reports-box">
            {user && <ReportBlockNotice key={user.User_ID} />}
            {!user ? (
              <p className="profile-guest-note">You are browsing as a guest and can see verified road reports. Log in to report a problem and see community reports.</p>
            ) : reports.error ? (
              <p role="alert">{reports.error} Use Retry on the map.</p>
            ) : !reports.loaded ? (
              <p>Loading reports…</p>
            ) : myReports.length === 0 ? (
              <p>No reports yet. Double-click the map to add one.</p>
            ) : (
              myReports.map((report) => (
                <article className="profile-report" key={report.Report_ID}>
                  {report.Image_Link && (
                    <img
                      src={report.Image_Link}
                      alt="Reported road condition"
                    />
                  )}
                  <div>
                    <strong>{report.Condition_Type}</strong>
                    <span>
                      {report.Severity} severity · #{report.Report_ID}
                    </span>
                    <p>{report.Description}</p>
                    <ReportStatus report={report} />
                    <small>
                      {report.Latitude.toFixed(6)},{" "}
                      {report.Longitude.toFixed(6)}
                    </small>
                  </div>
                </article>
              ))
            )}
          </div>
          {user && <StaffTools key={user.User_ID} user={user} />}
        </>
      )}
    </div>
  );
}
