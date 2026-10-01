import "./Profile.css";
import avatarImg from "./Assets/Default.jpg";
import { useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import PendingQueue from "../../Dashboards/PendingQueue";
import AdminPanel from "../../Dashboards/AdminPanel";
import MyReports from "../../Dashboards/MyReports";

export default function Profile({
  name = "DefaultName",
  email = "defaultemail@gmail.com",
  onLogin,
}) {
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

  const isPersonnel = user?.role === "personnel";
  const isAdmin = user?.role === "admin";
  const isCitizen = user?.role === "citizen";

  let sectionTitle = "REPORTS";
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
            <span className="profile-name">
              {user?.name || user?.username || name}
            </span>
            <span className="profile-email">{user?.email || email}</span>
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