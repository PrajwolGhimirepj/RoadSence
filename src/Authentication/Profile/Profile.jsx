import "./Profile.css";
import avatarImg from "./Assets/Default.jpg";
import { useRef, useState } from "react";
import { useSelector } from "react-redux";

export default function Profile({
  name = "DefaultName",
  email = "defaultemail@gmail.com",
  onLogin,
  onClose,
}) {
  const user = useSelector((state) => state.auth.userinfo);

  const proRef = useRef(null);
  const [profileState, setProfileState] = useState(false);

  const handleAnimations = (state) => {
    setProfileState(state);
    console.log(profileState);

    if (!proRef.current) return;
    if (state) {
      proRef.current.classList.remove("closeAnimation");
      proRef.current.classList.add("openAnimation");
    } else {
      proRef.current.classList.remove("openAnimation");
      proRef.current.classList.add("closeAnimation");
      // Wait for the close animation before closing
    }
  };

  return (
    <div ref={proRef} className="profile-card   ">
      <div className="profile-header">
        <div className="profile-user">
          <img
            src={avatarImg}
            onClick={() => handleAnimations(true)}
            onMouseEnter={() => handleAnimations(true)}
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
      </div>

      <h2 className="profile-section-title">REPORTS</h2>

      <div className="profile-reports-box"></div>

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
