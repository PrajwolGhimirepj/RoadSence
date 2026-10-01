

import "./Profile.css";
import avatarImg from "./Assets/Default.jpg";
import { useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import PendingQueue from "../../Dashboards/PendingQueue";
import AdminPanel from "../../Dashboards/AdminPanel";
import MyReports from "../../Dashboards/MyReports";

export default function Profile({ onLogin }) {
  const user = useSelector((state) => state.auth.userinfo);
  const dispatch = useDispatch();
  const proRef = useRef(null);

  const handleAnimations = (open) => {
    if (!proRef.current) return;
    if (open) {
      proRef.current.classList.remove("closeAnimation");
      proRef.current.classList.add("openAnimation");
    } else {
      proRef.current.classList.remove("openAnimation");
      proRef.current.classList.add("closeAnimation");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userinfo");
    dispatch(setUserinfo(null));
  };

  // Guests see "Guest"; logged in users see their name (or the part of
  // their email before the @) and their email.
  const displayName = user
    ? user.name || user.username || user.email?.split("@")[0] || "Account"
    : "Guest";

  const isPersonnel = user?.role === "personnel";
  const isAdmin = user?.role === "admin";
  const isCitizen = user?.role === "citizen";

  let sectionTitle = "VERIFIED REPORTS";
  if (isPersonnel) sectionTitle = "PENDING REPORTS";
  if (isAdmin) sectionTitle = "ACCOUNTS";
  if (isCitizen) sectionTitle = "MY REPORTS";

  return (
    <div ref={proRef} className="profile-card">
      <div className="profile-header">
        <div className="profile-user">
          <img
            src={avatarImg}
            onClick={() => handleAnimations(true)}
            alt="Avatar"
            className="profile-avatar"
          />

          <div className="profile-user-text">
            <span className="profile-name">{displayName}</span>
            {user?.email && (
              <span className="profile-email">{user.email}</span>
            )}
          </div>
        </div>

        {!user && (
          <button className="profile-login" onClick={onLogin}>
            Login
          </button>
        )}
        {user && (
          <button className="profile-login" onClick={handleLogout}>
            Logout
          </button>
        )}
      </div>

      <h2 className="profile-section-title">{sectionTitle}</h2>

      <div className="profile-reports-box">
        {isPersonnel && <PendingQueue />}
        {isAdmin && <AdminPanel />}
        {isCitizen && <MyReports />}
        {!user && (
          <p className="profile-guest-note">
            You are browsing as a guest and can see verified road reports.
            Log in to report a problem and see community reports.
          </p>
        )}
      </div>

      <div className="profile-footer">
        <button
          className="profile-close"
          onClick={() => handleAnimations(false)}
        >
          Close
        </button>
      </div>
    </div>
  );
}