import React, { useState } from "react";
import { useDispatch,useSelector } from "react-redux";
import {
  setAuthPopup,
  setRenderAuth,
} from "../../Redux/features/auth/authSlice";
import "./Profile.css";
import closeimg from "./close.png";




const Profile = ({ close }) => {
  const dispatch = useDispatch();
  const userinfo=useSelector((state)=>state.auth.userinfo);

  const [showPreview, setShowPreview] = useState(false);

  const [userForm] = useState({
    name: "John Doe",
    phone: "+977 9800000000",
    image: "Icons/Profile.jpg", // Change to your user's image URL if available
  });

  const handelAuthrender = (which) => {
    dispatch(setAuthPopup(which));
    dispatch(setRenderAuth());
  };

  return (
    <>
      <div className="user-container font">
        <div className="close">
          <img onClick={close} src={closeimg} alt="Close" />
        </div>

        <div className="profile-info">
          <div className="name-profile">
            <div className="photo">
              <img
                src={userForm.image || "Icons/Profile.jpg"}
                alt="Profile"
                onClick={() => setShowPreview(true)}
                style={{ cursor: "pointer" }}
              />
            </div>

            <div className="n">
              <div>{userinfo}</div>
              <div className="num">{userForm.phone}</div>
            </div>
          </div>

          <div className="auths">
            <button onClick={() => handelAuthrender("Login")}>
              Login
            </button>

            <button onClick={() => handelAuthrender("Signup")}>
              Signup
            </button>
          </div>
        </div>

        <div className="dec-user">
          <p>
            Your information is stored securely. You can update or delete your
            info anytime.
          </p>
        </div>

        <p>My Reports</p>
      </div>

      {/* Fullscreen Image Preview */}
      {showPreview && (
        <div
          className="image-preview-overlay"
          onClick={() => setShowPreview(false)}
        >
          <img
            src={userForm.image || "Icons/Profile.jpg"}
            alt="Preview"
            className="image-preview"
            onClick={(e) => e.stopPropagation()}
          />

          <button
            className="preview-close"
            onClick={() => setShowPreview(false)}
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
};

export default Profile;