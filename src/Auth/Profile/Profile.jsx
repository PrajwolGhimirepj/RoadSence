import React, { useState, useRef } from "react";
import { useDispatch } from "react-redux";
import { setAuthPopup,setRenderAuth } from "../../Redux/features/auth/authSlice";
import "./Profile.css";
import closeimg from "./close.png";

const Profile = ({close}) => {
  const inputRef = useRef(null);
  const dispatch = useDispatch();
  const [isEditing, setIsEditing] = useState(false);
  const [preview, setPreview] = useState(null);

  const [userForm, setUserForm] = useState({
    name: "John Doe",
    phone: "+977 9800000000",
    image: "",
  });

  const handleEditClick = () => {
    setIsEditing((prev) => !prev);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setUserForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPreview(file);
  };

  const handleConfirm = () => {
    console.log(userForm);
    setIsEditing(false);
  };

  const handelAuthrender = (which) => {
    dispatch(setAuthPopup(which));
    dispatch(setRenderAuth());
  };

  return (
    <div className="user-container font">
      <div className="close">
        <img onClick={close} src={closeimg} alt="" />
        </div>
      <div className="profile-info">
        <div className="name-profile">
          <div className="photo">
            <img
              src={
                preview
                  ? URL.createObjectURL(preview)
                  : userForm.image || "Icons/Profile.jpg"
              }
              alt="Profile"
            />

            {isEditing && (
              <>
                <div
                  className="upload"
                  onClick={() => inputRef.current.click()}
                >
                  <img src="Upload.svg" alt="Upload" />
                </div>

                <input
                  ref={inputRef}
                  type="file"
                  style={{ display: "none" }}
                  onChange={handleImageUpload}
                />
              </>
            )}
          </div>

          <div className="n">
            <div>{userForm.name}</div>
            <div className="num">{userForm.phone}</div>
          </div>
        </div>

        <div className="auths">     
        <button onClick={() => handelAuthrender("Login")}>Login</button>
        <button onClick={() => handelAuthrender("Signup")}>Signup</button></div>
  
      </div>

      <div className={`dec-user ${isEditing ? "infoOpen" : ""}`}>
        <p>
          Your information is stored securely. You can update or delete your
          info anytime.
        </p>

        <div className="edit-remove">
          <div className="buttonU" onClick={handleEditClick}>
            {isEditing ? "Exit" : "Edit"}
          </div>

          <div className="buttonU">Remove</div>
        </div>

        {isEditing && (
          <div className="userinfo">
            <input
              type="text"
              name="name"
              placeholder="Name"
              value={userForm.name}
              onChange={handleInputChange}
            />

            <input
              type="text"
              name="phone"
              placeholder="Phone"
              value={userForm.phone}
              onChange={handleInputChange}
            />

            <div className="Confirm-btn" onClick={handleConfirm}>
              Confirm
            </div>
          </div>
        )}
      </div>
      <p>My Reports</p>    
    </div>
  );
};

export default Profile;