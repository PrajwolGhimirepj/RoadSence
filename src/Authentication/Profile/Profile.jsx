import "./Profile.css";
import avatarImg from "./Assets/Default.jpg";
import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { openProfile, closeProfile } from "../../Redux/slices/ActionsSlice";
import CloseButton from "../../Components/CloseButton/CloseButton";

export default function Profile({
  name = "DefaultName",
  email = "defaultemail@gmail.com",
  onLogin,
  onClose,
}) {
  const user = useSelector((state) => state.auth.userinfo);
  const isProfileOpen = useSelector((state) => state.Actions.isProfileOpen);
  const dispatch = useDispatch();

  const proRef = useRef(null);
  useEffect(() => {
    if (!proRef.current) return;
    if (isProfileOpen) {
      proRef.current.classList.remove("closeAnimation");
      proRef.current.classList.add("openAnimation");
    } else if (proRef.current.classList.contains("openAnimation")) {
      proRef.current.classList.remove("openAnimation");
      proRef.current.classList.add("closeAnimation");
    }
  }, [isProfileOpen]);

  const handleClose = () => {
    dispatch(closeProfile());
    onClose?.();
  };

  return (
    <div ref={proRef} className="profile-card   ">
      <div className="profile-header">
        <div className="profile-user">
          <img
            src={avatarImg}
            onClick={() => dispatch(openProfile())}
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
        <button className="profile-close" onClick={handleClose}>
          Close
        </button>
      </div>
    </div>
  );
}
